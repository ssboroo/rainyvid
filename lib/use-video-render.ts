"use client";

import { useEffect, useState } from "react";

type RenderState = {
  status: "idle" | "submitting" | "queued" | "rendering" | "encoding" | "narrating" | "completed" | "failed" | "disconnected";
  progress: number;
  error?: string;
  engine?: string;
  frames_done?: number;
  frames_total?: number;
  videoUrl?: string;
  created_at?: number;
  started_at?: number;
  render_started_at?: number;
  finished_at?: number;
  duration_seconds?: number;
};

const initial: RenderState = { status: "idle", progress: 0 };
export function formatRenderTime(seconds: number | undefined): string {
  if (seconds === undefined || !Number.isFinite(seconds)) return "—";
  const value = Math.max(0, Math.round(seconds));
  const hours = Math.floor(value / 3600);
  const minutes = Math.floor((value % 3600) / 60);
  const remainder = value % 60;
  return hours ? `${hours}ц ${minutes}м ${remainder}с` : minutes ? `${minutes}м ${remainder}с` : `${remainder}с`;
}
const isJobId = (value: unknown): value is string => typeof value === "string" && /^[a-f0-9]{32}$/i.test(value);

export function useVideoRender(storageKey: string) {
  const [jobId, setJobId] = useState("");
  const [state, setState] = useState<RenderState>(initial);
  const [retry, setRetry] = useState(0);
  const [now, setNow] = useState(0);
  const busy = ["submitting", "queued", "rendering", "encoding", "narrating"].includes(state.status);

  useEffect(() => {
    if (!busy) return;
    const timer = window.setInterval(() => setNow(Date.now() / 1000), 1000);
    return () => window.clearInterval(timer);
  }, [busy]);

  useEffect(() => {
    try {
      const linked = new URLSearchParams(window.location.search).get("job");
      const stored = isJobId(linked) ? linked : localStorage.getItem(storageKey);
      if (isJobId(linked)) localStorage.setItem(storageKey, linked);
      if (isJobId(stored)) {
        setJobId(stored);
        setNow(Date.now() / 1000);
        setState({ status: "queued", progress: 0 });
      }
    } catch {}
  }, [storageKey]);

  useEffect(() => {
    if (!jobId) return;
    let active = true;
    let timer: ReturnType<typeof setTimeout>;
    let failures = 0;
    async function poll() {
      try {
        const response = await fetch("/api/generate/video/" + jobId, { cache: "no-store" });
        const result = await response.json();
        if (!response.ok) throw new Error(result.error || "Рэндэрийн төлөв авахад алдаа гарлаа.");
        if (!active) return;
        failures = 0;
        setNow(Date.now() / 1000);
        if (result.status === "completed") {
          setState({ ...result, status: "completed", progress: 100, videoUrl: "/api/generate/video/" + jobId + "/file" });
          return;
        }
        if (result.status === "failed") {
          setState({ ...result, status: "failed" });
          return;
        }
        setState({ ...result, progress: Math.max(0, Math.min(100, Number(result.progress) || 0)) });
      } catch (error) {
        if (!active) return;
        if (++failures >= 3) {
          setState(previous => ({ ...previous, status: "disconnected", error: error instanceof Error ? error.message : "Холболт тасарлаа." }));
          return;
        }
      }
      timer = setTimeout(poll, 2000);
    }
    void poll();
    return () => { active = false; clearTimeout(timer); };
  }, [jobId, retry]);

  async function submit(payload: unknown) {
    if (busy) return;
    setJobId("");
    const start = Date.now() / 1000;
    setNow(start);
    setState({ status: "submitting", progress: 0, created_at: start });
    try {
      localStorage.removeItem(storageKey);
    } catch {}
    try {
      const response = await fetch("/api/generate/video", {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload)
      });
      const result = await response.json();
      if (!response.ok) {
        const detail = result.details?.fieldErrors;
        const message = detail ? Object.entries(detail).map(([field, reasons]) => field + ": " + (reasons as string[]).join(", ")).join("; ") : result.error;
        throw new Error(message || "Видео үүсгэх хүсэлт амжилтгүй.");
      }
      const id = result.data?.job_id || result.data?.id || result.data?.request_id;
      if (!isJobId(id)) throw new Error("Рэндэрийн дугаар ирсэнгүй.");
      setState({ status: "queued", progress: 0, created_at: result.data?.created_at || start, duration_seconds: result.data?.duration_seconds });
      setJobId(id);
      try { localStorage.setItem(storageKey, id); } catch {}
    } catch (error) {
      setState({ status: "failed", progress: 0, created_at: start, finished_at: Date.now() / 1000, error: error instanceof Error ? error.message : "Үүсгэхэд алдаа гарлаа." });
    }
  }

  function reconnect() {
    setState(previous => ({ ...previous, status: "queued", error: undefined }));
    setRetry(value => value + 1);
  }

  const elapsed = state.created_at === undefined ? undefined : Math.max(0, (state.finished_at || now) - state.created_at);
  const remaining = state.status === "rendering" && state.render_started_at && state.frames_done && state.frames_total && state.frames_done >= 2
    ? Math.max(0, (now - state.render_started_at) / state.frames_done * (state.frames_total - state.frames_done))
    : undefined;
  return { state, busy, submit, reconnect, elapsed, remaining };
}
