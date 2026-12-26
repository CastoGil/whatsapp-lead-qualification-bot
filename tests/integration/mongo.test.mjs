import assert from 'node:assert/strict';
import { fork } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { once } from 'node:events';
import { after, before, beforeEach, test } from 'node:test';
import mongoose from 'mongoose';
import { LeadModel } from '../../src/models/lead.model.ts';
import { guardarLeadCalificadoMongo } from '../../src/repositories/mongo-lead.repository.ts';
import { procesarPendiente } from '../../src/services/assistant-worker.ts';
import { servicios, situacionesLaborales } from '../../src/services/menu.ts';

const uri = process.env.TEST_MONGODB_URI;
if (!/^mongodb:\/\/(127\.0\.0\.1|localhost):\d{1,5}\/?$/.test(uri ?? '')) {
  throw new Error('Definí TEST_MONGODB_URI con una instancia desechable en localhost.');
}

process.env.LOCAL_AI = 'true';
process.env.LOCAL_AI_WEBHOOK_TOKEN = 'token-de-prueba';
const datos = { servicioInteres: servicios[1], situacionLaboral: situacionesLaborales[3] };
const guia = { resumen: 'Quiere adaptar su CV.', pregunta: '¿Qué puesto busca?' };
const respuesta = (contenido = guia) => Response.json({ done: true, response: JSON.stringify(contenido) });

before(async () => {
  await mongoose.connect(uri, {
    dbName: `bot_test_${randomUUID()}`,
    serverSelectionTimeoutMS: 5_000,
    maxPoolSize: 20
  });
  await LeadModel.init();
});

after(async () => {
  try {
    if (mongoose.connection.readyState === 1) await mongoose.connection.dropDatabase();
  } finally {
    await mongoose.disconnect();
  }
});

beforeEach(() => LeadModel.deleteMany({}));

function crearLead(procesarDesde) {
  return LeadModel.create({ telefono: '000', datos, conversacionCreadaEn: new Date(), procesarDesde });
}

test('los upserts concurrentes crean un solo lead y lo encolan una vez', async t => {
  const conversacion = { telefono: '000', datos, creadaEn: new Date() };
  const leads = await Promise.all(Array.from({ length: 16 }, () => guardarLeadCalificadoMongo(conversacion)));
  assert.equal(new Set(leads.map(lead => lead.id)).size, 1);
  const llamadas = t.mock.method(globalThis, 'fetch', async () => respuesta());
  assert.equal(await procesarPendiente(), true);
  await guardarLeadCalificadoMongo(conversacion);
  assert.equal(await procesarPendiente(), false);
  assert.equal(await LeadModel.countDocuments(), 1);
  assert.equal(llamadas.mock.callCount(), 1);
});

test('doce trabajadores concurrentes reservan una sola vez en MongoDB', async t => {
  const lead = await crearLead(new Date(Date.now() - 1_000));
  const llamadas = t.mock.method(globalThis, 'fetch', async () => respuesta());
  const resultados = await Promise.all(Array.from({ length: 12 }, () => procesarPendiente()));
  assert.equal(resultados.filter(Boolean).length, 1);
  assert.equal(llamadas.mock.callCount(), 1);
  const guardado = await LeadModel.findById(lead.id).lean();
  assert.deepEqual(guardado.asistencia, { origen: 'ollama', ...guia });
  assert.equal(guardado.procesarDesde, undefined);
  assert.equal(guardado.reservaAsistencia, undefined);
});

test('respeta una reserva vigente y recupera una reserva vencida anterior al cambio', async t => {
  const lead = await crearLead(new Date(Date.now() + 60_000));
  const llamadas = t.mock.method(globalThis, 'fetch', async () => respuesta());
  assert.equal(await procesarPendiente(), false);
  assert.equal(llamadas.mock.callCount(), 0);
  await LeadModel.updateOne({ _id: lead.id }, { procesarDesde: new Date(Date.now() - 1_000) });
  assert.equal(await procesarPendiente(), true);
  assert.equal(llamadas.mock.callCount(), 1);
  assert.equal((await LeadModel.findById(lead.id).lean()).asistencia.origen, 'ollama');
});

test('otro proceso recupera una reserva tras la terminación abrupta del trabajador', { timeout: 10_000 }, async t => {
  const lead = await crearLead(new Date(Date.now() - 1_000));
  const trabajador = fork(new URL('./worker-proceso.mjs', import.meta.url), {
    env: { ...process.env, TEST_MONGODB_DB: mongoose.connection.name }
  });
  t.after(() => trabajador.kill());
  const salida = once(trabajador, 'exit');
  await Promise.race([
    once(trabajador, 'message').then(([mensaje]) => assert.equal(mensaje, 'reservado')),
    salida.then(() => assert.fail('El trabajador terminó antes de reservar'))
  ]);
  trabajador.kill('SIGKILL');
  assert.deepEqual(await salida, [null, 'SIGKILL']);

  const interrumpido = await LeadModel.findById(lead.id).lean();
  assert.ok(interrumpido.reservaAsistencia);
  assert.equal(interrumpido.asistencia, undefined);
  t.mock.method(globalThis, 'fetch', async () => respuesta());
  assert.equal(await procesarPendiente(), false);
  await LeadModel.updateOne({ _id: lead.id }, { procesarDesde: new Date(Date.now() - 1_000) });
  assert.equal(await procesarPendiente(), true);
  const recuperado = await LeadModel.findById(lead.id).lean();
  assert.equal(recuperado.reservaAsistencia, undefined);
  assert.equal(recuperado.asistencia.origen, 'ollama');
});

test('una respuesta tardía no desplaza una nueva reserva ni su guía', { timeout: 10_000 }, async t => {
  const lead = await crearLead(new Date(Date.now() - 1_000));
  const primero = Promise.withResolvers();
  const segundo = Promise.withResolvers();
  const inicioPrimero = Promise.withResolvers();
  const inicioSegundo = Promise.withResolvers();
  t.after(() => {
    primero.resolve(respuesta());
    segundo.resolve(respuesta());
  });
  let llamadas = 0;
  t.mock.method(globalThis, 'fetch', () => {
    llamadas += 1;
    const esPrimero = llamadas === 1;
    (esPrimero ? inicioPrimero : inicioSegundo).resolve();
    return (esPrimero ? primero : segundo).promise;
  });

  const trabajoAnterior = procesarPendiente();
  await Promise.race([inicioPrimero.promise, trabajoAnterior.then(() => assert.fail('Falta la primera reserva'))]);
  const anterior = await LeadModel.findById(lead.id).lean();
  await LeadModel.updateOne({ _id: lead.id }, { procesarDesde: new Date(Date.now() - 1_000) });
  const trabajoNuevo = procesarPendiente();
  await Promise.race([inicioSegundo.promise, trabajoNuevo.then(() => assert.fail('Falta la segunda reserva'))]);
  const vigente = await LeadModel.findById(lead.id).lean();
  assert.notEqual(anterior.reservaAsistencia, vigente.reservaAsistencia);

  primero.resolve(respuesta());
  assert.equal(await trabajoAnterior, false);
  const intacto = await LeadModel.findById(lead.id).lean();
  assert.equal(intacto.reservaAsistencia, vigente.reservaAsistencia);
  assert.equal(intacto.asistencia, undefined);

  const nuevaGuia = { ...guia, pregunta: '¿Qué experiencia querés destacar?' };
  segundo.resolve(respuesta(nuevaGuia));
  assert.equal(await trabajoNuevo, true);
  assert.deepEqual((await LeadModel.findById(lead.id).lean()).asistencia, { origen: 'ollama', ...nuevaGuia });
});

test('una reserva vencida no confirma resultados aunque aún no exista otro trabajador', async t => {
  const lead = await crearLead(new Date(Date.now() - 1_000));
  const solicitar = t.mock.method(globalThis, 'fetch', async () => {
    await LeadModel.updateOne({ _id: lead.id }, { procesarDesde: new Date(Date.now() - 1_000) });
    return respuesta();
  }, { times: 1 });
  assert.equal(await procesarPendiente(), false);
  assert.equal((await LeadModel.findById(lead.id).lean()).asistencia, undefined);
  assert.equal(solicitar.mock.callCount(), 1);
  t.mock.method(globalThis, 'fetch', async () => respuesta());
  assert.equal(await procesarPendiente(), true);
});

test('si falla la inferencia se guarda una plantilla y se libera la reserva', async t => {
  const lead = await crearLead(new Date(Date.now() - 1_000));
  t.mock.method(globalThis, 'fetch', async () => new Response(null, { status: 503 }));
  assert.equal(await procesarPendiente(), true);
  const guardado = await LeadModel.findById(lead.id).lean();
  assert.equal(guardado.asistencia.origen, 'plantilla');
  assert.equal(guardado.procesarDesde, undefined);
  assert.equal(await procesarPendiente(), false);
});
