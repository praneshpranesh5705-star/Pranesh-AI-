# WhatsApp QR integration

Pranesh AI now includes a WhatsApp Connect dashboard and a server-side proxy. The Baileys client is isolated under `whatsapp-service/` because it requires a persistent Node.js process and persistent session files; Vercel serverless functions are not suitable for the socket.

## Local service

```bash
cd whatsapp-service
cp .env.example .env
npm install
npm start
```

Set a strong `WHATSAPP_SERVICE_TOKEN`. For local testing, set `WHATSAPP_SERVICE_URL=http://localhost:3001`, `WHATSAPP_SERVICE_TOKEN`, and a separate `WHATSAPP_DASHBOARD_TOKEN` in the Next.js app's `.env.local`.

## Production

Deploy `whatsapp-service/` to a persistent always-on Node.js host. Configure Vercel environment variables `WHATSAPP_SERVICE_URL`, `WHATSAPP_SERVICE_TOKEN`, and `WHATSAPP_DASHBOARD_TOKEN`, then redeploy.

See [whatsapp-service/README.md](whatsapp-service/README.md) for setup, QR pairing, persistence and safety notes.

## Routes

- `GET /api/whatsapp/status`
- `POST /api/whatsapp/connect`
- `POST /api/whatsapp/disconnect`
- `POST /api/whatsapp/send`
- `POST /api/whatsapp/settings`

All dashboard routes require the dashboard token; the Next.js server then authenticates to the separate service with its private service token. Secrets must never use a `NEXT_PUBLIC_` prefix.
