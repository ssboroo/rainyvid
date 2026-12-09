import { NextResponse } from "next/server";

export const runtime = "nodejs";

export async function GET() {
  const videoConfigured = Boolean(process.env.VIDEO_PROVIDER && process.env.VIDEO_PROVIDER !== "none" && process.env.VIDEO_PROVIDER_URL);
  const speechConfigured = Boolean(process.env.SPEECH_PROVIDER && process.env.SPEECH_PROVIDER !== "none" && process.env.SPEECH_PROVIDER_URL);
  return NextResponse.json({
    ok: true,
    app: "RAINYVID",
    version: "0.2.0",
    mode: "cloud-first-provider-adapters",
    inference: {
      localGpuRequired: false,
      videoProviderConfigured: videoConfigured,
      speechProviderConfigured: speechConfigured,
      paidInferenceAllowed: process.env.VIDEO_PROVIDER_ALLOW_PAID === "true"
    },
    persistence: { configured: Boolean(process.env.DATABASE_URL) },
    timestamp: new Date().toISOString()
  });
}
