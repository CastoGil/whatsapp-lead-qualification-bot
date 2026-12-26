import type { DatosLead } from "./conversation.types.js";

export type EstadoGestionLead =
  | "pendiente"
  | "contactado";

export type Asistencia = {
  origen: "ollama" | "plantilla";
  resumen: string;
  pregunta: string;
};

export type Lead = {
  asistencia?: Asistencia;
  id: string;
  telefono: string;
  datos: DatosLead;
  estadoGestion: EstadoGestionLead;
  conversacionCreadaEn: Date;
  creadoEn: Date;
  actualizadoEn: Date;
  contactadoEn?: Date;
};

export type NuevoLead = Omit<Lead, "id"> & {
  procesarDesde?: Date;
  reservaAsistencia?: string;
};
