"use client";

import { useMemo, useState } from "react";
import {
  AudioLines, Captions, ChevronDown, ChevronLeft, ChevronRight, Clapperboard,
  Download, Film, FolderOpen, Globe2, Layers3, Maximize, Mic2, Music2,
  Pause, Play, Plus, Save, Scissors, Settings2, Share2, SlidersHorizontal,
  Sparkles, Subtitles, Volume2, WandSparkles, ZoomIn, ZoomOut
} from "lucide-react";

type Track = { id: string; name: string; detail: string; kind: "video" | "text" | "voice" | "narration" | "music" | "sfx"; color: string; clips: { label: string; width: number }[] };

const initialTracks: Track[] = [
  { id: "video", name: "Дүрс & 3D Орчин", detail: "Video / 3D Environment", kind: "video", color: "video", clips: [{ label: "Тал нутаг · Морьд", width: 33 }, { label: "Гэр · Өргөн тал", width: 16 }, { label: "Бороотой тэнгэр", width: 34 }, { label: "Үүл · Алсын уулс", width: 17 }] },
  { id: "text", name: "2D Хөдөлгөөн & Текст", detail: "2D Animation / Text / Subtitles", kind: "text", color: "text", clips: [{ label: "Хөх тэнгэрийн доор...", width: 19 }, { label: "Хөх тэнгэрийн доор...", width: 19 }] },
  { id: "voice", name: "Монгол AI Хоолой (Бат)", detail: "Mongolian AI Voice", kind: "voice", color: "voice", clips: [{ label: "Narration · 02:45", width: 78 }] },
  { id: "narration", name: "Шүлэг & Өгүүлэмж", detail: "Poetry & Narrative", kind: "narration", color: "narration", clips: [{ label: "Шүлгийн мөрүүд", width: 54 }] },
  { id: "music", name: "Ардын Хөгжим", detail: "Morin Khuur & Ambient", kind: "music", color: "music", clips: [{ label: "Morin khuur · Ambient", width: 82 }] },
  { id: "sfx", name: "Дууны эффект", detail: "SFX · Rain / Horse trotting", kind: "sfx", color: "sfx", clips: [{ label: "Салхи · Бороо", width: 18 }, { label: "Морины төвөргөөн", width: 19 }] }
];

const icons = { video: Film, text: Captions, voice: Mic2, narration: Subtitles, music: Music2, sfx: AudioLines };

export default function EditorPage() {
  const [tracks, setTracks] = useState(initialTracks);
  const [activeTrack, setActiveTrack] = useState("voice");
  const [playing, setPlaying] = useState(false);
  const [playhead, setPlayhead] = useState(34);
  const [voice, setVoice] = useState("Бат (Эрэгтэй, Хүрэн)"); 
  const [script, setScript] = useState("Хөх тэнгэрийн доорх уудам тал нутагт, хүлэг морьдын төвөргөөн...");
  const [volume, setVolume] = useState(78);
  const [speed, setSpeed] = useState(100);
  const [rain, setRain] = useState(48);
  const [zoom, setZoom] = useState(62);
  const [ratio, setRatio] = useState("16:9");
  const [notice, setNotice] = useState("");
  const [tab, setTab] = useState("voice");
  const [showVoiceList, setShowVoiceList] = useState(false);
  const [showInspector, setShowInspector] = useState(true);
  const total = "02:45";
  const active = useMemo(() => tracks.find(t => t.id === activeTrack) ?? tracks[0], [tracks, activeTrack]);

  function addTrack(kind: Track["kind"]) {
    const names = { video: "Нэмэлт дүрс", text: "Шинэ текст", voice: "Монгол AI Хоолой", narration: "Өгүүлэмж", music: "Хөгжим", sfx: "Дууны эффект" };
    const id = kind + "-" + (tracks.length + 1);
    setTracks(current => [...current, { id, name: names[kind], detail: "New timeline layer", kind, color: kind, clips: [{ label: names[kind], width: 24 }] }]);
    setActiveTrack(id);
    setNotice("Шинэ track нэмэгдлээ");
  }

  return (
    <main className="editor-shell min-h-screen text-slate-100">
      <header className="editor-top">
        <a href="/" className="brand"><span className="brand-mark">☔</span><b>RAINYVID</b></a>
        <nav className="top-menu"><button>Файл</button><button>Засварлах</button><button>Харах</button><button>Хэрэгсэл</button><button>Цонх</button><button>Тусламж</button></nav>
        <div className="project-status"><b>Төсөл: Туульс ба өв соёл (02:45)</b><span>Хадгалагдсан</span></div>
        <div className="top-actions"><button className="export" onClick={() => setNotice("MP4 экспортын хүсэлт бэлэн. Render service-тэй холбох шаардлагатай.")}><Download size={15}/> MP4 Видео Гаргах</button><button onClick={() => setNotice("Төслийн хадгалалт UI-д бэлэн; project persistence холболт шаардлагатай.")}><Save size={15}/> Хадгалах</button><button onClick={() => setNotice("Хуваалцах холбоос үүсгэх backend холболт шаардлагатай.")}><Share2 size={15}/> Хуваалцах</button><span className="avatar">B</span></div>
      </header>

      <section className="editor-upper">
        <aside className="tool-rail">
          {[["Хөгжим", Music2, "music"], ["Шүлэг", AudioLines, "lyrics"], ["Өгүүлэмж", Captions, "story"], ["Монгол AI Хоолой", Mic2, "voice"], ["2D/3D Орчин", Layers3, "scene"], ["Үр нөлөө", WandSparkles, "effects"]].map(([label, Icon, id]: any) => <button key={id} className={tab === id ? "rail-item selected" : "rail-item"} onClick={() => setTab(id)}><Icon size={19}/><span>{label}</span></button>)}
        </aside>

        <aside className="voice-panel">
          <div className="panel-heading">Монгол AI Хоолой</div>
          <div className="panel-body">
            <label className="field-label">Монгол AI Хоолой</label>
            <button className="voice-select" onClick={() => setShowVoiceList(!showVoiceList)}>{voice}<ChevronDown size={15}/></button>
            {showVoiceList && <div className="voice-options">{["Бат (Эрэгтэй, Хүрэн)", "Цэцгээ (Эмэгтэй, Яруу найраг)", "Болд (Гүн, Баритон)"].map(v => <button key={v} onClick={() => {setVoice(v);setShowVoiceList(false);}}>{v}</button>)}</div>}
            <textarea className="script-input" value={script} onChange={e => setScript(e.target.value)} aria-label="Ярих текст"/>
            <div className="slider-row"><label>Дууны өндөр<input type="range" min="0" max="100" value={volume} onChange={e=>setVolume(Number(e.target.value))}/></label><label>Хурд<input type="range" min="50" max="150" value={speed} onChange={e=>setSpeed(Number(e.target.value))}/></label></div>
            <div className="field-label">Өнгө аяс</div><div className="tone-pills"><button>Хүрэн</button><button>Яруу</button><button>Сүрлэг</button></div>
            <div className="wave-mini">{Array.from({length:48},(_,i)=><i key={i} style={{height:(7+Math.abs(Math.sin(i*1.7))*19)+"px"}}/>) }<span>00:24</span></div>
            <button className="voice-generate" onClick={()=>setNotice("Монгол AI voice үүсгэх хүсэлт бэлэн. Speech API-г холбоно уу.")}><Sparkles size={15}/> Текстээс Хоолой үүсгэх</button>
          </div>
        </aside>

        <section className="preview-panel">
          <div className="preview-heading"><b>Урьдчилан Харах (2D/3D Найруулга)</b><span>{ratio} · 4K</span></div>
          <div className="preview-stage">
            <div className="scene-art">
              <div className="sun-glow"/><div className="cloud cloud-a"/><div className="cloud cloud-b"/><div className="mountains"/><div className="hills"/><div className="grass"/>
              <div className="ger"><div className="ger-roof"/><div className="ger-body"><div className="door"/></div><div className="smoke"/></div>
              <div className="horse horse-one">♞</div><div className="horse horse-two">♞</div><div className="horse horse-three">♞</div><div className="horse horse-four">♞</div>
              <div className="rain-lines"/>
            </div>
            <div className="preview-overlay"><span><Clapperboard size={14}/> Камерын өнцөг</span><div><button><Maximize size={14}/></button></div></div>
            <div className="player-controls"><div className="scrub"><i style={{width:playhead+"%"}}/><button style={{left:playhead+"%"}} onClick={()=>setPlayhead(v=>Math.min(100,v+5))}/></div><div className="player-row"><div><button onClick={()=>setPlaying(!playing)}>{playing?<Pause size={17}/>:<Play size={17}/>}</button><button onClick={()=>setPlayhead(0)}>↻</button></div><b>00:{String(Math.round(playhead/100*165)).padStart(2,"0")} / {total}:00</b><div><button><Volume2 size={16}/></button><button><Maximize size={16}/></button></div></div></div>
          </div>
        </section>

        {showInspector && <aside className="inspector-panel">
          <div className="panel-heading">Тохируулалт & Тохиргоо</div>
          <details open><summary><Settings2 size={15}/> 3D Камер & Байрлал</summary><div className="inspector-content"><label>Байршил</label><div className="xyz"><input defaultValue="0.00"/><input defaultValue="0.00"/><input defaultValue="0.00"/></div><label>Focal Length <b>100</b></label><input type="range" defaultValue="40"/><label>Борооны эрчим <b>{rain}</b></label><input type="range" value={rain} onChange={e=>setRain(Number(e.target.value))}/><label>Орчны төлөв</label><select defaultValue="storm"><option value="storm">Бороотой</option><option>Манантай</option><option>Цэлмэг</option><option>Цастай</option></select></div></details>
          <details open><summary><span>Ｔ</span> Текст & Шүлэг</summary><div className="inspector-content"><label>Агуулга</label><input defaultValue="Steadord"/><label>Typography</label><select><option>Кинематик</option><option>Minimal</option><option>Serif</option></select><label>Timing</label><input defaultValue="00:00"/></div></details>
          <details open><summary><SlidersHorizontal size={15}/> Хөдөлгөөн (Animation)</summary><div className="inspector-content"><label>Easing Curves</label><div className="easing">{["⌁","⌇","⌒","∿"].map(x=><button key={x}>{x}</button>)}</div><label>Speed Remp</label><select><option>Auto</option><option>Linear</option><option>Ease in</option></select></div></details>
        </aside>}
      </section>

      <section className="timeline-panel">
        <div className="timeline-toolbar"><b>Олон замын цагийн шугам</b><div><button><Scissors size={14}/> Хайч</button><button><Layers3 size={14}/> Хуваах</button><button><WandSparkles size={14}/> Түлхүүр цэг</button><button>◧ Шилжилт</button><button onClick={()=>setZoom(v=>Math.max(25,v-10))}><ZoomOut size={15}/></button><input aria-label="Timeline zoom" type="range" min="25" max="100" value={zoom} onChange={e=>setZoom(Number(e.target.value))}/><button onClick={()=>setZoom(v=>Math.min(100,v+10))}><ZoomIn size={15}/></button></div></div>
        <div className="timeline-body"><div className="track-labels"><div className="ruler-label">00:00</div>{tracks.map(track=>{const Icon=icons[track.kind];return <button key={track.id} onClick={()=>setActiveTrack(track.id)} className={activeTrack===track.id?"track-label active":"track-label"}><Icon size={17}/><span><b>{track.name}</b><small>{track.detail}</small></span></button>})}<button className="add-track" onClick={()=>addTrack("text")}><Plus size={14}/> Track нэмэх</button></div>
          <div className="tracks-canvas"><div className="ruler">{["00:00","00:10","00:20","00:30","00:40","00:50","01:00","01:10"].map(t=><span key={t}>{t}</span>)}</div><div className="playhead" style={{left:playhead+"%"}}/><div className="track-rows">{tracks.map(track=><div key={track.id} className={"track-row "+track.kind}>{track.clips.map((clip,i)=><button key={i} className={"clip "+track.kind} style={{width:(clip.width*zoom/62)+"%"}} onClick={()=>setActiveTrack(track.id)}><span>{clip.label}</span>{track.kind==="voice"||track.kind==="music"||track.kind==="sfx"?<div className="clip-wave">{Array.from({length:72},(_,j)=><i key={j} style={{height:(3+Math.abs(Math.sin(j*.7+i))*14)+"px"}}/>)}</div>:null}</button>)}</div>)}</div></div>
        </div>
      </section>
      <div className="editor-footer"><span>Төлөвлөсөн үргэлжлэх хугацаа: 02:45</span><span>Сонгосон зам: {active.name}</span><span>CPU render · GPU шаардлагагүй</span></div>
      {notice && <div className="toast" role="status">{notice}<button onClick={()=>setNotice("")}>×</button></div>}
    </main>
  );
}
