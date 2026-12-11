import { NextResponse } from "next/server";

export async function GET(_request: Request, context: { params: Promise<{ jobId: string }> }) {
  const { jobId } = await context.params;
  if (!/^[a-f0-9]{32}$/i.test(jobId)) return NextResponse.json({ error: "Invalid job ID" }, { status: 400 });
  const base = process.env.VIDEO_PROVIDER_MEDIA_BASE_URL;
  if (!base) return NextResponse.json({ error: "Video media server is not configured" }, { status: 503 });
  try {
    const upstream = await fetch(`${base.replace(/\/$/, "")}/v1/videos/${jobId}`, { headers: process.env.VIDEO_PROVIDER_API_KEY ? { Authorization: `Bearer ${process.env.VIDEO_PROVIDER_API_KEY}` } : {}, signal: AbortSignal.timeout(60_000) });
    if (!upstream.ok || !upstream.body) return NextResponse.json({ error: "Rendered video is not available" }, { status: upstream.status || 502 });
    return new Response(upstream.body, {
      headers: {
        "Content-Type": upstream.headers.get("content-type") || "video/mp4",
        "Content-Disposition": `inline; filename="rainyvid-${jobId}.mp4"`,
        "Cache-Control": "private, max-age=3600"
      }
    });
  } catch {
    return NextResponse.json({ error: "Could not fetch rendered video" }, { status: 502 });
  }
}
