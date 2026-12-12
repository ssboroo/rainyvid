import { assertProviderMayRun } from "@/lib/provider-policy";

type RemoteResult = { provider: string; status: number; data: unknown };
type VideoBeat = { beat: string; purpose: string; visualDirection: string; durationSeconds: number; referenceImage?: string };
type VideoLyric = { text: string; start: number; end: number };
type VideoScene = {
  environment?: "auto" | "mountains" | "forest" | "desert" | "ocean" | "city" | "space";
  cameraMotion?: "dolly" | "orbit" | "pan" | "crane" | "static";
  timeOfDay?: "dawn" | "day" | "sunset" | "night";
  atmosphere?: "clear" | "mist" | "fog" | "storm" | "dust";
  seed?: number;
};

function required(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`Missing server configuration: ${name}`);
  return value;
}

async function postJson(url: string, token: string | undefined, payload: unknown, provider: string, timeoutMs = 60_000): Promise<RemoteResult> {
  const response = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(timeoutMs)
  });
  const raw = await response.text();
  let data: unknown;
  try { data = raw ? JSON.parse(raw) : {}; } catch { data = { message: raw.slice(0, 1000) }; }
  if (!response.ok) {
    const detail = data && typeof data === "object" && "detail" in data ? JSON.stringify(data.detail).slice(0, 600) : "";
    throw new Error(`Remote provider returned HTTP ${response.status}${detail ? ": " + detail : ""}`);
  }
  return { provider, status: response.status, data };
}

function guard(kind: "VIDEO" | "SPEECH") {
  const provider = required(`${kind}_PROVIDER`);
  const costClass = process.env[`${kind}_PROVIDER_COST_CLASS`];
  const rawCost = process.env[`${kind}_PROVIDER_ESTIMATED_COST_USD`];
  if (costClass !== "free" && costClass !== "paid") throw new Error(`${kind}_PROVIDER_COST_CLASS must explicitly be free or paid`);
  const estimatedCostUsd = Number(rawCost);
  if (costClass === "free" && rawCost !== "0") throw new Error("Free providers must explicitly set estimated cost to 0");
  if (costClass === "paid" && (!rawCost || !Number.isFinite(estimatedCostUsd) || estimatedCostUsd <= 0)) {
    throw new Error("Paid providers require a positive estimated cost");
  }
  if (!Number.isFinite(estimatedCostUsd) || estimatedCostUsd < 0) throw new Error("Invalid provider cost configuration");
  assertProviderMayRun({ provider, estimatedCostUsd });
}

export async function getVideoJob(jobId: string): Promise<RemoteResult> {
  const base = required("VIDEO_PROVIDER_STATUS_URL").replace(/\/$/, "");
  const token = process.env.VIDEO_PROVIDER_API_KEY;
  const response = await fetch(`${base}/${encodeURIComponent(jobId)}`, {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
    signal: AbortSignal.timeout(15_000)
  });
  const raw = await response.text();
  let data: unknown;
  try { data = raw ? JSON.parse(raw) : {}; } catch { data = { message: raw.slice(0, 1000) }; }
  if (!response.ok) throw new Error(`Video worker returned HTTP ${response.status}`);
  return { provider: process.env.VIDEO_PROVIDER || "configured-remote", status: response.status, data };
}

export async function submitVideoJob(input: {
  prompt: string; durationSeconds: number; aspectRatio: string; language: string; projectType: string;
  title?: string; beats?: VideoBeat[]; referenceImage?: string; lyrics?: VideoLyric[]; resolution?: "720p" | "1080p"; computeProfile?: "auto" | "eco" | "balanced" | "quality"; narration?: { text: string; language: "mn" | "en" | "zh" }; scene?: VideoScene;
}): Promise<RemoteResult> {
  guard("VIDEO");
  return postJson(required("VIDEO_PROVIDER_URL"), process.env.VIDEO_PROVIDER_API_KEY, {
    prompt: input.prompt,
    duration_seconds: input.durationSeconds,
    aspect_ratio: input.aspectRatio,
    language: input.language,
    project_type: input.projectType,
    title: input.title || "RAINYVID",
    beats: input.beats || [],
    reference_image: input.referenceImage,
    lyrics: input.lyrics || [],
    resolution: input.resolution || "720p",
    compute_profile: input.computeProfile || "auto",
    narration: input.narration,
    scene: input.scene ? {
      environment: input.scene.environment || "auto",
      camera_motion: input.scene.cameraMotion || "dolly",
      time_of_day: input.scene.timeOfDay || "sunset",
      atmosphere: input.scene.atmosphere || "clear",
      seed: input.scene.seed === undefined ? 42 : input.scene.seed
    } : undefined
  }, process.env.VIDEO_PROVIDER || "configured-remote");
}

export async function synthesizeSpeech(input: {
  text: string; language: string; voice?: string; format?: string;
}): Promise<RemoteResult> {
  guard("SPEECH");
  return postJson(required("SPEECH_PROVIDER_URL"), process.env.SPEECH_PROVIDER_API_KEY, {
    input: input.text, text: input.text, language: input.language,
    voice: input.voice || process.env.SPEECH_DEFAULT_VOICE || "default",
    format: input.format || "wav"
  }, process.env.SPEECH_PROVIDER || "configured-remote", 300_000);
}


export async function alignLyrics(input: {
  audio: File; lyrics: string; language?: string; model?: string;
}): Promise<RemoteResult> {
  guard("SPEECH");
  const endpoint = required("SPEECH_PROVIDER_URL").replace(/\/$/, "").replace(/\/v1\/speech\/synthesize$/, "/v1/lyrics/align");
  const form = new FormData();
  form.set("audio", input.audio, input.audio.name || "audio.wav");
  form.set("lyrics", input.lyrics);
  form.set("language", input.language || "mn");
  form.set("model", input.model || "small");
  const response = await fetch(endpoint, {
    method: "POST",
    headers: process.env.SPEECH_PROVIDER_API_KEY ? { Authorization: `Bearer ${process.env.SPEECH_PROVIDER_API_KEY}` } : {},
    body: form,
    signal: AbortSignal.timeout(30 * 60_000)
  });
  const raw = await response.text();
  let data: unknown;
  try { data = raw ? JSON.parse(raw) : {}; } catch { data = { message: raw.slice(0, 1000) }; }
  if (!response.ok) throw new Error(`Lyric alignment worker returned HTTP ${response.status}`);
  return { provider: process.env.SPEECH_PROVIDER || "configured-speech-worker", status: response.status, data };
}
