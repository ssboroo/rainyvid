import { NextResponse } from "next/server";

export const runtime = "nodejs";

export async function GET(_request: Request, context: { params: Promise<{ jobId: string }> }) {
  const { jobId } = await context.params;
  if (!/^[a-f0-9]{32}$/i.test(jobId)) return NextResponse.json({ error: "Invalid audio job ID" }, { status: 400 });
  const configured = process.env.SPEECH_PROVIDER_URL;
  if (!configured) return NextResponse.json({ error: "Speech provider is not configured" }, { status: 503 });
  const base = configured.replace(/\/$/, "").replace(/\/v1\/speech\/synthesize$/, "");
  try {
    const upstream = await fetch(`${base}/v1/audio/${jobId}`, {
      headers: process.env.SPEECH_PROVIDER_API_KEY ? { Authorization: `Bearer ${process.env.SPEECH_PROVIDER_API_KEY}` } : {},
      signal: AbortSignal.timeout(60_000)
    });
    if (!upstream.ok || !upstream.body) return NextResponse.json({ error: "Generated audio is not available" }, { status: upstream.status || 502 });
    return new Response(upstream.body, {
      headers: {
        "Content-Type": upstream.headers.get("content-type") || "audio/wav",
        "Content-Disposition": `inline; filename="rainyvid-${jobId}.wav"`,
        "Cache-Control": "private, max-age=3600"
      }
    });
  } catch {
    return NextResponse.json({ error: "Could not fetch generated audio" }, { status: 502 });
  }
}
