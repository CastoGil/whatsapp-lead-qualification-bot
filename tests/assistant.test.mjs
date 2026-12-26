import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { prepararGuia, leerRespuesta } from '../src/services/assistant.ts';
import { situacionesLaborales, servicios } from '../src/services/menu.ts';

process.env.LOCAL_AI_WEBHOOK_TOKEN = 'token-de-prueba';

const datos = {
  nombre: 'Datos privados', telefono: '123456', edad: 35, paisBusqueda: 'Texto libre',
  situacionLaboral: situacionesLaborales[3], servicioInteres: servicios[1]
};
const guia = { resumen: 'Busca su primer empleo y quiere mejorar su CV.', pregunta: '¿A qué puesto apuntás?' };
const flujo = JSON.parse(readFileSync('automation/lead-brief.json', 'utf8'));
test('n8n recibe solo dos opciones de menú y se valida la respuesta', async () => {
  let envio;
  const salida = await prepararGuia(datos, async (url, options) => {
    envio = { url, options };
    return Response.json({ done: true, response: JSON.stringify(guia) });
  });
  assert.equal(envio.url, 'http://n8n:5678/webhook/' + flujo.nodes[0].parameters.path);
  assert.equal(envio.options.redirect, 'error');
  assert.equal(envio.options.headers['X-Lead-Brief-Token'], 'token-de-prueba');
  assert.ok(envio.options.signal instanceof AbortSignal);
  assert.deepEqual(JSON.parse(envio.options.body), { servicio: servicios[1], situacion: situacionesLaborales[3] });
  assert.equal(flujo.nodes[1].parameters.url, 'http://ollama:11434/api/generate');
  assert.equal(flujo.nodes[0].parameters.authentication, 'headerAuth');
  assert.deepEqual(salida, { origen: 'ollama', ...guia });
});
for (const [nombre, request] of Object.entries({
  'timeout': () => { throw new DOMException('Timeout', 'TimeoutError'); },
  'HTTP 503': () => new Response(null, {status:503}),
  'cuerpo demasiado grande': () => Response.json({done:true,response:JSON.stringify(guia),context:'a'.repeat(17000)}),
  'JSON inválido': () => new Response('error'),
  'respuesta incompleta': () => Response.json({done:false,response:JSON.stringify(guia)}),
  'modelo truncado': () => Response.json({done:true,done_reason:'length',response:JSON.stringify(guia)}),
  'sin formato': () => Response.json({done:true,response:'sin estructura'})
})) {
  test('plantilla ante ' + nombre, async () => {
    const r = await prepararGuia(datos, request);
    assert.equal(r.origen, 'plantilla');
    assert.match(r.pregunta, /CV/);
  });
}
test('sin credencial local se usa la plantilla sin llamar a n8n', async () => {
  const token = process.env.LOCAL_AI_WEBHOOK_TOKEN;
  delete process.env.LOCAL_AI_WEBHOOK_TOKEN;
  try {
    let llamadas = 0;
    const r = await prepararGuia(datos, () => llamadas++);
    assert.equal(r.origen, 'plantilla');
    assert.equal(llamadas, 0);
  } finally {
    process.env.LOCAL_AI_WEBHOOK_TOKEN = token;
  }
});
test('no reenvía entradas libres, heredadas o manipuladas', async () => {
  let llamadas = 0;
  for (const key of ['servicioInteres', 'situacionLaboral']) {
    const r = await prepararGuia({...datos,[key]:'Texto externo'}, () => llamadas++);
    assert.equal(r.origen, 'plantilla');
  }
  assert.equal(llamadas, 0);
});
test('una plantilla distinta para cada servicio', async () => {
  const plantillas = await Promise.all(Object.values(servicios).map(servicioInteres =>
    prepararGuia({ servicioInteres })));
  assert.equal(new Set(plantillas.map(x => x.pregunta)).size, 4);
});
for (const extra of [{resumen:'<b>hola</b>'},{pregunta:'¿Ver https://foo.com?'},{accion:'enviar'},
  {resumen:'¿Una pregunta?'},{pregunta:'Texto sin pregunta'},{resumen:'a'.repeat(241)},
  {resumen:'Teléfono 12345678'},{resumen:'Contiene un control \u202e invisible'}]) {
  test('rechaza contenido no permitido ' + JSON.stringify(extra).slice(0,36), () => {
    assert.throws(() => leerRespuesta(JSON.stringify({...guia, ...extra})));
  });
}
