import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { createStoryboard } from "@/lib/story-engine";

const requestSchema = z.object({
  title: z.string().trim().min(1).max(120),
  type: z.enum(["story", "music", "lyrics", "short", "documentary", "explainer", "advert", "visualizer"]),
  idea: z.string().trim().min(8).max(5000),
  language: z.string().trim().min(2).max(48),
  durationSeconds: z.number().int().min(10).max(600),
  aspectRatio: z.enum(["16:9", "9:16", "1:1"]),
  quality: z.enum(["free", "balanced", "cinematic"])
});

export async function POST(request: NextRequest) {
  try {
    const payload: unknown = await request.json();
    const parsed = requestSchema.safeParse(payload);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid project input", details: parsed.error.flatten() }, { status: 400 });
    }
    const plan = createStoryboard(parsed.data);
    return NextResponse.json({ ok: true, plan });
  } catch {
    return NextResponse.json({ error: "Request body must be valid JSON" }, { status: 400 });
  }
}
