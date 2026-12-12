import { readScultaAsset } from "@/lib/sculta";

export const runtime = "nodejs";
export async function GET(_request: Request, context: { params: Promise<{ assetId: string; filename: string }> }) {
  const { assetId, filename } = await context.params;
  try {
    const bytes = await readScultaAsset(assetId, filename);
    const isModel = filename === "model.glb";
    return new Response(new Uint8Array(bytes), { headers: {
      "Content-Type": isModel ? "model/gltf-binary" : "image/png",
      "Content-Disposition": `${isModel ? "attachment" : "inline"}; filename="rainyvid-${assetId}-${filename}"`,
      "Cache-Control": "private, max-age=3600"
    } });
  } catch {
    return Response.json({ error: "3D asset not found" }, { status: 404 });
  }
}
