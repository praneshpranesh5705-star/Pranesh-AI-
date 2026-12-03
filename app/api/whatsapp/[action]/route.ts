import { NextRequest, NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const ACTIONS = new Set(["status", "connect", "disconnect", "send", "settings"]);

function authorized(req: NextRequest) {
  const expected = process.env.WHATSAPP_DASHBOARD_TOKEN;
  const supplied = req.headers.get("x-dashboard-token") || "";
  return !!expected && supplied.length === expected.length && supplied === expected;
}

async function proxy(req: NextRequest, action: string, method: "GET" | "POST") {
  if (!ACTIONS.has(action)) return NextResponse.json({ error: "Unknown WhatsApp action." }, { status: 404 });
  if (!authorized(req)) return NextResponse.json({ error: "WhatsApp dashboard access denied. Check your access token and deployment environment variables." }, { status: 401 });
  const base = process.env.WHATSAPP_SERVICE_URL?.replace(/\/$/, "");
  const serviceToken = process.env.WHATSAPP_SERVICE_TOKEN;
  if (!base || !serviceToken) return NextResponse.json({ error: "WhatsApp service is not configured. Set WHATSAPP_SERVICE_URL and WHATSAPP_SERVICE_TOKEN in Vercel, then redeploy." }, { status: 503 });
  try {
    const body = method === "POST" ? await req.text() : undefined;
    const upstream = await fetch(base + "/" + action, {
      method,
      headers: { "Authorization": "Bearer " + serviceToken, ...(body ? { "Content-Type": "application/json" } : {}) },
      ...(body ? { body } : {}),
      cache: "no-store",
      signal: AbortSignal.timeout(15000)
    });
    const data = await upstream.json().catch(() => ({ error: "WhatsApp service returned an invalid response." }));
    return NextResponse.json(data, { status: upstream.status, headers: { "Cache-Control": "no-store" } });
  } catch {
    return NextResponse.json({ error: "Cannot reach the WhatsApp service. Check that the separate Node.js service is running." }, { status: 502 });
  }
}

export async function GET(req: NextRequest, context: { params: { action: string } }) {
  return proxy(req, context.params.action, "GET");
}
export async function POST(req: NextRequest, context: { params: { action: string } }) {
  return proxy(req, context.params.action, "POST");
}
