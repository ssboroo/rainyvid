import { execFile } from "node:child_process";
import { randomBytes } from "node:crypto";
import { mkdir, readFile, rm, stat, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { promisify } from "node:util";
import { z } from "zod";

const run = promisify(execFile);
export const scultaAssetSchema = z.object({
  shape: z.enum(["box", "sphere", "cylinder", "cone", "torus", "tree", "tower"]),
  size: z.number().min(0.25).max(10).default(1),
  color: z.string().regex(/^#[a-f0-9]{6}$/i).default("#80c78a")
});
export type ScultaInput = z.infer<typeof scultaAssetSchema>;

const assetRoot = () => process.env.SCULTA_OUTPUT_DIR || join(tmpdir(), "rainyvid-sculta-assets");
export const validAssetId = (id: string) => /^[a-f0-9]{32}$/.test(id);

function modelScript(input: ScultaInput) {
  const size = input.size;
  const color = input.color.slice(1).match(/../g)!.map(value => (parseInt(value, 16) / 255).toFixed(4)).join(",");
  const material = ` | color(${color})`;
  const shapes = {
    box: `box(${size},${size},${size})`,
    sphere: `sphere(${size / 2})`,
    cylinder: `cyl(${size / 2},${size})`,
    cone: `cone(${size / 2},0,${size})`,
    torus: `torus(${size / 2},${size / 5})`,
    tree: "",
    tower: ""
  };
  if (input.shape === "tree") return `trunk = cyl(${size * .12},${size}) | color(0.34,0.22,0.12)\ncrown = sphere(${size * .48}) | move(0,0,${size})${material}\n`;
  if (input.shape === "tower") return `base = box(${size},${size},${size * .3}) | color(0.3,0.35,0.39)\ntower = box(${size * .65},${size * .65},${size * 2}) | move(0,0,${size * 1.15})${material}\nroof = cone(${size * .5},0,${size * .5}) | move(0,0,${size * 2.4}) | color(0.18,0.21,0.25)\n`;
  return `model = ${shapes[input.shape]}${material}\n`;
}

export async function generateScultaAsset(input: ScultaInput) {
  const engine = process.env.SCULTA_CLI_PATH;
  if (!engine) throw new Error("Sculta engine is not configured. Use the full Windows installer.");
  const id = randomBytes(16).toString("hex");
  const output = join(assetRoot(), id);
  await mkdir(output, { recursive: true });
  try {
    const script = join(output, "model.sculta");
    const model = join(output, "model.glb");
    const preview = join(output, "preview.png");
    await writeFile(script, modelScript(input), "utf8");
    await run(process.execPath, [engine, "eval", "--scene", "--strict", "--out", model, "--render", preview, "--view", "iso", "--size", "768", script], { timeout: 60_000, maxBuffer: 256_000, windowsHide: true });
    if ((await stat(model)).size < 12 || (await stat(preview)).size < 8) throw new Error("Sculta returned an incomplete asset.");
    return { id, shape: input.shape, previewUrl: `/api/assets/sculta/${id}/preview.png`, modelUrl: `/api/assets/sculta/${id}/model.glb` };
  } catch (error) {
    await rm(output, { recursive: true, force: true });
    const detail = error instanceof Error ? error.message.slice(0, 500) : "Unknown engine error";
    throw new Error("Sculta asset generation failed: " + detail);
  }
}

export async function readScultaAsset(id: string, filename: string) {
  if (!validAssetId(id) || !["model.glb", "preview.png"].includes(filename)) throw new Error("Invalid asset identifier");
  return readFile(join(assetRoot(), id, filename));
}
