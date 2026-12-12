import { NextRequest, NextResponse } from "next/server";
import { timingSafeEqual } from "node:crypto";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

function authorized(request: NextRequest): boolean {
  const expected = process.env.TELEGRAM_BOT_SECRET;
  const supplied = request.headers.get("x-telegram-bot-secret");
  if (!expected || !supplied) return false;
  const a = Buffer.from(expected);
  const b = Buffer.from(supplied);
  return a.length === b.length && timingSafeEqual(a, b);
}

export async function POST(request: NextRequest) {
  if (!authorized(request)) {
    return NextResponse.json({ error: "Unauthorized Telegram bot request." }, { status: 401 });
  }
  const raw = await request.text();
  if (raw.length > 9_000_000) {
    return NextResponse.json({ error: "Request is too large." }, { status: 413 });
  }
  try {
    const upstream = await fetch(new URL("/api/chat", request.url), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: raw,
      cache: "no-store",
      signal: AbortSignal.timeout(58_000),
    });
    const payload = await upstream.text();
    return new NextResponse(payload, {
      status: upstream.status,
      headers: { "Content-Type": upstream.headers.get("Content-Type") || "application/json" },
    });
  } catch (error) {
    console.error("Telegram chat bridge error:", error);
    return NextResponse.json({ error: "Could not reach the Pranesh AI chat service." }, { status: 502 });
  }
}
