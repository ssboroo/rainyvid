import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { submitVideoJob } from "@/lib/remote-provider";

const referenceImageSchema = z.string().max(2_800_000).regex(/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/);
const beatSchema = z.object({
  beat: z.string().max(160),
  purpose: z.string().max(500),
  visualDirection: z.string().max(1000),
  durationSeconds: z.number().int().min(1).max(20),
  referenceImage: referenceImageSchema.optional()
});
const lyricSchema = z.object({ text: z.string().min(1).max(240), start: z.number().min(0), end: z.number().positive() }).refine((cue) => cue.end > cue.start, "Lyric end must be after start");
const sceneSchema = z.object({
  environment: z.enum(["auto", "mountains", "forest", "desert", "ocean", "city", "space"]).optional(),
  cameraMotion: z.enum(["dolly", "orbit", "pan", "crane", "static"]).optional(),
  timeOfDay: z.enum(["dawn", "day", "sunset", "night"]).optional(),
  atmosphere: z.enum(["clear", "mist", "fog", "storm", "dust"]).optional(),
  seed: z.number().int().min(0).max(2147483647).optional()
});
const schema = z.object({
  prompt: z.string().trim().min(8).max(8000),
  durationSeconds: z.number().int().min(3).max(120),
  aspectRatio: z.enum(["16:9", "9:16", "1:1"]),
  language: z.string().min(2).max(48),
  projectType: z.enum(["story", "music", "lyrics", "short", "documentary", "explainer", "advert", "visualizer"]),
  title: z.string().max(120).optional(),
  beats: z.array(beatSchema).max(24).optional(),
  referenceImage: referenceImageSchema.optional(),
  lyrics: z.array(lyricSchema).max(500).optional(),
  resolution: z.enum(["720p", "1080p"]).optional(),
  computeProfile: z.enum(["auto", "eco", "balanced", "quality"]).optional(),
  narration: z.object({ text: z.string().trim().min(1).max(4000), language: z.enum(["mn", "en", "zh"]) }).optional(),
  scene: sceneSchema.optional()
}).superRefine((value, context) => {
  const references = value.beats?.filter(beat => beat.referenceImage) || [];
  const totalBytes = references.reduce((sum, beat) => sum + (beat.referenceImage?.length || 0), value.referenceImage?.length || 0);
  if (totalBytes > 12_000_000) context.addIssue({ code: "custom", path: ["beats"], message: "Reference зургуудын нийт хэмжээ хэтэрсэн байна." });
});

export async function POST(request: NextRequest) {
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Invalid video generation request", details: parsed.error.flatten() }, { status: 400 });
  try {
    const result = await submitVideoJob(parsed.data);
    return NextResponse.json({ ok: true, ...result }, { status: 202 });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Video provider request failed";
    const status = message.includes("Paid inference blocked") ? 402 : message.includes("Missing server configuration") ? 503 : 502;
    return NextResponse.json({ ok: false, error: message }, { status });
  }
}
