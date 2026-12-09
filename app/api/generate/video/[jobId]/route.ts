import { NextResponse } from "next/server";
import { getVideoJob } from "@/lib/remote-provider";

export async function GET(_request: Request, context: { params: Promise<{ jobId: string }> }) {
  const { jobId } = await context.params;
  if (!/^[a-f0-9]{32}$/i.test(jobId)) return NextResponse.json({ error: "Invalid job ID" }, { status: 400 });
  try {
    const result = await getVideoJob(jobId);
    const data = result.data && typeof result.data === "object" ? result.data as Record<string, unknown> : {};
    const videoUrl = data.status === "completed" ? `/api/generate/video/${jobId}/file` : undefined;
    return NextResponse.json({ ok: true, provider: result.provider, ...data, videoUrl });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not retrieve video job";
    return NextResponse.json({ error: message }, { status: 502 });
  }
}
