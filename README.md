# Pranesh AI

A personal, ChatGPT-style AI workspace built with Next.js 14, React and TypeScript.

## Included

- Responsive dark interface with mobile navigation
- Multiple conversations saved in the current browser
- Provider switcher for Google Gemini, Groq and OpenRouter
- Text conversations with recent context
- Image, PDF (up to 10 pages of selectable text), TXT and Markdown attachments
- Friendly provider/API error messages
- API keys kept on the server (never use NEXT_PUBLIC_ for secrets)

## Run locally

Use Node.js 20 or newer.

```bash
npm install
cp .env.example .env.local
```

Add at least one provider key to `.env.local`, then run:

```bash
npm run dev
```

Open http://localhost:3000.

## Provider keys

- Gemini: https://aistudio.google.com/apikey
- Groq: https://console.groq.com/keys
- OpenRouter: https://openrouter.ai/keys

Set the matching environment variable in Vercel → Project → Settings → Environment Variables. Redeploy after changing environment variables.

## Notes and limitations

- Chat history is stored only in this browser's local storage. It is not synced across devices or accounts.
- Image analysis depends on the selected model supporting vision. Gemini is the recommended starting provider.
- PDF text extraction covers up to 10 pages; scanned or password-protected PDFs may need OCR or a text export.
- Provider quotas, model availability and free-tier limits are controlled by each provider and can change.
- This starter is not yet a production SaaS: authentication, cloud history, streaming, rate limiting, usage metering, moderation and billing are not included.

## Deployment

Import this repository into Vercel. Framework should be detected as Next.js and the root directory should remain `./`. Add at least one API key, then deploy.


## Personal WhatsApp integration (Baileys)

A separate QR-based WhatsApp dashboard is available at `/whatsapp`. The long-running Baileys socket is isolated in `whatsapp-service/`; it must be deployed to an always-on Node.js 24+ host with persistent disk storage. Do not run the socket in Vercel serverless functions.

See [WHATSAPP_INTEGRATION.md](./WHATSAPP_INTEGRATION.md) and [whatsapp-service/README.md](./whatsapp-service/README.md) for setup. Configure `WHATSAPP_SERVICE_URL`, `WHATSAPP_SERVICE_TOKEN`, and `WHATSAPP_DASHBOARD_TOKEN` as server-side Vercel environment variables. Auto-reply is disabled by default and requires an explicit sender allowlist on the service.

**Notice:** Baileys is an unofficial WhatsApp Web integration. It is not endorsed by Meta and can break or result in session/account restrictions. Use cautiously; official WhatsApp Business Platform is recommended for business messaging.
