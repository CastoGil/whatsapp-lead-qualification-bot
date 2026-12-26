import { writeFileSync } from "node:fs";

const token = process.env.LOCAL_AI_WEBHOOK_TOKEN;
if (!token || !/^[a-f0-9]{64}$/.test(token)) {
  throw new Error("Falta un token válido para el webhook local.");
}

const credential = {
  id: "LeadBriefHeader01",
  name: "Bot local",
  type: "httpHeaderAuth",
  data: { name: "X-Lead-Brief-Token", value: token }
};

writeFileSync(process.argv[2], JSON.stringify([credential]), { flag: "wx", mode: 0o600 });
