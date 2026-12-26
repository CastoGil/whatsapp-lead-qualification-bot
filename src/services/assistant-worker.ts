import { LeadModel } from "../models/lead.model.js";
import { prepararGuia } from "./assistant.js";

// A single atomic claim per worker. Expired leases recover after a crash.
export async function procesarPendiente() {
  const lease = new Date(Date.now() + 120000);
  const lead = await LeadModel.findOneAndUpdate(
    { procesarDesde: { $lte: new Date() } },
    { $set: { procesarDesde: lease } },
    { sort: { procesarDesde: 1 }, returnDocument: "after" }
  ).exec();
  if (!lead) return false;
  const asistencia = await prepararGuia(lead.datos);
  await LeadModel.updateOne(
    { _id: lead._id, procesarDesde: lease },
    { $set: { asistencia, actualizadoEn: new Date() }, $unset: { procesarDesde: 1 } },
    { runValidators: true }
  ).exec();
  return true;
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
