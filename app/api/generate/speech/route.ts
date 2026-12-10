import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { synthesizeSpeech } from "@/lib/remote-provider";

const schema = z.object({
  text: z.string().trim().min(1).max(12000),
  language: z.string().trim().min(2).max(48),
  voice: z.string().trim().max(100).optional(),
  format: z.enum(["mp3", "wav", "ogg"]).optional(),\n  voice_profile_id: z.string().regex(/^[a-f0-9]{32}$/i).optional()
});

export async function POST(request: NextRequest) {
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Invalid speech request", details: parsed.error.flatten() }, { status: 400 });
  try {
    const result = await synthesizeSpeech(parsed.data);
    return NextResponse.json({ ok: true, ...result }, { status: 200 });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Speech provider request failed";
    const status = message.includes("Paid inference blocked") ? 402 : message.includes("Missing server configuration") ? 503 : 502;
    return NextResponse.json({ ok: false, error: message }, { status });
  }
}
