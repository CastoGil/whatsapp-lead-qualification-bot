import mongoose from 'mongoose';
import { procesarPendiente } from '../../src/services/assistant-worker.ts';

await mongoose.connect(process.env.TEST_MONGODB_URI, {
  dbName: process.env.TEST_MONGODB_DB,
  serverSelectionTimeoutMS: 5_000
});

globalThis.fetch = () => {
  process.send('reservado');
  return new Promise(() => {});
};

try {
  await procesarPendiente();
} finally {
  await mongoose.disconnect();
}
