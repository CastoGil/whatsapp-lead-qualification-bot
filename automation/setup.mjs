import { randomBytes } from "node:crypto";
import { appendFileSync, readFileSync, writeFileSync } from "node:fs";

const archivo = ".env.demo";
const claveWebhook = "DEMO_N8N_WEBHOOK_TOKEN";
const asignar = clave => `${clave}=${randomBytes(32).toString("hex")}\n`;
const claves = ["DEMO_DB_PASSWORD", "DEMO_ADMIN_PASSWORD", "DEMO_SESSION", "DEMO_N8N_KEY", claveWebhook];
try {
  writeFileSync(archivo, claves.map(asignar).join(""), { flag: "wx", mode: 0o600 });
} catch (error) {
  if (error.code !== "EEXIST") throw error;
  const contenido = readFileSync(archivo, "utf8");
  if (!contenido.split(/\r?\n/).some(linea => linea.startsWith(`${claveWebhook}=`))) {
    appendFileSync(archivo, (contenido.endsWith("\n") ? "" : "\n") + asignar(claveWebhook));
  }
}
console.log("Configuración lista. Usuario admin, contraseña DEMO_ADMIN_PASSWORD en .env.demo");
