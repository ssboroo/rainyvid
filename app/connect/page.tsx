"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowLeft, Cable, CheckCircle2, Clipboard, ExternalLink, Film, Layers3, Link2, LoaderCircle, Sparkles, Timer } from "lucide-react";

const tools = [
  { name: "create_storyboard", detail: "Өгүүлэмжийн scene төлөвлөх", Icon: Layers3 },
  { name: "create_sculta_asset", detail: "3D GLB загвар болон reference PNG үүсгэх", Icon: Sparkles },
  { name: "start_video_render", detail: "Видео render эхлүүлэх", Icon: Film },
  { name: "get_render_status", detail: "Хувь, хугацаа, кадрын мэдээлэл авах", Icon: Timer },
  { name: "get_video_download", detail: "Бэлэн MP4 холбоос авах", Icon: Link2 }
];

export default function ConnectPage() {
  const [copied, setCopied] = useState(false);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState("");
  const endpoint = "http://127.0.0.1:3210/mcp";

  async function copyEndpoint() {
    try { await navigator.clipboard.writeText(endpoint); setCopied(true); }
    catch { setStatus("Холбоосыг гараар хуулна уу."); }
  }

  async function checkServer() {
    setBusy(true);
    setStatus("");
    try {
      const response = await fetch("/mcp", {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "application/json, text/event-stream" },
        body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "initialize", params: { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "rainyvid", version: "0.2.3" } } })
      });
      const result = await response.json();
      if (!response.ok || !result.result?.serverInfo) throw new Error("MCP сервертэй холбогдсонгүй.");
      setStatus("Локал MCP сервер бэлэн. ChatGPT-д Secure MCP Tunnel-ээр холбоно уу.");
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "Холболт амжилтгүй.");
    } finally { setBusy(false); }
  }

  return <main className="min-h-screen bg-[radial-gradient(ellipse_at_top_right,#1d2c25_0%,#0c1116_45%,#090c10_75%)] px-5 pb-12 text-white md:px-10">
    <div className="mx-auto max-w-5xl py-8">
      <Link href="/" className="flex w-fit items-center gap-2 text-sm text-white/55 hover:text-white"><ArrowLeft size={17}/> Студи руу буцах</Link>
      <header className="mt-8 flex items-center gap-4"><span className="grid h-16 w-16 place-items-center rounded-3xl border border-[#b8f36b]/30 bg-[#b8f36b]/10 text-[#b8f36b]"><Cable size={32}/></span><div><h1 className="text-3xl font-semibold md:text-4xl">ChatGPT MCP</h1><p className="mt-2 text-sm text-white/55">RAINYVID-ийн локал хэрэгслүүдийг ChatGPT-ээс удирдах</p></div></header>
      <div className="mt-8 grid gap-5 lg:grid-cols-2">
        <section className="rounded-3xl border border-white/10 bg-[#12181d] p-6">
          <h2 className="text-lg font-semibold">Локал сервер</h2>
          <p className="mt-3 text-sm leading-6 text-white/60">Windows апп ассан үед MCP endpoint ажиллана. ChatGPT-ийн Secure MCP Tunnel-д энэ локал URL-ийг тохируулна.</p>
          <div className="mt-5 flex items-center gap-2 rounded-xl border border-white/10 bg-black/30 p-3"><code className="flex-1 break-all text-sm text-[#b8f36b]">{endpoint}</code><button onClick={copyEndpoint} title="URL хуулах" className="rounded-lg bg-white/5 p-2">{copied ? <CheckCircle2 size={17}/> : <Clipboard size={17}/>}</button></div>
          <button onClick={checkServer} disabled={busy} className="mt-4 flex w-full items-center justify-center gap-2 rounded-xl bg-[#b8f36b] p-3 font-semibold text-black disabled:opacity-40">{busy ? <LoaderCircle className="animate-spin" size={17}/> : <CheckCircle2 size={17}/>} Сервер шалгах</button>
          {status && <p role="status" className="mt-3 rounded-xl border border-white/10 p-3 text-sm text-white/70">{status}</p>}
          <h3 className="mt-7 text-sm font-semibold">Холбох алхам</h3>
          <ol className="mt-3 list-decimal space-y-3 pl-5 text-sm leading-6 text-white/60">
            <li><a href="https://platform.openai.com/settings/organization/tunnels" target="_blank" rel="noreferrer" className="text-[#b8f36b]">OpenAI Platform</a> дээр tunnel үүсгэж, runtime key болон tunnel ID-гаа авна.</li>
            <li>Windows Start цэснээс <b>RAINYVID MCP Setup</b> нээнэ. Багцад орсон албан ёсны tunnel-client-ийн заавраар дээрх локал URL-ийг тохируулна. <a href="https://github.com/openai/tunnel-client/releases/latest" target="_blank" rel="noreferrer" className="text-[#b8f36b]">Client хувилбарууд</a></li>
            <li>Client ажиллаж байх үед ChatGPT Plugins → Add custom MCP server → Tunnel сонгоод ижил tunnel ID-г холбоно.</li>
          </ol>
          <a href="https://developers.openai.com/api/docs/guides/secure-mcp-tunnels" target="_blank" rel="noreferrer" className="mt-5 flex w-fit items-center gap-2 text-sm text-[#b8f36b]">OpenAI-ийн холболтын заавар <ExternalLink size={15}/></a>
        </section>
        <section className="rounded-3xl border border-white/10 bg-[#12181d] p-6">
          <h2 className="text-lg font-semibold">MCP хэрэгслүүд</h2>
          <div className="mt-4 space-y-3">{tools.map(({ name, detail, Icon })=><article key={name} className="flex items-center gap-3 rounded-xl border border-white/10 bg-black/20 p-4"><span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-[#b8f36b]/10 text-[#b8f36b]"><Icon size={20}/></span><div><b className="text-sm">{detail}</b><code className="mt-1 block text-xs text-white/40">{name}</code></div></article>)}</div>
          <p className="mt-5 text-xs leading-5 text-white/45">MCP сервер компьютер дээр ажиллана. ChatGPT холболтод таны аккаунтын Secure MCP Tunnel тохиргоо шаардлагатай. MCP-ийн буцаасан openUrl холбоосоор апп дотор рэндэрийн хувь, хугацааг харах боломжтой.</p>
        </section>
      </div>
    </div>
  </main>;
}
