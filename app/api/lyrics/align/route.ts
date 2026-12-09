import { NextRequest, NextResponse } from "next/server";
import { alignLyrics } from "@/lib/remote-provider";

export const runtime = "nodejs";
export const maxDuration = 1800;

export async function POST(request: NextRequest) {
  const form = await request.formData().catch(() => null);
  if (!form) return NextResponse.json({ error: "Expected multipart form data" }, { status: 400 });
  const audio = form.get("audio");
  const lyrics = form.get("lyrics");
  const language = String(form.get("language") || "mn");
  const model = String(form.get("model") || "small");
  if (!(audio instanceof File)) return NextResponse.json({ error: "Audio file is required" }, { status: 400 });
  if (audio.size < 1 || audio.size > 100 * 1024 * 1024) return NextResponse.json({ error: "Audio must be smaller than 100 MB" }, { status: 413 });
  if (typeof lyrics !== "string" || !lyrics.trim() || lyrics.length > 30000) return NextResponse.json({ error: "Lyrics must contain 1–30000 characters" }, { status: 400 });
  if (!["mn", "en", "auto"].includes(language)) return NextResponse.json({ error: "Language must be mn, en, or auto" }, { status: 400 });
  if (!["tiny", "base", "small", "medium", "large-v3-turbo"].includes(model)) return NextResponse.json({ error: "Unsupported alignment model" }, { status: 400 });
  try {
    const result = await alignLyrics({ audio, lyrics, language, model });
    return NextResponse.json({ ok: true, ...result });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Lyric alignment failed";
    const status = message.includes("Paid inference blocked") ? 402 : message.includes("Missing server configuration") ? 503 : 502;
    return NextResponse.json({ ok: false, error: message }, { status });
  }
}
