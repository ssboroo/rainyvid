"use client";

import { useState } from "react";
import Link from "next/link";
import { ScultaPanel } from "./components/sculta-panel";
import { Download, Film, Layers3, Play, RefreshCw, Sparkles, Plus, ImagePlus, ChevronUp, ChevronDown, X, Clock3, Gauge, CheckCircle2, LoaderCircle, Clapperboard, Mic2, Settings2, MonitorPlay, ImageIcon, Timer, WandSparkles, CircleAlert, Cpu, Cable } from "lucide-react";
import { VIDEO_TYPES, type VideoType } from "@/lib/video-types";
import { formatRenderTime, useVideoRender } from "@/lib/use-video-render";
import type { StoryboardPlan } from "@/lib/story-engine";

const scenes = [
  ["auto", "Автомат"], ["mountains", "Уул нуруу"], ["forest", "Ой мод"],
  ["desert", "Цөл"], ["ocean", "Далай"], ["city", "Хот"], ["space", "Сансар"]
] as const;


type StoryScene = { id: string; title: string; description: string; seconds: number; referenceImage?: string };
const emptyScene = (): StoryScene => ({ id: crypto.randomUUID(), title: "", description: "", seconds: 3 });

async function prepareReference(file: File): Promise<string> {
  if (!["image/jpeg", "image/png", "image/webp"].includes(file.type) || file.size > 20_000_000) {
    throw new Error("JPG, PNG эсвэл WEBP зураг сонгоно уу. Дээд хэмжээ 20 МБ.");
  }
  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    const scale = Math.min(1, 1600 / Math.max(image.naturalWidth, image.naturalHeight));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
    const context = canvas.getContext("2d");
    if (!context) throw new Error("Зураг боловсруулах боломжгүй.");
    context.fillStyle = "#151515";
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL("image/jpeg", .82);
  } finally {
    URL.revokeObjectURL(url);
  }
}

export default function Home() {
  const [prompt, setPrompt] = useState("");
  const [title, setTitle] = useState("");
  const [duration, setDuration] = useState(3);
  const [aspectRatio, setAspectRatio] = useState("16:9");
  const [resolution, setResolution] = useState("720p");
  const [profile, setProfile] = useState("eco");
  const [environment, setEnvironment] = useState("auto");
  const [kind, setKind] = useState<VideoType>("story");
  const [language, setLanguage] = useState("Mongolian");
  const [plan, setPlan] = useState<StoryboardPlan | null>(null);
  const [planError, setPlanError] = useState("");
  const [planning, setPlanning] = useState(false);
  const [storyScenes, setStoryScenes] = useState<StoryScene[]>([]);
  const [referenceError, setReferenceError] = useState("");
  const [uploadsPending, setUploadsPending] = useState(0);
  const [sharedReference, setSharedReference] = useState<string>();
  const [narration, setNarration] = useState("");
  const [narrationLanguage, setNarrationLanguage] = useState("mn");
  const effectiveDuration = storyScenes.length ? storyScenes.reduce((sum, scene) => sum + scene.seconds, 0) : duration;
  const { state, busy, submit, reconnect, elapsed, remaining } = useVideoRender("rainyvid.quick-render.v1");

  const labels = {
    idle: "Видео үүсгэхэд бэлэн",
    submitting: "Хүсэлт илгээж байна",
    queued: "Дараалалд орлоо",
    rendering: "Дүрс боловсруулж байна",
    encoding: "MP4 файл үүсгэж байна",
    narrating: "Өгүүлэмжийн дуу үүсгэж байна",
    completed: "Видео бэлэн",
    failed: "Видео үүсгэхэд алдаа гарлаа",
    disconnected: "Рэндэртэй холбогдож чадсангүй"
  };
  const field = "mt-2 w-full rounded-xl border border-white/10 bg-[#0d1115] px-3.5 py-3 text-sm text-white outline-none transition focus:border-[#b8f36b]/70 focus:ring-2 focus:ring-[#b8f36b]/10";
  const projectTitle = title.trim() || "Миний видео";
  const stage = state.status === "completed" ? 3 : state.status === "encoding" || state.status === "narrating" ? 2 : state.status === "rendering" ? 1 : 0;
  const renderSteps = [
    { name: "Эхлүүлэх", Icon: Clock3 },
    { name: "Дүрс", Icon: Clapperboard },
    { name: "MP4", Icon: state.status === "narrating" ? Mic2 : Film },
    { name: "Бэлэн", Icon: CheckCircle2 }
  ];

  function updateScene(id: string, patch: Partial<StoryScene>) {
    setStoryScenes(previous => previous.map(scene => scene.id === id ? { ...scene, ...patch } : scene));
  }

  function moveScene(index: number, direction: number) {
    setStoryScenes(previous => {
      const next = [...previous];
      [next[index], next[index + direction]] = [next[index + direction], next[index]];
      return next;
    });
  }

  async function uploadReference(file: File, id?: string) {
    setReferenceError("");
    setUploadsPending(count => count + 1);
    try {
      const image = await prepareReference(file);
      if (id) updateScene(id, { referenceImage: image });
      else setSharedReference(image);
    } catch (error) {
      setReferenceError(error instanceof Error ? error.message : "Reference зураг уншиж чадсангүй.");
    } finally {
      setUploadsPending(count => count - 1);
    }
  }

  async function createPlan() {
    setPlanning(true);
    setPlanError("");
    try {
      const response = await fetch("/api/storyboard", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({
        title: projectTitle, type: kind, idea: prompt.trim(), language, durationSeconds: duration, aspectRatio, quality: profile === "quality" ? "cinematic" : profile === "balanced" ? "balanced" : "free"
      }) });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Төлөвлөгөө үүсгэж чадсангүй.");
      const storyboard = result.plan as StoryboardPlan;
      setPlan(storyboard);
      setStoryScenes(storyboard.beats.map((beat, index) => ({
        id: crypto.randomUUID(), title: "Scene " + (index + 1),
        description: beat.visualDirection.slice(0, 1000),
        seconds: Math.min(20, beat.durationSeconds)
      })));
    } catch (error) {
      setPlanError(error instanceof Error ? error.message : "Алдаа гарлаа.");
    } finally {
      setPlanning(false);
    }
  }

  return (
    <main className="min-h-screen bg-[radial-gradient(ellipse_at_top_right,#1d2c25_0%,#0c1116_38%,#090c10_72%)] px-5 pb-12 text-white md:px-10">
      <header className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 border-b border-white/10 py-5">
        <Link href="/" className="flex items-center gap-3 text-lg font-semibold tracking-widest"><span className="grid h-11 w-11 place-items-center rounded-2xl bg-[#b8f36b] text-black shadow-[0_0_28px_#b8f36b33]"><Clapperboard size={24}/></span>RAINY<span className="-ml-3 text-[#b8f36b]">VID</span></Link>
        <div className="flex flex-wrap items-center gap-2"><a href="/connect" className="flex items-center gap-2 rounded-xl border border-[#b8f36b]/25 bg-[#b8f36b]/5 px-4 py-3 text-sm text-[#b8f36b]"><Cable size={17}/> ChatGPT MCP</a><Link href="/editor" className="flex items-center gap-2 rounded-xl border border-white/15 px-4 py-3 text-sm hover:border-[#b8f36b]"><Layers3 size={17}/> Дэлгэрэнгүй студи</Link></div>
      </header>

      <section className="mx-auto max-w-7xl py-9 md:py-12">
        <div className="flex items-center gap-4"><div className="grid h-14 w-14 place-items-center rounded-2xl border border-[#b8f36b]/20 bg-[#b8f36b]/10 text-[#b8f36b]"><WandSparkles size={30}/></div><div><h1 className="text-3xl font-semibold tracking-tight md:text-5xl">Видео үүсгэх</h1><div className="mt-2 flex items-center gap-2 text-xs text-[#b8f36b]"><Cpu size={15}/> Offline Studio · v0.2.3</div></div></div>
        <p className="mt-3 max-w-2xl text-sm leading-6 text-white/60">Санаагаа бичиж, орчин болон хугацаагаа сонгоод хөдөлгөөнт 2D эсвэл 3D MP4 видео үүсгэнэ. Офлайн CPU рэндэр нь бэлэн 3D орчны геометр болон хөдөлгөөнт дүрс ашигладаг. Эхлээд 3 секундийн хурдан горимыг туршаарай.</p>

        <div className="mt-8 grid gap-6 lg:grid-cols-[1fr_1.15fr] lg:items-start">
          <form className="space-y-5 rounded-3xl border border-white/10 bg-[#12181d]/95 p-5 shadow-[0_16px_60px_#0004] md:p-7" onSubmit={event => {
            event.preventDefault();
            const storyboard = storyScenes.length ? storyScenes : sharedReference ? Array.from({ length: Math.ceil(duration / 20) }, (_, index) => ({
              id: String(index), title: projectTitle, description: prompt.trim().slice(0, 1000), seconds: Math.min(20, duration - index * 20), referenceImage: undefined
            })) : [];
            const beats = storyboard.map(scene => ({
              beat: scene.title.trim() || "Scene", purpose: scene.description.trim().slice(0, 500),
              visualDirection: scene.description.trim().slice(0, 1000), durationSeconds: scene.seconds,
              referenceImage: scene.referenceImage
            }));
            const referencesSize = beats.reduce((sum, scene) => sum + (scene.referenceImage?.length || 0), sharedReference?.length || 0);
            if (referencesSize > 12_000_000) { setReferenceError("Reference зургуудын нийт хэмжээ хэтэрлээ. Цөөн зураг ашиглана уу."); return; }
            setReferenceError("");
            void submit({
              prompt: prompt.trim(), title: projectTitle, durationSeconds: effectiveDuration, aspectRatio, resolution,
              computeProfile: profile, language, projectType: kind, beats, referenceImage: sharedReference,
              scene: { environment, cameraMotion: "dolly", timeOfDay: "sunset", atmosphere: "clear" },
              ...(narration.trim() ? { narration: { text: narration.trim(), language: narrationLanguage } } : {})
            });
          }}>
            <div className="flex items-center gap-2 border-b border-white/10 pb-4 text-sm font-semibold"><Settings2 size={18} className="text-[#b8f36b]"/> Төслийн тохиргоо</div><label className="block text-sm font-medium">Видеоны санаа<textarea required minLength={8} maxLength={5000} value={prompt} onChange={event => setPrompt(event.target.value)} rows={4} placeholder="Жишээ: Нар жаргаж буй цаст уулын дээгүүр камер аажмаар ниснэ." className={field + " resize-y"}/></label>
            <label className="block text-sm font-medium">Нэр (заавал биш)<input value={title} maxLength={120} onChange={event => setTitle(event.target.value)} placeholder="Миний видео" className={field}/></label>
            <div className="grid grid-cols-2 gap-4">
              <label className="text-sm">Орчин<select value={environment} onChange={event => setEnvironment(event.target.value)} className={field}>{scenes.map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
              <label className="text-sm">Хугацаа<select disabled={storyScenes.length > 0} value={storyScenes.length ? effectiveDuration : duration} onChange={event => setDuration(Number(event.target.value))} className={field}>{(storyScenes.length ? [effectiveDuration] : [3, 5, 10, 15, 30, 60, 90, 120]).map(value => <option key={value} value={value}>{value} сек</option>)}</select></label>
              <label className="text-sm">Харьцаа<select value={aspectRatio} onChange={event => setAspectRatio(event.target.value)} className={field}><option>16:9</option><option>9:16</option><option>1:1</option></select></label>
              <label className="text-sm">Нягтрал<select value={resolution} onChange={event => setResolution(event.target.value)} className={field}><option>720p</option><option>1080p</option></select></label>
              <label className="col-span-2 text-sm">Рэндэрийн чанар<select value={profile} onChange={event => setProfile(event.target.value)} className={field}><option value="eco">Хурдан туршилт</option><option value="balanced">Тэнцвэртэй</option><option value="quality">Өндөр чанар · удаан</option></select></label>
              <label className="col-span-2 text-sm">Төслийн төрөл<select value={kind} onChange={event => setKind(event.target.value as VideoType)} className={field}>{VIDEO_TYPES.map(type => <option key={type.id} value={type.id}>{({story:"Өгүүлэмж",music:"Дууны видео",lyrics:"Дууны үг",short:"Богино видео",documentary:"Баримтат",explainer:"Тайлбар",advert:"Сурталчилгаа",visualizer:"Хөдөлгөөнт дүрс"})[type.id]}</option>)}</select></label>
            </div>
            <section className="space-y-3 rounded-xl border border-white/10 p-4">
              <div className="flex items-center justify-between gap-3"><h2 className="flex items-center gap-2 text-sm font-semibold"><ImageIcon size={18} className="text-[#b8f36b]"/> Reference зураг</h2><label className="flex cursor-pointer items-center gap-2 rounded-lg border border-white/15 px-3 py-2 text-xs"><ImagePlus size={16}/> Зураг оруулах<input type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" onChange={event => { const file = event.target.files?.[0]; if (file) void uploadReference(file); event.currentTarget.value = ""; }}/></label></div>
              <p className="text-xs leading-5 text-white/55">Бүх scene-д ашиглах үндсэн зураг. Scene бүрд тусдаа зураг сонгодог.</p>
              {sharedReference && <div className="flex items-center gap-3"><div className="h-20 w-28 rounded-lg bg-cover bg-center" style={{backgroundImage: `url(${sharedReference})`}}/><button type="button" onClick={() => setSharedReference(undefined)} className="text-xs text-red-300">Арилгах</button></div>}
            </section>

            <ScultaPanel onReference={uploadReference}/>

            <section className="space-y-3 rounded-xl border border-white/10 p-4">
              <div className="flex items-center justify-between gap-3"><h2 className="flex items-center gap-2 text-sm font-semibold"><Layers3 size={18} className="text-[#b8f36b]"/> Scene · {effectiveDuration} сек</h2><button type="button" disabled={storyScenes.length >= 24 || (storyScenes.length > 0 && effectiveDuration >= 120)} onClick={() => setStoryScenes(previous => [...previous, { ...emptyScene(), seconds: Math.min(3, 120 - (previous.length ? effectiveDuration : 0)) }])} className="flex items-center gap-1 rounded-lg border border-white/15 px-3 py-2 text-xs disabled:opacity-40"><Plus size={15}/> Scene нэмэх</button></div>
              <button type="button" onClick={createPlan} disabled={planning || prompt.trim().length < 8 || storyScenes.length > 0} className="rounded-lg border border-white/15 px-3 py-2 text-xs disabled:opacity-40">{planning ? "Бэлтгэж байна…" : "Санаанаас storyboard үүсгэх"}</button>
              {planError && <p className="text-xs text-red-300">{planError}</p>}
              {!storyScenes.length && <p className="text-xs leading-5 text-white/50">Scene нэмээд гарчиг, тайлбар, хугацаа, зураг тус бүрийг тохируулна.</p>}
              {storyScenes.map((scene, index) => <article key={scene.id} className="space-y-2 rounded-xl border border-white/10 bg-black/20 p-3">
                <div className="flex items-center justify-between gap-2"><b className="text-xs uppercase text-[#b8f36b]">Scene {index + 1}</b><div className="flex items-center gap-1"><button type="button" title="Дээш" disabled={index === 0} onClick={() => moveScene(index, -1)} className="disabled:opacity-20"><ChevronUp size={18}/></button><button type="button" title="Доош" disabled={index === storyScenes.length - 1} onClick={() => moveScene(index, 1)} className="disabled:opacity-20"><ChevronDown size={18}/></button><button type="button" title="Scene устгах" onClick={() => setStoryScenes(previous => previous.filter(item => item.id !== scene.id))}><X size={17}/></button></div></div>
                <input aria-label={`Scene ${index + 1} гарчиг`} value={scene.title} onChange={event => updateScene(scene.id, { title: event.target.value })} placeholder="Гарчиг" maxLength={160} className={field}/>
                <textarea aria-label={`Scene ${index + 1} тайлбар`} value={scene.description} onChange={event => updateScene(scene.id, { description: event.target.value })} placeholder="Энэ хэсэгт юу болох вэ?" maxLength={1000} rows={2} className={field + " resize-y"}/>
                <div className="flex flex-wrap items-center justify-between gap-2"><label className="text-xs">Секунд <input aria-label={`Scene ${index + 1} хугацаа`} type="number" min={1} max={20} value={scene.seconds} onChange={event => updateScene(scene.id, { seconds: Math.max(1, Math.min(20, 120 - effectiveDuration + scene.seconds, Number(event.target.value) || 1)) })} className="w-16 rounded-lg bg-[#14191d] p-2"/></label><label className="flex cursor-pointer items-center gap-2 text-xs text-[#b8f36b]"><ImagePlus size={16}/> Reference сонгох<input type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" onChange={event => { const file = event.target.files?.[0]; if (file) void uploadReference(file, scene.id); event.currentTarget.value = ""; }}/></label></div>
                {scene.referenceImage && <div className="flex items-center gap-3"><div className="h-16 w-24 rounded-lg bg-cover bg-center" style={{backgroundImage: `url(${scene.referenceImage})`}}/><button type="button" onClick={() => updateScene(scene.id, { referenceImage: undefined })} className="text-xs text-red-300">Арилгах</button></div>}
              </article>)}
              {referenceError && <p role="alert" className="text-xs text-red-300">{referenceError}</p>}
            </section>
            <section className="space-y-3 rounded-xl border border-white/10 p-4">
              <h2 className="flex items-center gap-2 text-sm font-semibold"><Mic2 size={18} className="text-[#b8f36b]"/> Өгүүлэгчийн хоолой</h2>
              <textarea value={narration} onChange={event => setNarration(event.target.value)} maxLength={4000} rows={3} placeholder="Уншуулах өгүүлэмжээ энд бичээрэй…" className={field + " resize-y"}/>
              <select aria-label="Өгүүлэгчийн хэл" value={narrationLanguage} onChange={event => setNarrationLanguage(event.target.value)} className={field}><option value="mn">Монгол</option><option value="en">English</option><option value="zh">中文</option></select>
              <p className="text-xs text-white/50">Дууны урт видеоноос их бол төгсгөл таслагдах тул хугацаагаа тохируулна уу.</p>
            </section>
            <button type="submit" disabled={busy || uploadsPending > 0 || prompt.trim().length < 8 || effectiveDuration < 3 || effectiveDuration > 120} className="flex w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-[#b8f36b] to-[#8cdb78] px-5 py-4 text-base font-bold text-[#11150c] shadow-[0_8px_32px_#b8f36b26] transition hover:brightness-110 disabled:opacity-40">{busy ? <LoaderCircle className="animate-spin" size={19}/> : <Sparkles size={19}/>} {uploadsPending ? "Зураг боловсруулж байна…" : busy ? "Видео үүсгэж байна…" : "Видео үүсгэх"}</button>
          </form>
          <section aria-label="Видео боловсруулах явц" className="flex flex-col rounded-3xl border border-white/10 bg-[#12181d]/95 p-5 shadow-[0_16px_60px_#0004] md:p-7 lg:sticky lg:top-5">
            <div className="flex items-center justify-between gap-4"><h2 className="flex items-center gap-3 text-lg font-semibold"><span className="grid h-9 w-9 place-items-center rounded-xl bg-[#b8f36b]/10 text-[#b8f36b]"><MonitorPlay size={20}/></span>Видео үр дүн</h2><span className="rounded-full border border-white/10 bg-white/5 px-3 py-1.5 text-xs text-white/65">H.264 · MP4</span></div>
            <div className="relative mt-5 grid aspect-video min-h-[200px] place-items-center overflow-hidden rounded-2xl border border-white/10 bg-[#090c10]">
              {state.videoUrl ? <video key={state.videoUrl} className="max-h-[420px] w-full" controls playsInline src={state.videoUrl}/> : <div className="p-6 text-center text-white/40"><span className="mx-auto mb-4 grid h-20 w-20 place-items-center rounded-[28px] border border-white/10 bg-white/5 text-[#b8f36b]">{busy ? <LoaderCircle size={35} className="animate-spin"/> : <Play size={34}/>}</span><p className="text-sm">{busy ? "Дүрс боловсруулж байна…" : "Бэлэн видео энд гарна"}</p></div>}
            </div>
            <div className="mt-5 rounded-2xl border border-white/10 bg-[#0b1014] p-4">
              <div className="flex items-center justify-between gap-3"><span className="flex items-center gap-2 text-sm font-medium" role="status">{state.status === "completed" ? <CheckCircle2 size={18} className="text-[#b8f36b]"/> : state.error ? <CircleAlert size={18} className="text-red-300"/> : busy ? <LoaderCircle size={18} className="animate-spin text-[#b8f36b]"/> : <Clock3 size={18} className="text-white/35"/>}{labels[state.status]}</span><strong className="font-mono text-3xl tracking-tight text-[#b8f36b]">{state.progress}<span className="text-lg">%</span></strong></div>
              <div role="progressbar" aria-label="Видео боловсруулах хувь" aria-valuemin={0} aria-valuemax={100} aria-valuenow={state.progress} className="mt-4 h-3 overflow-hidden rounded-full bg-white/10"><div className="h-full rounded-full bg-gradient-to-r from-[#6bbf85] via-[#a1e77b] to-[#d8ff9f] transition-all duration-700" style={{width: state.progress + "%"}}/></div>
              <div className="mt-5 grid grid-cols-4 gap-2">{renderSteps.map(({name,Icon},index)=><div key={name} className="flex flex-col items-center gap-2 text-center"><span className={"grid h-9 w-9 place-items-center rounded-xl border " + (state.status !== "idle" && index <= stage ? "border-[#b8f36b]/30 bg-[#b8f36b]/10 text-[#b8f36b]" : "border-white/10 bg-white/5 text-white/30")}><Icon size={17}/></span><span className="text-[10px] text-white/65">{name}</span></div>)}</div>
              <div className="mt-5 grid grid-cols-2 gap-2">
                {[{name:"Видео урт",value:formatRenderTime(state.duration_seconds ?? effectiveDuration),Icon:Film},{name:"Өнгөрсөн",value:formatRenderTime(elapsed),Icon:Timer},{name:"Дүрсний үлдэх хугацаа",value:formatRenderTime(remaining),Icon:Clock3},{name:"Боловсруулсан кадр",value:state.frames_total ? `${state.frames_done || 0}/${state.frames_total}` : "—",Icon:Gauge}].map(({name,value,Icon})=><div key={name} className="rounded-xl border border-white/10 bg-white/[.025] p-3"><div className="flex items-center gap-2 text-xs text-white/50"><Icon size={15}/>{name}</div><div className="mt-2 font-mono text-xl font-semibold text-white">{value}</div></div>)}
              </div>
              {state.engine && <div className="mt-3 flex items-center gap-2 text-xs text-white/50"><Cpu size={14}/>{state.engine}</div>}
              {busy && <p className="mt-3 text-xs text-white/50">Үлдэх хугацааг бодит кадрын хурднаас тооцоолно. Дуу, MP4 боловсруулалтын үед хугацаа өөрчлөгдөж болно.</p>}
            </div>
            <div className="mt-4 space-y-3">
              {state.error && <p role="alert" className="break-words rounded-xl border border-red-400/30 bg-red-500/10 p-3 text-sm text-red-200">{state.error}</p>}
              {state.status === "disconnected" && <button onClick={reconnect} className="flex items-center gap-2 text-sm text-[#b8f36b]"><RefreshCw size={15}/> Дахин холбогдох</button>}
              {state.videoUrl && <a download href={state.videoUrl} className="flex items-center justify-center gap-2 rounded-xl bg-[#b8f36b] px-4 py-3 font-semibold text-black"><Download size={18}/> MP4 татах</a>}
            </div>
          </section>
        </div>
        <details className="mt-6 rounded-xl border border-white/10 p-5">
          <summary className="cursor-pointer text-sm font-medium">Storyboard төлөвлөгөө</summary>
          <p className="mt-3 text-sm text-white/55">Видеоны санаагаар өгүүлэмжийн төлөвлөгөө гаргах боломжтой.</p>
          <label className="mt-3 block max-w-xs text-sm">Төлөвлөгөөний хэл<select value={language} onChange={event => setLanguage(event.target.value)} className={field}>{["Mongolian", "English", "Japanese", "Korean", "Chinese", "Spanish", "French", "German", "Russian", "Arabic", "Hindi", "Portuguese", "Turkish", "Thai", "Vietnamese"].map(value => <option key={value}>{value}</option>)}</select></label>

          {planError && <p role="alert" className="mt-3 text-sm text-red-300">{planError}</p>}
          {plan && <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{plan.beats.map((beat, index) => <article key={index} className="rounded-xl bg-white/5 p-4 text-sm"><b>{beat.beat} · {beat.durationSeconds} сек</b><p className="mt-2 text-white/60">{beat.purpose}</p><p className="mt-2 text-xs text-white/50">{beat.visualDirection}</p></article>)}</div>}
        </details>
      </section>
    </main>
  );
}
