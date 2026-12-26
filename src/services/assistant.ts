import type { DatosLead } from "../types/conversation.types.js";
import type { Asistencia } from "../types/lead.types.js";
import { servicios, situacionesLaborales } from "./menu.js";

const preguntas = [
  "¿Para qué puesto querés adaptar tu CV?",
  "¿En qué etapa de la búsqueda necesitás más apoyo?",
  "¿Qué tipo de oportunidades te gustaría priorizar?",
  "¿Qué desafío de gestión te gustaría trabajar?"
];

function camposPermitidos(datos: DatosLead) {
  // Only menu literals may cross the boundary, even for legacy documents.
  const indice = Object.values(servicios).indexOf(datos.servicioInteres ?? "");
  const situacion = Object.values(situacionesLaborales).find(
    valor => valor === datos.situacionLaboral
  );
  return { indice, situacion, servicio: Object.values(servicios)[indice] };
}

function texto(valor: unknown, limite: number): valor is string {
  return typeof valor === "string" && valor.trim().length >= 8 &&
    valor.length <= limite && !/[<>@\p{Cc}]|https?:|www\.|\d{6}/iu.test(valor);
}

export function leerRespuesta(raw: unknown): Asistencia {
  if (typeof raw !== "string" || raw.length > 2048) throw new Error("Formato inválido");
  const data = JSON.parse(raw);
  if (!data || !texto(data.resumen, 240) || !texto(data.pregunta, 180) ||
      /[¿?]/u.test(data.resumen) || !data.pregunta.trim().endsWith("?") || Object.keys(data).length !== 2) {
    throw new Error("Contenido inválido");
  }
  return { origen: "ollama", resumen: data.resumen.trim(), pregunta: data.pregunta.trim() };
}

export async function prepararGuia(
  datos: DatosLead, solicitar: typeof fetch = fetch
): Promise<Asistencia> {
  const { indice, servicio, situacion } = camposPermitidos(datos);
  const plantilla: Asistencia = {
    origen: "plantilla",
    resumen: servicio ?? "Consulta para revisión del asesor.",
    pregunta: preguntas[indice] ?? "¿En qué te podemos ayudar?"
  };
  if (!servicio || !situacion) return plantilla;
  try {
    const res = await solicitar("http://n8n:5678/webhook/lead-brief", {
      method: "POST", redirect: "error", signal: AbortSignal.timeout(90000),
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ servicio, situacion })
    });
    if (!res.ok) return plantilla;
    const body = await res.json();
    if (body.done !== true || body.done_reason === "length") return plantilla;
    return leerRespuesta(body.response);
  } catch {
    return plantilla;
  }
}
