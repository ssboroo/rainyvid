import { timingSafeEqual } from "node:crypto";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js";
import { z } from "zod";
import { createStoryboard, storyboardRequestSchema } from "@/lib/story-engine";
import { resolveVideoReferences, videoRequestSchema } from "@/lib/video-request";
import { getVideoJob, submitVideoJob } from "@/lib/remote-provider";
import { generateScultaAsset, readScultaAsset, scultaAssetSchema } from "@/lib/sculta";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const localUrl = process.env.RAINYVID_APP_URL || "http://127.0.0.1:3210";
const idSchema = z.string().regex(/^[a-f0-9]{32}$/i);
const readOnly = { readOnlyHint: true, destructiveHint: false, openWorldHint: false };
const localWrite = { readOnlyHint: false, destructiveHint: false, openWorldHint: false };

function result(value: unknown) {
  return { content: [{ type: "text" as const, text: JSON.stringify(value, null, 2) }] };
}

function toolError(error: unknown) {
  return { isError: true, content: [{ type: "text" as const, text: error instanceof Error ? error.message : "RAINYVID tool failed" }] };
}

function authorized(request: Request) {
  const url = new URL(request.url);
  const loopback = (host: string) => ["127.0.0.1", "localhost", "[::1]"].includes(host);
  const originHeader = request.headers.get("origin");
  if (originHeader && originHeader !== process.env.RAINYVID_MCP_ALLOWED_ORIGIN) {
    try {
      const origin = new URL(originHeader);
      const requestHost = new URL(url.protocol + "//" + (request.headers.get("host") || url.host));
      const sameLocalService = loopback(origin.hostname) && loopback(requestHost.hostname)
        && origin.port === requestHost.port && origin.protocol === requestHost.protocol;
      if (origin.origin !== url.origin && !sameLocalService) return false;
    } catch { return false; }
  }
  const token = process.env.RAINYVID_MCP_TOKEN;
  if (token) {
    const supplied = Buffer.from(request.headers.get("authorization") || "");
    const expected = Buffer.from("Bearer " + token);
    return supplied.length === expected.length && timingSafeEqual(supplied, expected);
  }
  // The desktop server listens on loopback. A local browser may use localhost
  // or 127.0.0.1 for the same service; deployments must configure authentication.
  try {
    const requestHost = new URL(url.protocol + "//" + (request.headers.get("host") || url.host));
    return loopback(requestHost.hostname);
  } catch { return false; }
}

function createServer() {
  const server = new McpServer({ name: "RAINYVID Studio", version: "0.2.3" }, {
    instructions: "Create and direct local procedural videos. Use storyboard or scene reference images, then start a video job and poll its status. Sculta assets provide real GLB models and PNG reference previews."
  });

  // Each handler validates its input using the same public API schemas.
  // Keep SDK schema inference at the boundary to avoid expanding recursive Zod types.
  type Registration = (name: string, config: { title: string; description: string; inputSchema: unknown; annotations: typeof readOnly }, handler: (input: unknown) => Promise<unknown>) => unknown;
  const registerTool = (name: string, config: Parameters<Registration>[1], handler: Parameters<Registration>[2]) =>
    (server.registerTool as unknown as Registration).call(server, name, config, handler);

  registerTool("create_storyboard", {
    title: "Create a story plan",
    description: "Prepare a scene plan for a story, short, music or explainer video.",
    inputSchema: storyboardRequestSchema,
    annotations: readOnly
  }, async input => {
    try { return result(createStoryboard(storyboardRequestSchema.parse(input))); }
    catch (error) { return toolError(error); }
  });

  registerTool("create_sculta_asset", {
    title: "Create 3D model",
    description: "Generate a local 3D GLB object and PNG preview using Sculta. The resulting id can be used as a video referenceAssetId.",
    inputSchema: scultaAssetSchema,
    annotations: localWrite
  }, async input => {
    try {
      const asset = await generateScultaAsset(scultaAssetSchema.parse(input));
      const preview = await readScultaAsset(asset.id, "preview.png");
      return {
        content: [
          { type: "text" as const, text: JSON.stringify({ ...asset, previewUrl: localUrl + asset.previewUrl, modelUrl: localUrl + asset.modelUrl }) },
          { type: "image" as const, mimeType: "image/png", data: preview.toString("base64") }
        ]
      };
    } catch (error) { return toolError(error); }
  });

  registerTool("start_video_render", {
    title: "Start video render",
    description: "Create a 3–120 second local MP4 video. Provide scene beats with optional referenceAssetId or referenceImage; narration is optional. Returns a job ID to check status.",
    inputSchema: videoRequestSchema.innerType(),
    annotations: localWrite
  }, async input => {
    try {
      const job = await submitVideoJob(await resolveVideoReferences(videoRequestSchema.parse(input)));
      const data = job.data as { job_id?: string };
      return result({ ...job, ...(data.job_id ? { openUrl: localUrl + "/?job=" + data.job_id } : {}) });
    } catch (error) { return toolError(error); }
  });

  registerTool("get_render_status", {
    title: "Get video progress",
    description: "Return live render status, progress percent, frame counts and timing for a submitted job.",
    inputSchema: { jobId: idSchema },
    annotations: readOnly
  }, async input => {
    try {
      const { jobId } = z.object({ jobId: idSchema }).parse(input);
      const job = await getVideoJob(jobId);
      return result({ ...(job.data as Record<string, unknown>), openUrl: localUrl + "/?job=" + jobId });
    } catch (error) { return toolError(error); }
  });

  registerTool("get_video_download", {
    title: "Get finished MP4",
    description: "Return a completed video's local download URL and, for video files up to 6 MB, the MP4 content.",
    inputSchema: { jobId: idSchema },
    annotations: readOnly
  }, async input => {
    try {
      const { jobId } = z.object({ jobId: idSchema }).parse(input);
      const job = await getVideoJob(jobId);
      const data = job.data as { status?: string };
      if (data.status !== "completed") return result({ jobId, status: data.status, message: "Video is still processing." });
      const downloadUrl = localUrl + "/api/generate/video/" + jobId + "/file";
      const mediaBase = process.env.VIDEO_PROVIDER_MEDIA_BASE_URL;
      if (!mediaBase) return result({ jobId, downloadUrl });
      const upstream = await fetch(mediaBase.replace(/\/$/, "") + "/v1/videos/" + jobId, {
        headers: process.env.VIDEO_PROVIDER_API_KEY ? { Authorization: "Bearer " + process.env.VIDEO_PROVIDER_API_KEY } : {},
        signal: AbortSignal.timeout(60_000)
      });
      const length = Number(upstream.headers.get("content-length"));
      if (!upstream.ok || !length || length > 6_000_000) {
        await upstream.body?.cancel();
        return result({ jobId, downloadUrl, message: "Download on the local RAINYVID device." });
      }
      const bytes = Buffer.from(await upstream.arrayBuffer());
      if (bytes.byteLength > 6_000_000) return result({ jobId, downloadUrl });
      return { content: [
        { type: "text" as const, text: JSON.stringify({ jobId, downloadUrl }) },
        { type: "resource" as const, resource: { uri: `rainyvid://video/${jobId}`, mimeType: "video/mp4", blob: bytes.toString("base64") } }
      ] };
    } catch (error) { return toolError(error); }
  });
  return server;
}

export async function POST(request: Request) {
  if (!authorized(request)) return Response.json({ error: "MCP authorization required" }, { status: 403 });
  const server = createServer();
  const transport = new WebStandardStreamableHTTPServerTransport({ sessionIdGenerator: undefined, enableJsonResponse: true });
  try {
    await server.connect(transport);
    return await transport.handleRequest(request);
  } finally {
    await server.close();
  }
}

export function GET() {
  return new Response("RAINYVID supports stateless MCP HTTP POST requests.", { status: 405, headers: { Allow: "POST" } });
}
