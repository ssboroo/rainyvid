import { NextResponse } from "next/server";
export const runtime = "nodejs";
export async function DELETE(_request: Request, context: { params: Promise<{ profileId: string }> }) {
  const { profileId } = await context.params;
  if (!/^[a-f0-9]{32}$/i.test(profileId)) return NextResponse.json({ error: "Invalid voice profile ID" }, { status: 400 });
  const configured = process.env.SPEECH_PROVIDER_URL;
  if (!configured) return NextResponse.json({ error: "Speech provider is not configured" }, { status: 503 });
  const base = configured.replace(/\/$/, "").replace(/\/v1\/speech\/synthesize$/, "");
  try {
    const response = await fetch(base + "/v1/voices/" + profileId, { method: "DELETE", headers: process.env.SPEECH_PROVIDER_API_KEY ? { Authorization: `Bearer ${process.env.SPEECH_PROVIDER_API_KEY}` } : {}, signal: AbortSignal.timeout(15000) });
    const data = await response.json().catch(() => ({}));
    return NextResponse.json(data, { status: response.status });
  } catch { return NextResponse.json({ error: "Voice profile service unavailable" }, { status: 502 }); }
}
