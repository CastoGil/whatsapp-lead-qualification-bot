import { setTimeout as esperar } from "node:timers/promises";
import { conectarBaseDatos, desconectarBaseDatos } from "../config/database.js";
import { env } from "../config/env.js";
import { LeadModel } from "../models/lead.model.js";
import { procesarMensajeConversacion } from "../services/conversation.service.js";

if (process.env.LOCAL_DEMO !== "true" || process.env.LOCAL_AI !== "true" ||
    env.nombreBaseMongoDB !== "sandbox_leads" || env.uriMongoDB !== "mongodb://db:27017") {
  throw new Error("Ejecutar solo dentro de la demo aislada.");
}

await conectarBaseDatos();
try {
  const telefono = "000" + Date.now();
  for (const texto of ["Hola", "1", "Alex Demo", "26", "3", "Argentina", "1"]) {
    const respuesta = await procesarMensajeConversacion({
      id: crypto.randomUUID(), telefono, nombre: "Alex Demo", texto,
      fecha: new Date(), phoneNumberId: "simulado"
    });
    console.log("›", texto, "\n", respuesta);
  }
  const fin = Date.now() + 110000;
  let verificado = false;
  while (Date.now() < fin) {
    const lead = await LeadModel.findOne({ telefono }).lean().exec();
    if (lead?.asistencia) {
      console.log(lead.asistencia);
      verificado = lead.asistencia.origen === "ollama";
      break;
    }
    await esperar(1000);
  }
  if (!verificado) throw new Error("No se verificó inferencia local. Revisá los logs de n8n y Ollama.");
  console.log("✓ Guía generada con Ollama y guardada en MongoDB.");
} finally {
  await desconectarBaseDatos();
}
