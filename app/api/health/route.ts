import { NextResponse } from "next/server";

export const runtime = "nodejs";

export async function GET() {
  return NextResponse.json({
    ok: true,
    app: "RAINYVID",
    version: "0.1.0",
    mode: "foundation",
    inference: {
      localGpuRequired: false,
      videoProviderConfigured: Boolean(process.env.VIDEO_PROVIDER && process.env.VIDEO_PROVIDER !== "none"),
      paidInferenceAllowed: process.env.VIDEO_PROVIDER_ALLOW_PAID === "true"
    },
    timestamp: new Date().toISOString()
  });
}
