"use client";

import { useState } from "react";
import { Box, Download, ImagePlus, LoaderCircle, Shapes, Sparkles } from "lucide-react";

type Asset = { id: string; previewUrl: string; modelUrl: string };
const shapes = [["box", "Шоо"], ["sphere", "Бөмбөлөг"], ["cylinder", "Цилиндр"], ["cone", "Конус"], ["torus", "Цагираг"], ["tree", "Мод"], ["tower", "Цамхаг"]] as const;

export function ScultaPanel({ onReference }: { onReference: (file: File) => Promise<void> }) {
  const [shape, setShape] = useState("tree");
  const [size, setSize] = useState(1);
  const [color, setColor] = useState("#80c78a");
  const [asset, setAsset] = useState<Asset>();
  const [busy, setBusy] = useState(false);
  const [applying, setApplying] = useState(false);
  const [error, setError] = useState("");

  async function generate() {
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/assets/sculta", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ shape, size, color }) });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "3D объект үүсгэж чадсангүй.");
      setAsset(result);
    } catch (error) {
      setError(error instanceof Error ? error.message : "Sculta алдаа");
    } finally {
      setBusy(false);
    }
  }

  async function applyReference() {
    if (!asset) return;
    setApplying(true);
    try {
      const response = await fetch(asset.previewUrl);
      if (!response.ok) throw new Error("3D дүрсийг уншиж чадсангүй.");
      await onReference(new File([await response.blob()], "sculta-reference.png", { type: "image/png" }));
    } catch (error) {
      setError(error instanceof Error ? error.message : "Reference үүсгэж чадсангүй.");
    } finally {
      setApplying(false);
    }
  }

  return <details className="rounded-xl border border-white/10 p-4">
    <summary className="flex cursor-pointer items-center gap-2 text-sm font-semibold"><Box size={18} className="text-[#b8f36b]"/> Sculta 3D объект</summary>
    <div className="mt-4 space-y-3">
      <p className="text-xs leading-5 text-white/55">CPU дээр 3D загвар үүсгэж, PNG дүрсийг видеонд ашиглах эсвэл GLB загвараа татна.</p>
      <div className="grid grid-cols-2 gap-3">
        <label className="text-xs text-white/65">Хэлбэр<select value={shape} onChange={event=>setShape(event.target.value)} className="mt-2 w-full rounded-lg border border-white/10 bg-[#0d1115] p-2.5 text-sm">{shapes.map(([id,label])=><option key={id} value={id}>{label}</option>)}</select></label>
        <label className="text-xs text-white/65">Хэмжээ<input type="number" min={0.25} max={10} step={0.25} value={size} onChange={event=>setSize(Math.max(.25,Math.min(10,Number(event.target.value)||1)))} className="mt-2 w-full rounded-lg border border-white/10 bg-[#0d1115] p-2.5 text-sm"/></label>
        <label className="flex items-center gap-3 text-xs text-white/65">Өнгө<input type="color" value={color} onChange={event=>setColor(event.target.value)} className="h-9 w-12 rounded-lg border border-white/10 bg-[#0d1115]"/></label>
      </div>
      <button type="button" disabled={busy} onClick={generate} className="flex w-full items-center justify-center gap-2 rounded-xl border border-[#b8f36b]/35 bg-[#b8f36b]/10 p-3 text-sm font-semibold text-[#b8f36b] disabled:opacity-40">{busy ? <LoaderCircle size={17} className="animate-spin"/> : <Sparkles size={17}/>} {busy ? "Үүсгэж байна…" : "3D объект үүсгэх"}</button>
      {error && <p role="alert" className="break-words text-xs text-red-300">{error}</p>}
      {asset && <div className="space-y-3 rounded-xl border border-white/10 bg-black/15 p-3">
        {/* Sculta generates this local PNG dynamically. */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={asset.previewUrl} alt="Sculta 3D объектын preview" className="mx-auto max-h-52 w-auto rounded-lg"/>
        <div className="grid gap-2 sm:grid-cols-2"><button type="button" disabled={applying} onClick={applyReference} className="flex items-center justify-center gap-2 rounded-lg bg-[#b8f36b] px-3 py-3 text-xs font-semibold text-black"><ImagePlus size={15}/>{applying ? "Оруулж байна…" : "Reference-д ашиглах"}</button><a href={asset.modelUrl} download className="flex items-center justify-center gap-2 rounded-lg border border-white/15 px-3 py-3 text-xs"><Download size={15}/> GLB татах</a></div>
      </div>}
      {!asset && !busy && <div className="grid place-items-center rounded-xl border border-dashed border-white/10 py-5 text-white/30"><Shapes size={25}/><span className="mt-2 text-xs">3D preview</span></div>}
    </div>
  </details>;
}
