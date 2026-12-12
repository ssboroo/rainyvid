import { z } from "zod";
import { readScultaAsset } from "@/lib/sculta";

const referenceImageSchema = z.string().max(2_800_000).regex(/^data:image\/(jpeg|png);base64,[A-Za-z0-9+/=]+$/);
const beatSchema = z.object({
  beat: z.string().max(160),
  purpose: z.string().max(500),
  visualDirection: z.string().max(1000),
  durationSeconds: z.number().int().min(1).max(20),
  referenceImage: referenceImageSchema.optional(),
  referenceAssetId: z.string().regex(/^[a-f0-9]{32}$/).optional()
});
const lyricSchema = z.object({ text: z.string().min(1).max(240), start: z.number().min(0), end: z.number().positive() }).refine((cue) => cue.end > cue.start, "Lyric end must be after start");
const sceneSchema = z.object({
  environment: z.enum(["auto", "mountains", "forest", "desert", "ocean", "city", "space"]).optional(),
  cameraMotion: z.enum(["dolly", "orbit", "pan", "crane", "static"]).optional(),
  timeOfDay: z.enum(["dawn", "day", "sunset", "night"]).optional(),
  atmosphere: z.enum(["clear", "mist", "fog", "storm", "dust"]).optional(),
  seed: z.number().int().min(0).max(2147483647).optional()
});
export const videoRequestSchema = z.object({
  prompt: z.string().trim().min(8).max(8000),
  durationSeconds: z.number().int().min(3).max(120),
  aspectRatio: z.enum(["16:9", "9:16", "1:1"]),
  language: z.string().min(2).max(48),
  projectType: z.enum(["story", "music", "lyrics", "short", "documentary", "explainer", "advert", "visualizer"]),
  title: z.string().max(120).optional(),
  beats: z.array(beatSchema).max(24).optional(),
  referenceImage: referenceImageSchema.optional(),
  referenceAssetId: z.string().regex(/^[a-f0-9]{32}$/).optional(),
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
type VideoRequest = z.infer<typeof videoRequestSchema>;

async function assetReference(id: string | undefined, image: string | undefined) {
  if (!id) return image;
  const preview = await readScultaAsset(id, "preview.png");
  return "data:image/png;base64," + preview.toString("base64");
}

export async function resolveVideoReferences(input: VideoRequest) {
  const referenceImage = await assetReference(input.referenceAssetId, input.referenceImage);
  const beats = await Promise.all((input.beats || []).map(async beat => ({
    ...beat, referenceImage: await assetReference(beat.referenceAssetId, beat.referenceImage)
  })));
  return videoRequestSchema.parse({ ...input, referenceImage, beats });
}
