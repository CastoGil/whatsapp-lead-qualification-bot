import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
Object.assign(process.env, {
  LOCAL_DEMO:'true', LOCAL_AI:'true', LOCAL_AI_WEBHOOK_TOKEN:'token-de-prueba', MONGODB_URI:'mongodb://localhost:27017',
  MONGODB_USERNAME:'fake', MONGODB_PASSWORD:'fake', MONGODB_DB_NAME:'sandbox_leads',
  ADMIN_USERNAME:'demo', ADMIN_PASSWORD:'test', ADMIN_SESSION_SECRET:'x'.repeat(48),
  WHATSAPP_ACCESS_TOKEN:'dummy', WHATSAPP_PHONE_NUMBER_ID:'dummy', VERIFY_TOKEN:'dummy'
});
const { app } = await import('../src/app.ts');
const { ConversacionModel } = await import('../src/models/conversation.model.ts');
const { LeadModel } = await import('../src/models/lead.model.ts');
const { procesarMensajeConversacion } = await import('../src/services/conversation.service.ts');
const { procesarPendiente } = await import('../src/services/assistant-worker.ts');
const { enviarMensajeTexto } = await import('../src/services/whatsapp-api.service.ts');

test('API privada, inicio de sesión y guía serializada', async t => {
  const server = app.listen(0, '127.0.0.1');
  t.after(() => server.close());
  await once(server, 'listening');
  const url = 'http://127.0.0.1:' + server.address().port + '/api/admin';
  assert.equal((await fetch(url+'/leads')).status,401);
  const login = await fetch(url+'/auth/login',{method:'POST',headers:{'content-type':'application/json'},
    body:JSON.stringify({usuario:'demo',password:'test'})});
  assert.equal(login.status,200);
  const cookie = login.headers.get('set-cookie').split(';')[0];
  const now = new Date();
  const doc = new LeadModel({telefono:'000',datos:{},conversacionCreadaEn:now,
    asistencia:{origen:'plantilla',resumen:'Prueba de resumen',pregunta:'¿Qué necesitás?'}});
  await doc.validate();
  t.mock.method(LeadModel,'find',()=>({sort:()=>({limit:()=>({exec:async()=>[doc]})})}));
  const result = await fetch(url+'/leads',{headers:{cookie}});
  assert.equal(result.headers.get('cache-control'), 'no-store');
  assert.equal((await result.json()).leads[0].asistencia.origen,'plantilla');
});
test('demo sin solicitudes a Meta',async t=>{
  const spy = t.mock.method(globalThis,'fetch',()=>{throw Error('No usar red');});
  assert.equal(await enviarMensajeTexto({destinatario:'000',texto:'Hola'}),'simulado');
  assert.equal(spy.mock.callCount(),0);
});
test('conversación completa, persistencia y preparación diferida de la guía',async t=>{
  let conversacion, lead, filtro, cambio;
  const query = valor => ({lean:()=>({exec:async()=>valor})});
  t.mock.method(ConversacionModel,'findOne',()=>query(conversacion));
  t.mock.method(ConversacionModel,'findOneAndUpdate',(_,op)=>{
    conversacion = {...conversacion,...op.$setOnInsert,...op.$set};
    return query(conversacion);
  });
  const guardar = t.mock.method(LeadModel,'findOneAndUpdate',(_,op)=>({exec:async()=>{
    if(op.$setOnInsert) {
      lead = new LeadModel({...op.$setOnInsert,...op.$set});
      await lead.validate();
      return lead;
    }
    lead.procesarDesde = op.$set.procesarDesde;
    lead.reservaAsistencia = op.$set.reservaAsistencia;
    return lead;
  }}));
  t.mock.method(LeadModel,'updateOne',(where,op)=>({exec:async()=>{
    filtro=where;
    cambio=op;
    return { modifiedCount: 1 };
  }}));
  const peticiones=t.mock.method(globalThis,'fetch',async()=>Response.json({
    done:true,response:JSON.stringify({resumen:'Quiere adaptar su CV.',pregunta:'¿Qué puesto busca?'})
  }));
  for(const texto of ['Hola','1','Ana Demo','200','25','2','1','Argentina','9','1','Hola']) {
    await procesarMensajeConversacion({telefono:'000',texto,nombre:'Ana'});
  }
  assert.equal(conversacion.estado,'derivacion_humana');
  assert.equal(guardar.mock.callCount(),1);
  assert.equal(peticiones.mock.callCount(),0);
  assert.ok(lead.procesarDesde instanceof Date);
  assert.equal(await procesarPendiente(),true);
  assert.equal(peticiones.mock.callCount(),1);
  assert.equal(filtro.reservaAsistencia,lead.reservaAsistencia);
  assert.ok(filtro.procesarDesde.$gt instanceof Date);
  assert.equal(cambio.$set.asistencia.origen,'ollama');
  assert.deepEqual(cambio.$unset,{procesarDesde:1,reservaAsistencia:1});
});
