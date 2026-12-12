import { NextResponse } from "next/server";
import { generateScultaAsset, scultaAssetSchema } from "@/lib/sculta";

export const runtime = "nodejs";
export async function POST(request: Request) {
  const parsed = scultaAssetSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Invalid 3D asset options", details: parsed.error.flatten() }, { status: 400 });
  try {
    return NextResponse.json({ ok: true, ...await generateScultaAsset(parsed.data) });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Sculta asset generation failed" }, { status: 502 });
  }
}
