# Pranesh AI Telegram Bot

This is a separate, always-on Aiogram 3 worker that connects Telegram messages to the existing Pranesh AI chat API. The Next.js website and its existing chat UI remain unchanged.

## Features

- Text conversations using the existing Gemini, Groq or OpenRouter provider configuration.
- Per-Telegram-user short-term conversation context.
- Image, PDF, TXT and Markdown attachments (up to 5 MB).
- /start, /help, /newchat and /clear commands.
- Private-chat-only usage and safe error messages.

The context is held in process memory and resets when the worker restarts. The existing website's browser-local chat history is not shared with Telegram.

## 1. Create a Telegram bot

1. Open Telegram and message https://t.me/BotFather.
2. Run /newbot and follow the instructions.
3. Copy the bot token. Keep it secret.

## 2. Configure Pranesh AI on Vercel

In the Pranesh AI Vercel project, add:

- TELEGRAM_BOT_SECRET: a long random secret (at least 32 characters).

Keep existing GEMINI_API_KEY, GROQ_API_KEY and OPENROUTER_API_KEY server-side. Do not add provider keys to the Telegram worker. Redeploy the Next.js project after adding the secret.

The bridge endpoint is:

https://praneshai.vercel.app/api/telegram/chat

It validates x-telegram-bot-secret and forwards the request to the existing /api/chat handler.

## 3. Deploy the Telegram worker

Deploy this telegram-bot folder as a Docker worker on an always-on container host. Set these environment variables on the worker:

- BOT_TOKEN: token from BotFather.
- TELEGRAM_BOT_SECRET: exactly the same secret configured in Vercel.
- PRANESH_AI_URL: your deployed site's /api/telegram/chat URL.
- AI_PROVIDER: gemini, groq or openrouter (must have that provider's key configured in Vercel).
- MAX_HISTORY_MESSAGES: optional, defaults to 12.

Build using telegram-bot/Dockerfile (or use telegram-bot as the build context). Do not deploy the polling bot as a Vercel function; it must run as a persistent worker.

## 4. Local run

From this folder:

    python -m venv .venv
    # Windows: .venv\Scripts\activate
    # macOS/Linux: source .venv/bin/activate
    pip install -r requirements.txt
    # Set the environment variables listed in .env.example
    python bot.py

## Security notes

- Never commit .env, bot tokens, provider keys or the shared bridge secret.
- Rotate the BotFather token or bridge secret immediately if either is exposed.
- The Telegram bot is private-chat-only by default.
- Telegram context is temporary in-memory state, not durable cross-device account history.
