# Pranesh AI WhatsApp service (Baileys)

This is a separate, long-running Node.js 24+ service. The Next.js dashboard remains on Vercel; do not run the Baileys socket inside a Vercel serverless function.

## Deploy

1. Deploy this folder to an always-on Node.js host that supports persistent disk storage.
2. Set `WHATSAPP_SERVICE_TOKEN` to a long random secret.
3. Attach a Railway volume at `/app/data` and set `WHATSAPP_AUTH_DIR=/app/data/whatsapp-auth`. The service also stores automation settings in `./data/settings.json`, so mounting `/app/data` persists both settings and the linked-device credentials.
4. Optionally set `GEMINI_API_KEY` and `GEMINI_MODEL`.
5. Set `WHATSAPP_ALLOWED_NUMBERS` to comma-separated international numbers (digits only). This allowlist is required before auto-reply can send anything.
6. Run `npm install` and `npm start`.

The service exposes `/health` without authentication for platform health checks. All WhatsApp actions require `Authorization: Bearer <WHATSAPP_SERVICE_TOKEN>`.

## Configure Vercel

Set these server-side environment variables on the Pranesh AI Vercel project:

- `WHATSAPP_SERVICE_URL`: the HTTPS base URL of this service.
- `WHATSAPP_SERVICE_TOKEN`: exactly the same secret as the service.
- `WHATSAPP_DASHBOARD_TOKEN`: a separate long random secret entered on the WhatsApp dashboard page.

Redeploy the Vercel project after setting the variables.

## Pair your phone

Open Pranesh AI → WhatsApp Connect → enter the dashboard token → Start connection. In WhatsApp on your phone, open **Linked devices → Link a device** and scan the QR.

Keep the service running and preserve its persistent disk. If the host sleeps, restarts without persistent storage, or WhatsApp invalidates the session, you may need to reconnect.

## Safety defaults

- Auto-reply is OFF by default.
- Groups, broadcasts, newsletters and messages sent by the account itself are ignored.
- Automatic AI replies require the sender's number to be in `WHATSAPP_ALLOWED_NUMBERS`.
- The service does not implement bulk campaigns or contact scraping.
- This uses the unofficial Baileys WhatsApp Web protocol. It is not endorsed by WhatsApp/Meta and may break or lead to account restrictions. Use only for personal testing and messages people expect.
- For production business messaging, prefer the official WhatsApp Business Platform.
