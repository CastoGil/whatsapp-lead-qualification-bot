# WhatsApp lead intake with local AI

A TypeScript service collects structured WhatsApp inquiries and saves them in MongoDB. An asynchronous worker sends only the selected service and employment situation to a private n8n webhook. Ollama generates a short Spanish summary and one follow-up question. A React dashboard lets an advisor review both before contacting the customer.

## Run a synthetic conversation

From the repository root, use Node 24 and Docker Compose v2. The first run needs internet access to download images and the Qwen 2.5 1.5B model. No paid inference, Meta or email credentials are required.

```sh
npm run demo:init
npm run demo:up
npm run demo:run
```

Open [the dashboard](http://localhost:3000/admin/) as `admin` with the generated `DEMO_ADMIN_PASSWORD` from `.env.demo`. Find Alex Demo. A successful smoke test requires a persisted Ollama result. Stop services with `npm run demo:down`. Keep the generated file private and reuse it on subsequent runs.

## Engineering decisions

- The chat does not wait for inference. A single MongoDB upsert creates the lead and queues processing. A two-minute lease recovers interrupted jobs. Only the holder of the current, unexpired lease can persist a result.
- Model input excludes names, raw messages, phone numbers, ages and locations. Only known menu values are accepted. The model cannot send messages or rank applicants.
- The [n8n workflow](lead-brief.json) requires a dedicated local credential and requests structured JSON. The [validator](../src/services/assistant.ts) limits the response size, checks its contents and returns a labeled template on failure. Human review remains necessary.
- Docker publishes only the application on loopback. The model download is separate from inference. The demo disables outbound WhatsApp and email delivery.
- Run `npm ci`, `npm test` and `npm run build` to exercise the API, conversation flow, fallback and data minimization. Run `TEST_MONGODB_URI=mongodb://127.0.0.1:27017 npm run test:mongo` against a disposable local database to verify concurrency and lease recovery with actual MongoDB. The Compose smoke test uses real services and synthetic data.

This project is a local demonstration. Before exposing the original WhatsApp endpoint, implement Meta signature verification and event deduplication and define data retention rules.
