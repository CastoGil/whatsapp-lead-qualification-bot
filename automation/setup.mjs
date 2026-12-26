import { randomBytes } from "node:crypto";
import { writeFileSync } from "node:fs";
const env = ["DEMO_DB_PASSWORD", "DEMO_ADMIN_PASSWORD", "DEMO_SESSION", "DEMO_N8N_KEY"]
  .map(key => key + "=" + randomBytes(32).toString("hex")).join("\n");
writeFileSync(".env.demo", env + "\n", { flag: "wx", mode: 0o600 });
console.log("Configuración creada. Usuario admin, contraseña DEMO_ADMIN_PASSWORD en .env.demo");
