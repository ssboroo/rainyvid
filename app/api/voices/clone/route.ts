import { NextRequest, NextResponse } from "next/server";
export const runtime = "nodejs";
export const maxDuration = 120;
export async function POST(request: NextRequest) {
  const incoming = await request.formData();
  const audio = incoming.get("audio");
  const name = String(incoming.get("name") || "").trim();
  const language = String(incoming.get("language") || "en");
  const consent = String(incoming.get("consent") || "") === "true";
  const referenceText = String(incoming.get("reference_text") || "");
  if (!(audio instanceof File) || audio.size < 1024 || audio.size > 25 * 1024 * 1024) return NextResponse.json({ error: "3–30 секундийн аудио, 25 MB-аас бага файл сонгоно уу." }, { status: 400 });
  if (!name || name.length > 64 || !consent) return NextResponse.json({ error: "Нэр болон дууны эзний зөвшөөрөл шаардлагатай." }, { status: 400 });
  const configured = process.env.SPEECH_PROVIDER_URL;
  if (!configured) return NextResponse.json({ error: "Speech provider is not configured" }, { status: 503 });
  const base = configured.replace(/\/$/, "").replace(/\/v1\/speech\/synthesize$/, "");
  const form = new FormData(); form.set("audio", audio, audio.name || "reference.wav"); form.set("name", name); form.set("language", language); form.set("consent", "true"); form.set("reference_text", referenceText);
  try {
    const response = await fetch(base + "/v1/voices/clone", { method: "POST", headers: process.env.SPEECH_PROVIDER_API_KEY ? { Authorization: `Bearer ${process.env.SPEECH_PROVIDER_API_KEY}` } : {}, body: form, signal: AbortSignal.timeout(120000) });
    const data = await response.json().catch(() => ({}));
    return NextResponse.json(data, { status: response.status });
  } catch { return NextResponse.json({ error: "Voice profile service unavailable" }, { status: 502 }); }
}
