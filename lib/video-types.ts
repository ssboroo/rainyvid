export const VIDEO_TYPES = [
  { id: "story", title: "Story film", description: "Narrative, characters, scenes and cinematic pacing." },
  { id: "music", title: "Music video", description: "A visual treatment and shot sequence for a song." },
  { id: "lyrics", title: "Lyric video", description: "Timed lyrics, typography and motion direction." },
  { id: "short", title: "Short-form", description: "Vertical social videos, hooks and fast storytelling." },
  { id: "documentary", title: "Documentary", description: "Interview-led, factual and atmospheric sequences." },
  { id: "explainer", title: "Explainer", description: "Clear visual teaching with narration and chapters." },
  { id: "advert", title: "Advertisement", description: "Product, brand and campaign videos." },
  { id: "visualizer", title: "Audio visualizer", description: "Beat-reactive visual concepts and audio-led edits." }
] as const;

export type VideoType = typeof VIDEO_TYPES[number]["id"];
export type QualityMode = "free" | "balanced" | "cinematic";
export type ProjectInput = {
  title: string;
  type: VideoType;
  idea: string;
  language: string;
  durationSeconds: number;
  aspectRatio: "16:9" | "9:16" | "1:1";
  quality: QualityMode;
};
