import mongoose from "mongoose";
import { ConversacionModel } from "../models/conversation.model.js";
import { LeadModel } from "../models/lead.model.js";
import { env } from "./env.js";

mongoose.set("bufferCommands", false);

export async function conectarBaseDatos(): Promise<void> {
  await mongoose.connect(env.uriMongoDB, {
    user: env.usuarioMongoDB,
    pass: env.passwordMongoDB,
    dbName: env.nombreBaseMongoDB,
    authSource: "admin",
    serverSelectionTimeoutMS: 10000,
    maxPoolSize: 10
  });
  await Promise.all([ConversacionModel.init(), LeadModel.init()]);

  console.log(
    `✅ MongoDB conectado a la base ${env.nombreBaseMongoDB}.`
  );
}

export async function desconectarBaseDatos(): Promise<void> {
  await mongoose.disconnect();
}
