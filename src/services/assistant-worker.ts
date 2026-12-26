import { randomUUID } from "node:crypto";
import { LeadModel } from "../models/lead.model.js";
import { prepararGuia } from "./assistant.js";

const RESERVA_MS = 120_000;

// A single atomic claim per worker. Expired leases recover after a crash.
export async function procesarPendiente() {
  const ahora = new Date();
  const reserva = randomUUID();
  const lead = await LeadModel.findOneAndUpdate(
    { procesarDesde: { $lte: ahora } },
    { $set: { procesarDesde: new Date(ahora.getTime() + RESERVA_MS), reservaAsistencia: reserva } },
    { sort: { procesarDesde: 1 }, returnDocument: "after" }
  ).exec();
  if (!lead) return false;
  const asistencia = await prepararGuia(lead.datos);
  const completadoEn = new Date();
  const resultado = await LeadModel.updateOne(
    { _id: lead._id, reservaAsistencia: reserva, procesarDesde: { $gt: completadoEn } },
    {
      $set: { asistencia, actualizadoEn: completadoEn },
      $unset: { procesarDesde: 1, reservaAsistencia: 1 }
    },
    { runValidators: true }
  ).exec();
  return resultado.modifiedCount === 1;
}

export function iniciarAsistente() {
  let cerrado = false;
  let timer: NodeJS.Timeout | undefined;
  let tarea: Promise<void> | undefined;
  async function ciclo() {
    let espera = 2500;
    try {
      if (await procesarPendiente()) espera = 100;
    } catch {
      console.warn("Asistente local en espera. Se reintentará al vencer la reserva.");
    }
    if (!cerrado) timer = setTimeout(() => { tarea = ciclo(); }, espera);
  }
  if (process.env.LOCAL_AI === "true") tarea = ciclo();
  return async () => {
    cerrado = true;
    clearTimeout(timer);
    await tarea;
  };
}
