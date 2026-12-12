import asyncio
import base64
import logging
import mimetypes
import os
from collections import defaultdict
from io import BytesIO
from typing import Any

import aiohttp
from aiogram import Bot, Dispatcher, F
from aiogram.enums import ChatAction, ChatType
from aiogram.filters import Command, CommandStart
from aiogram.types import Message

logging.basicConfig(level=os.getenv("LOG_LEVEL", "INFO").upper(),
                    format="%(asctime)s %(levelname)s %(name)s: %(message)s")
logger = logging.getLogger("pranesh-telegram")

BOT_TOKEN = os.getenv("BOT_TOKEN", "").strip()
PRANESH_AI_URL = os.getenv("PRANESH_AI_URL", "https://praneshai.vercel.app/api/telegram/chat").strip()
TELEGRAM_BOT_SECRET = os.getenv("TELEGRAM_BOT_SECRET", "").strip()
AI_PROVIDER = os.getenv("AI_PROVIDER", "gemini").strip().lower()
MAX_HISTORY = max(2, min(int(os.getenv("MAX_HISTORY_MESSAGES", "12")), 20))
MAX_FILE_BYTES = 5 * 1024 * 1024

if not BOT_TOKEN:
    raise RuntimeError("BOT_TOKEN is required.")
if not TELEGRAM_BOT_SECRET:
    raise RuntimeError("TELEGRAM_BOT_SECRET is required.")
if AI_PROVIDER not in {"gemini", "groq", "openrouter"}:
    raise RuntimeError("AI_PROVIDER must be gemini, groq, or openrouter.")

dp = Dispatcher()
histories: dict[int, list[dict[str, Any]]] = defaultdict(list)
http: aiohttp.ClientSession | None = None


def is_private(message: Message) -> bool:
    return message.chat.type == ChatType.PRIVATE


async def send_long(message: Message, text: str) -> None:
    text = text.strip() or "The AI returned an empty response."
    for start in range(0, len(text), 4000):
        await message.answer(text[start:start + 4000])


async def download_attachment(message: Message, bot: Bot) -> dict[str, str] | None:
    file_id = None
    name = "attachment"
    mime = "application/octet-stream"

    if message.photo:
        file_id, name, mime = message.photo[-1].file_id, "telegram-image.jpg", "image/jpeg"
    elif message.document:
        document = message.document
        name = document.file_name or "document"
        mime = document.mime_type or mimetypes.guess_type(name)[0] or mime
        if not (mime.startswith("image/") or mime == "application/pdf" or name.lower().endswith((".txt", ".md"))):
            await message.answer("I can currently read images, PDF, TXT and Markdown files.")
            return None
        if document.file_size and document.file_size > MAX_FILE_BYTES:
            await message.answer("Please send a file smaller than 5 MB.")
            return None
        file_id = document.file_id
    else:
        return None

    buffer = BytesIO()
    await bot.download(file_id, destination=buffer)
    data = buffer.getvalue()
    if len(data) > MAX_FILE_BYTES:
        await message.answer("Please send a file smaller than 5 MB.")
        return None
    encoded = base64.b64encode(data).decode("ascii")
    return {"name": name, "type": mime, "data": f"data:{mime};base64,{encoded}"}


async def ask_pranesh_ai(message: Message, bot: Bot, prompt: str) -> None:
    global http
    if not is_private(message):
        await message.answer("Please message me privately to chat with Pranesh AI.")
        return

    attachment = await download_attachment(message, bot)
    if (message.photo or message.document) and attachment is None:
        return
    prompt = (prompt or "").strip()
    if not prompt and not attachment:
        await message.answer("Send a message or attach an image/PDF/TXT/MD file.")
        return

    user_id = message.from_user.id if message.from_user else message.chat.id
    outgoing = histories[user_id] + [{"role": "user", "content": prompt,
                                      **({"attachments": [attachment]} if attachment else {})}]
    outgoing = outgoing[-MAX_HISTORY:]

    if http is None or http.closed:
        http = aiohttp.ClientSession(timeout=aiohttp.ClientTimeout(total=70, connect=10))

    await bot.send_chat_action(message.chat.id, ChatAction.TYPING)
    try:
        async with http.post(PRANESH_AI_URL,
                             json={"provider": AI_PROVIDER, "messages": outgoing},
                             headers={"x-telegram-bot-secret": TELEGRAM_BOT_SECRET}) as response:
            result = await response.json(content_type=None)
            if response.status >= 400:
                await message.answer(f"Pranesh AI error: {str(result.get('error', 'Request failed'))[:700]}")
                return
        reply = result.get("reply")
        if not isinstance(reply, str) or not reply.strip():
            await message.answer("Pranesh AI returned an empty response. Please try again.")
            return
        histories[user_id] = (outgoing + [{"role": "assistant", "content": reply}])[-MAX_HISTORY:]
        await send_long(message, reply)
    except asyncio.TimeoutError:
        await message.answer("Pranesh AI took too long to respond. Please try again.")
    except aiohttp.ClientError:
        logger.exception("Could not connect to Pranesh AI")
        await message.answer("I couldn't connect to Pranesh AI. Please try again later.")
    except Exception:
        logger.exception("Unexpected Telegram bot error")
        await message.answer("Something went wrong. Please try again.")


@dp.message(CommandStart())
async def start(message: Message) -> None:
    if not is_private(message):
        await message.answer("Open a private chat with me to use Pranesh AI.")
        return
    await message.answer(
        "Hello! I'm Pranesh AI on Telegram.\n\n"
        "Send me a message to start chatting. You can also send an image, PDF, TXT or Markdown file.\n\n"
        "Commands:\n/start — Start the bot\n/help — Help\n/newchat — Clear conversation context"
    )


@dp.message(Command("help"))
async def help_command(message: Message) -> None:
    await message.answer(
        "Pranesh AI Telegram\n"
        "• Send text to chat with your selected AI provider.\n"
        "• Send an image, PDF, TXT or Markdown file for analysis.\n"
        "• /newchat clears this Telegram chat's short-term context.\n"
        "Context is held in worker memory and resets when the bot restarts."
    )


@dp.message(Command("newchat"))
@dp.message(Command("clear"))
async def new_chat(message: Message) -> None:
    if message.from_user:
        histories.pop(message.from_user.id, None)
    await message.answer("Started a new conversation. What would you like to explore?")


@dp.message(F.text)
async def text_message(message: Message, bot: Bot) -> None:
    await ask_pranesh_ai(message, bot, message.text or "")


@dp.message(F.photo | F.document)
async def file_message(message: Message, bot: Bot) -> None:
    await ask_pranesh_ai(message, bot, message.caption or "")


async def main() -> None:
    global http
    bot = Bot(token=BOT_TOKEN)
    try:
        logger.info("Starting Pranesh AI Telegram bot")
        await dp.start_polling(bot)
    finally:
        if http and not http.closed:
            await http.close()
        await bot.session.close()


if __name__ == "__main__":
    asyncio.run(main())
