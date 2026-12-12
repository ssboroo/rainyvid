import { NextRequest, NextResponse } from "next/server";
import { resolveVideoReferences, videoRequestSchema } from "@/lib/video-request";
import { submitVideoJob } from "@/lib/remote-provider";



export async function POST(request: NextRequest) {
  const parsed = videoRequestSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Invalid video generation request", details: parsed.error.flatten() }, { status: 400 });
  try {
    const result = await submitVideoJob(await resolveVideoReferences(parsed.data));
    return NextResponse.json({ ok: true, ...result }, { status: 202 });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Video provider request failed";
    const status = message.includes("Paid inference blocked") ? 402 : message.includes("Missing server configuration") ? 503 : 502;
    return NextResponse.json({ ok: false, error: message }, { status });
  }
}
