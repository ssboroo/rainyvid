"use client";

import { useMemo, useState } from "react";
import { AudioLines, Clapperboard, Film, Globe2, Layers3, Music2, Plus, Sparkles, WandSparkles, Zap } from "lucide-react";
import { VIDEO_TYPES, type ProjectInput, type VideoType } from "@/lib/video-types";
import type { StoryboardPlan } from "@/lib/story-engine";

const copy = {
  mn: {
    eyebrow: "CLOUD VIDEO CREATION STUDIO",
    title: "Төсөөллөө кино болго.",
    subtitle: "Өгүүлэмж, хөгжим, дууны үг, богино контент — нэг студид.",
    create: "Шинэ төсөл эхлүүлэх",
    idea: "Санаагаа бичнэ үү",
    ideaHint: "Жишээ: Алс холын ирээдүйд ганцаардсан аялагч гэр рүүгээ буцах замаа хайна...",
    titleLabel: "Төслийн нэр",
    type: "Видео төрөл",
    language: "Ярианы хэл",
    duration: "Үргэлжлэх хугацаа",
    ratio: "Харьцаа",
    quality: "Горим",
    free: "Үнэгүй нөөц",
    balanced: "Тэнцвэртэй",
    cinematic: "Кино чанар",
    submit: "Төлөвлөгөө үүсгэх",
    note: "Таны төхөөрөмжийн GPU шаардлагагүй. Үүлэн үйлчилгээ ашиглах үед үйлчилгээ үзүүлэгчийн үнэгүй квот, боломж хамаарна.",
    workspace: "Таны бүтээлч орон зай",
    projects: "Бүх төрлийн видео",
    noProjects: "Эхний төслөө эхлүүлээрэй",
    status: "Бэлэн",
    provider: "Генерацийн үйлчилгээ",
    providerNote: "Энэ хувилбар төслийн бүтэц, storyboard төлөвлөгөөг бэлдэнэ. Бодит AI видео inference нь тохируулсан remote provider шаарддаг."
  },
  en: {
    eyebrow: "CLOUD VIDEO CREATION STUDIO",
    title: "Turn imagination into cinema.",
    subtitle: "Stories, music videos, lyrics and short-form content in one studio.",
    create: "Start a new project",
    idea: "Describe your idea",
    ideaHint: "A lonely traveler in a distant future searches for the way home...",
    titleLabel: "Project title",
    type: "Video type",
    language: "Spoken language",
    duration: "Duration",
    ratio: "Aspect ratio",
    quality: "Mode",
    free: "Free resources",
    balanced: "Balanced",
    cinematic: "Cinematic",
    submit: "Create plan",
    note: "No GPU is required on your device. Remote provider free quotas and availability may vary.",
    workspace: "Your creative space",
    projects: "Create any kind of video",
    noProjects: "Start your first project",
    status: "Ready",
    provider: "Generation provider",
    providerNote: "This foundation creates a project and storyboard plan. Actual AI video inference requires a configured remote provider."
  }
};

export default function Home() {
  const [locale, setLocale] = useState<"mn" | "en">("mn");
  const [showForm, setShowForm] = useState(false);
  const [kind, setKind] = useState<VideoType>("story");
  const [title, setTitle] = useState("");
  const [idea, setIdea] = useState("");
  const [language, setLanguage] = useState("Mongolian");
  const [duration, setDuration] = useState(30);
  const [ratio, setRatio] = useState<ProjectInput["aspectRatio"]>("9:16");
  const [quality, setQuality] = useState<ProjectInput["quality"]>("free");
  const [projects, setProjects] = useState<ProjectInput[]>([]);
  const [activePlan, setActivePlan] = useState<StoryboardPlan | null>(null);
  const [isCreating, setIsCreating] = useState(false);
  const [formError, setFormError] = useState("");
  const [videoJobStatus, setVideoJobStatus] = useState("");
  const [voiceJobStatus, setVoiceJobStatus] = useState("");
  const t = copy[locale];
  const selected = useMemo(() => VIDEO_TYPES.find(v => v.id === kind)!, [kind]);

  async function createProject() {
    if (!idea.trim() || isCreating) return;
    setIsCreating(true);
    setFormError("");
    const project: ProjectInput = { title: title.trim() || selected.title, type: kind, idea: idea.trim(), language, durationSeconds: duration, aspectRatio: ratio, quality };
    try {
      const response = await fetch("/api/storyboard", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(project) });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Could not create storyboard");
      setProjects(current => [project, ...current]);
      setActivePlan(data.plan as StoryboardPlan);
      setVideoJobStatus("");
      setVoiceJobStatus("");
      setShowForm(false);
      setTitle("");
      setIdea("");
    } catch (error) {
      setFormError(error instanceof Error ? error.message : "Something went wrong");
    } finally {
      setIsCreating(false);
    }
  }

  async function requestVideoInference() {
    const project = projects[0];
    if (!activePlan || !project || videoJobStatus === "Submitting...") return;
    setVideoJobStatus("Submitting...");
    try {
      const response = await fetch("/api/generate/video", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          prompt: [activePlan.creativeDirection, ...activePlan.beats.map(beat => beat.visualDirection)].join("\\n"),
          durationSeconds: project.durationSeconds, aspectRatio: project.aspectRatio,
          language: project.language, projectType: project.type,
          title: project.title,
          resolution: project.quality === "cinematic" ? "1080p" : "720p",
          beats: activePlan.beats.map(beat => ({
            beat: beat.beat, purpose: beat.purpose,
            visualDirection: beat.visualDirection, durationSeconds: beat.durationSeconds
          }))
        })
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Video provider request failed");
      const data = result.data || {};
      const jobId = data.job_id || data.id || data.request_id;
      if (typeof jobId !== "string" || !jobId) throw new Error("Renderer did not return a job ID");
      setVideoJobStatus(`Render queued · ${jobId}`);
      for (let attempt = 0; attempt < 180; attempt++) {
        await new Promise(resolve => window.setTimeout(resolve, 5000));
        const statusResponse = await fetch(`/api/generate/video/${encodeURIComponent(jobId)}`);
        const statusData = await statusResponse.json();
        if (!statusResponse.ok) throw new Error(statusData.error || "Could not read render status");
        if (statusData.status === "completed") {
          setVideoJobStatus(`Completed · MP4 ready · ${jobId}`);
          return;
        }
        if (statusData.status === "failed") throw new Error(String(statusData.error || "Video render failed"));
        setVideoJobStatus(`Rendering · ${Number(statusData.progress || 0)}%`);
      }
      setVideoJobStatus("Rendering continues in background. Refresh project status later.");
    } catch (error) {
      setVideoJobStatus(error instanceof Error ? error.message : "Video request failed");
    }
  }

  async function requestVoiceGeneration() {
    if (!activePlan || voiceJobStatus === "Submitting...") return;
    setVoiceJobStatus("Submitting...");
    try {
      const narration = activePlan.beats.map((beat, index) => `Scene ${index + 1}. ${beat.purpose}`).join(" ");
      const response = await fetch("/api/generate/speech", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: narration, language: projects[0]?.language || "Mongolian", format: "mp3" })
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Speech provider request failed");
      const data = result.data || {};
      setVoiceJobStatus(`Speech request completed · ${String(data.audio_url || data.url || data.id || "provider response received")}`);
    } catch (error) {
      setVoiceJobStatus(error instanceof Error ? error.message : "Speech request failed");
    }
  }

  return (
    <main className="min-h-screen px-5 pb-20 md:px-10">
      <header className="mx-auto flex max-w-7xl items-center justify-between border-b border-white/10 py-5">
        <a href="#" className="flex items-center gap-3 font-semibold tracking-[.22em]"><span className="grid h-9 w-9 place-items-center rounded-xl bg-[#b8f36b] text-black"><Film size={19}/></span> RAINY<span className="text-[#b8f36b]">VID</span></a>
        <div className="flex items-center gap-3"><a href="/editor" className="rounded-full border border-[#8275ff]/50 bg-[#8275ff]/15 px-4 py-2 text-xs font-semibold text-[#c7c0ff] hover:bg-[#8275ff]/25">Studio Editor ↗</a><span className="hidden text-xs text-white/40 sm:block">PRIVATE CREATIVE WORKSPACE</span><button onClick={() => setLocale(locale === "mn" ? "en" : "mn")} className="flex items-center gap-2 rounded-full border border-white/15 px-3 py-2 text-xs hover:border-[#b8f36b]/60"><Globe2 size={14}/>{locale.toUpperCase()}</button></div>
      </header>

      <section className="mx-auto grid max-w-7xl gap-12 py-16 md:grid-cols-[1.15fr_.85fr] md:py-24">
        <div className="flex flex-col justify-center">
          <div className="mb-6 flex items-center gap-2 text-[11px] font-semibold tracking-[.24em] text-[#b8f36b]"><span className="h-1.5 w-1.5 rounded-full bg-[#b8f36b]"/>{t.eyebrow}</div>
          <h1 className="max-w-3xl text-5xl font-semibold leading-[1.04] tracking-[-.055em] md:text-7xl">{t.title}</h1>
          <p className="mt-6 max-w-xl text-base leading-7 text-white/55 md:text-lg">{t.subtitle}</p>
          <div className="mt-9 flex flex-wrap gap-3"><button onClick={() => setShowForm(true)} className="flex items-center gap-2 rounded-full bg-[#b8f36b] px-6 py-3.5 text-sm font-bold text-[#11150c] transition hover:scale-[1.02]"><Plus size={17}/>{t.create}</button><span className="flex items-center gap-2 rounded-full border border-white/10 px-5 py-3 text-xs text-white/55"><Zap size={14} className="text-[#b8f36b]"/> GPU-free on your device</span></div>
          <p className="mt-5 max-w-lg text-xs leading-5 text-white/35">{t.note}</p>
        </div>
        <div className="relative min-h-[340px] overflow-hidden rounded-[2rem] border border-white/10 bg-[#11151a] p-6 md:min-h-[440px]">
          <div className="absolute inset-0 opacity-70" style={{background:"radial-gradient(circle at 70% 28%,rgba(184,243,107,.18),transparent 34%),radial-gradient(circle at 22% 80%,rgba(85,110,160,.2),transparent 40%)"}}/>
          <div className="relative flex h-full min-h-[290px] flex-col justify-between">
            <div className="flex items-center justify-between"><span className="text-[10px] tracking-[.22em] text-white/40">DIRECTOR&apos;S VIEW / 001</span><span className="rounded-full border border-[#b8f36b]/30 px-3 py-1 text-[10px] text-[#b8f36b]">STORY ENGINE</span></div>
            <div className="mx-auto my-7 grid h-48 w-48 place-items-center rounded-full border border-white/10" style={{background:"radial-gradient(circle,rgba(184,243,107,.12),transparent 68%)"}}><div className="grid h-32 w-32 place-items-center rounded-full border border-[#b8f36b]/30"><WandSparkles size={48} strokeWidth={1} className="text-[#b8f36b]"/></div></div>
            <div className="flex items-end justify-between"><div><div className="text-xs text-white/40">IDEA → STORY → SHOTS → VIDEO</div><div className="mt-2 text-xl font-medium">One idea. Infinite directions.</div></div><Sparkles className="text-[#b8f36b]" size={22}/></div>
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-7xl">
        <div className="mb-6 flex items-end justify-between"><div><div className="text-[10px] tracking-[.24em] text-[#b8f36b]">THE CREATIVE TOOLKIT</div><h2 className="mt-2 text-2xl font-semibold tracking-tight">{t.projects}</h2></div><span className="text-xs text-white/35">08 FORMATS</span></div>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {VIDEO_TYPES.map((v, i) => {
            const Icon = [Clapperboard, Music2, AudioLines, Film, Layers3, Sparkles, Zap, AudioLines][i];
            return <button key={v.id} onClick={() => {setKind(v.id);setShowForm(true);}} className="group rounded-2xl border border-white/10 bg-white/[.025] p-5 text-left transition hover:-translate-y-1 hover:border-[#b8f36b]/40 hover:bg-white/[.045]"><div className="mb-8 flex items-center justify-between"><Icon size={21} className="text-[#b8f36b]"/><span className="text-xs text-white/25">0{i+1}</span></div><div className="font-medium">{v.title}</div><p className="mt-2 text-xs leading-5 text-white/40">{v.description}</p></button>;
          })}
        </div>
      </section>

      <section className="mx-auto mt-16 max-w-7xl rounded-3xl border border-white/10 bg-white/[.025] p-6 md:p-8">
        <div className="flex flex-wrap items-center justify-between gap-4"><div><div className="text-[10px] tracking-[.2em] text-[#b8f36b]">{t.workspace}</div><h2 className="mt-2 text-2xl font-semibold">Projects <span className="text-white/30">({projects.length})</span></h2></div><button onClick={() => setShowForm(true)} className="flex items-center gap-2 rounded-full border border-white/15 px-4 py-2.5 text-xs hover:border-[#b8f36b]/50"><Plus size={14}/>{t.create}</button></div>
        {projects.length === 0 ? <div className="mt-8 rounded-2xl border border-dashed border-white/10 py-12 text-center text-sm text-white/35">{t.noProjects}</div> : <div className="mt-7 grid gap-3 md:grid-cols-2">{projects.map((p,i)=><article key={i} className="rounded-2xl border border-white/10 bg-black/20 p-5"><div className="flex justify-between text-xs text-white/35"><span>{p.type.toUpperCase()} · {p.durationSeconds}s · {p.aspectRatio}</span><span className="text-[#b8f36b]">{t.status}</span></div><h3 className="mt-3 text-lg font-medium">{p.title}</h3><p className="mt-2 line-clamp-2 text-sm text-white/45">{p.idea}</p><div className="mt-4 text-xs text-white/35">{p.language} · {p.quality}</div></article>)}</div>}
        {activePlan && <div className="mt-8 rounded-2xl border border-[#b8f36b]/20 bg-[#b8f36b]/[.035] p-5 md:p-7">
          <div className="flex flex-wrap items-center justify-between gap-3"><div><div className="text-[10px] tracking-[.2em] text-[#b8f36b]">DIRECTOR&apos;S STORYBOARD</div><h3 className="mt-2 text-xl font-semibold">{activePlan.projectTitle}</h3></div><span className="rounded-full border border-[#b8f36b]/30 px-3 py-1 text-[10px] text-[#b8f36b]">PLAN READY · {activePlan.totalDurationSeconds}s</span></div>
          <p className="mt-4 max-w-3xl text-sm leading-6 text-white/55">{activePlan.creativeDirection}</p>
          <div className="mt-6 grid gap-3 md:grid-cols-2 xl:grid-cols-3">{activePlan.beats.map((beat,index)=><article key={beat.beat} className="rounded-xl border border-white/10 bg-black/20 p-4"><div className="flex justify-between text-[10px] text-white/35"><span>SCENE 0{index+1}</span><span>{beat.durationSeconds}s</span></div><h4 className="mt-3 font-medium">{beat.beat}</h4><p className="mt-2 text-xs leading-5 text-white/45">{beat.purpose}</p><p className="mt-3 border-t border-white/10 pt-3 text-xs leading-5 text-white/35">{beat.visualDirection}</p></article>)}</div>
          <div className="mt-6 flex flex-wrap gap-3">
            <button onClick={requestVideoInference} disabled={!projects.length || videoJobStatus === "Submitting..."} className="rounded-full bg-[#b8f36b] px-5 py-3 text-xs font-bold text-[#10140c] disabled:opacity-40">Generate AI video</button>
            <button onClick={requestVoiceGeneration} disabled={!projects.length || voiceJobStatus === "Submitting..."} className="rounded-full border border-white/20 px-5 py-3 text-xs font-semibold text-white/75 disabled:opacity-40">Generate voice</button>
          </div>
          {videoJobStatus && <p className="mt-3 break-words text-xs text-white/55">Video: {videoJobStatus}</p>}
          {videoJobStatus.startsWith("Completed") && <a className="mt-3 inline-flex rounded-full border border-[#b8f36b]/40 px-4 py-2 text-xs text-[#b8f36b]" href={`/api/generate/video/${videoJobStatus.match(/[a-f0-9]{32}/i)?.[0] || ""}/file`} target="_blank" rel="noreferrer">Open rendered MP4</a>}
          {voiceJobStatus && <p className="mt-2 break-words text-xs text-white/55">Voice: {voiceJobStatus}</p>}
          <p className="mt-5 text-xs text-white/35">AI generation is sent to the configured remote provider. A successful request does not guarantee that the provider has finished rendering or stored the media.</p>
        </div>}
      </section>

      <footer className="mx-auto mt-14 flex max-w-7xl flex-wrap justify-between gap-3 border-t border-white/10 pt-6 text-[11px] text-white/30"><span>© 2026 RAINYVID STUDIO</span><span>BUILT FOR STORIES THAT MATTER</span></footer>

      {showForm && <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/75 p-4 backdrop-blur-sm"><div className="my-8 w-full max-w-2xl rounded-3xl border border-white/15 bg-[#11141b] p-6 shadow-2xl md:p-8">
        <div className="flex items-start justify-between"><div><div className="text-[10px] tracking-[.2em] text-[#b8f36b]">NEW CREATION</div><h2 className="mt-2 text-2xl font-semibold">{t.create}</h2></div><button onClick={() => setShowForm(false)} className="rounded-full border border-white/15 px-3 py-1 text-sm text-white/60">✕</button></div>
        <div className="mt-7 grid gap-5 sm:grid-cols-2">
          <label className="text-xs text-white/55 sm:col-span-2">{t.titleLabel}<input value={title} onChange={e=>setTitle(e.target.value)} placeholder="My next film" className="mt-2 w-full rounded-xl border border-white/10 bg-black/25 px-4 py-3 text-sm text-white outline-none focus:border-[#b8f36b]/50"/></label>
          <label className="text-xs text-white/55 sm:col-span-2">{t.type}<select value={kind} onChange={e=>setKind(e.target.value as VideoType)} className="mt-2 w-full rounded-xl border border-white/10 bg-[#171b24] px-4 py-3 text-sm text-white">{VIDEO_TYPES.map(v=><option key={v.id} value={v.id}>{v.title}</option>)}</select></label>
          <label className="text-xs text-white/55 sm:col-span-2">{t.idea}<textarea value={idea} onChange={e=>setIdea(e.target.value)} rows={4} placeholder={t.ideaHint} className="mt-2 w-full resize-y rounded-xl border border-white/10 bg-black/25 px-4 py-3 text-sm text-white outline-none focus:border-[#b8f36b]/50"/></label>
          <label className="text-xs text-white/55">{t.language}<select value={language} onChange={e=>setLanguage(e.target.value)} className="mt-2 w-full rounded-xl border border-white/10 bg-[#171b24] px-4 py-3 text-sm text-white">{["Mongolian","English","Japanese","Korean","Chinese","Spanish","French","German","Russian","Arabic","Hindi","Portuguese","Turkish","Thai","Vietnamese"].map(v=><option key={v}>{v}</option>)}</select></label>
          <label className="text-xs text-white/55">{t.duration}<select value={duration} onChange={e=>setDuration(Number(e.target.value))} className="mt-2 w-full rounded-xl border border-white/10 bg-[#171b24] px-4 py-3 text-sm text-white">{[15,30,45,60,90,120].map(v=><option key={v} value={v}>{v} sec</option>)}</select></label>
          <label className="text-xs text-white/55">{t.ratio}<select value={ratio} onChange={e=>setRatio(e.target.value as ProjectInput["aspectRatio"])} className="mt-2 w-full rounded-xl border border-white/10 bg-[#171b24] px-4 py-3 text-sm text-white"><option>9:16</option><option>16:9</option><option>1:1</option></select></label>
          <label className="text-xs text-white/55">{t.quality}<select value={quality} onChange={e=>setQuality(e.target.value as ProjectInput["quality"])} className="mt-2 w-full rounded-xl border border-white/10 bg-[#171b24] px-4 py-3 text-sm text-white"><option value="free">{t.free}</option><option value="balanced">{t.balanced}</option><option value="cinematic">{t.cinematic}</option></select></label>
        </div>
        <div className="mt-6 rounded-xl border border-[#b8f36b]/15 bg-[#b8f36b]/[.05] p-4 text-xs leading-5 text-white/50">{t.providerNote}</div>
        {formError && <p role="alert" className="mt-3 text-xs text-red-300">{formError}</p>}
        <button disabled={!idea.trim() || isCreating} onClick={createProject} className="mt-6 w-full rounded-full bg-[#b8f36b] px-5 py-3.5 text-sm font-bold text-[#10140c] disabled:cursor-not-allowed disabled:opacity-40">{isCreating ? "Building storyboard..." : t.submit}</button>
      </div></div>}
    </main>
  );
}
