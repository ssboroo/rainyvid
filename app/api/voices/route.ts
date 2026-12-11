import { NextResponse } from "next/server";
export const runtime = "nodejs";
export async function GET() {
  const configured = process.env.SPEECH_PROVIDER_URL;
  if (!configured) return NextResponse.json({ error: "Speech provider is not configured" }, { status: 503 });
  const base = configured.replace(/\/$/, "").replace(/\/v1\/speech\/synthesize$/, "");
  try {
    const response = await fetch(base + "/v1/voices", { headers: process.env.SPEECH_PROVIDER_API_KEY ? { Authorization: `Bearer ${process.env.SPEECH_PROVIDER_API_KEY}` } : {}, cache: "no-store", signal: AbortSignal.timeout(300_000) });
    const data = await response.json().catch(() => ({}));
    return NextResponse.json(data, { status: response.status });
  } catch { return NextResponse.json({ error: "Voice service unavailable" }, { status: 502 }); }
}
