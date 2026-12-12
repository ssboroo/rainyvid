import { z } from "zod";
import type { ProjectInput } from "./video-types";

export type StoryBeat = {
  beat: string;
  purpose: string;
  visualDirection: string;
  narrationDirection: string;
  durationSeconds: number;
};

export type StoryboardPlan = {
  projectTitle: string;
  format: ProjectInput["type"];
  language: string;
  totalDurationSeconds: number;
  aspectRatio: ProjectInput["aspectRatio"];
  logline: string;
  creativeDirection: string;
  beats: StoryBeat[];
  productionNotes: string[];
  inferenceStatus: "plan-only";
};

const STORY_ARC = [
  { beat: "Hook", purpose: "Open with a striking image, question, or contradiction.", visualDirection: "Begin in the middle of a visually specific moment; establish a memorable composition.", narrationDirection: "One concise line that creates curiosity." },
  { beat: "World", purpose: "Establish the setting, protagonist, and emotional baseline.", visualDirection: "Use a wide establishing shot followed by a tactile close-up.", narrationDirection: "Ground the audience in place, time, and point of view." },
  { beat: "Inciting moment", purpose: "Introduce the event that makes the current situation impossible to maintain.", visualDirection: "Change framing, movement, or light to signal disruption.", narrationDirection: "State what changed without explaining everything." },
  { beat: "Escalation", purpose: "Build pressure through meaningful choices and consequences.", visualDirection: "Alternate intimate details with scale; vary shot size and camera movement.", narrationDirection: "Use active verbs and reveal information in controlled increments." },
  { beat: "Turn", purpose: "Deliver a reversal, discovery, or emotional realization.", visualDirection: "Hold on a reaction, then reveal the new information visually.", narrationDirection: "Allow a pause before the key reveal." },
  { beat: "Resolution", purpose: "Resolve the central emotional question and leave a resonant final image.", visualDirection: "Return to an image from the opening, transformed by what happened.", narrationDirection: "End with a specific image or thought, not a generic moral." }
] as const;

function allocateDurations(total: number, count: number): number[] {
  const base = Math.floor(total / count);
  const remainder = total % count;
  return Array.from({ length: count }, (_, index) => base + (index < remainder ? 1 : 0));
}

export function createStoryboard(input: ProjectInput): StoryboardPlan {
  const preferredCount = input.type === "lyrics" ? 4 : input.type === "music" || input.type === "visualizer" ? 5 : 6;
  const count = Math.min(input.durationSeconds, 6, Math.max(preferredCount, Math.ceil(input.durationSeconds / 20)));
  const durations = allocateDurations(input.durationSeconds, count);
  const storyParts = input.idea.split(/\n+|(?<=[.!?。])\s+/).map(part => part.trim()).filter(Boolean);
  const mongolian = input.language.toLowerCase() === "mongolian" || input.language.toLowerCase() === "mn";
  const localized = [
    ["Эхлэл", "Үзэгчийн анхаарлыг татах эхлэл.", "Санааны хамгийн тод дүрсээр эхэл."],
    ["Орчин", "Гол дүр, орчин, нөхцөл байдлыг танилцуул.", "Өргөн кадраар орчныг харуул."],
    ["Үйл явдал", "Гол үйл явдлыг эхлүүл.", "Камер болон гэрлээр өөрчлөлтийг илэрхийл."],
    ["Өрнөл", "Үйл явдлыг цааш хөгжүүл.", "Ойрын болон өргөн кадрыг ээлжлүүл."],
    ["Эргэлт", "Чухал өөрчлөлтийг харуул.", "Шинэ мэдээллийг тод кадраар илэрхийл."],
    ["Төгсгөл", "Өгүүлэмжийг дуусга.", "Сүүлчийн кадраар гол санааг бататга."]
  ];
  const beats = STORY_ARC.slice(0, count).map((item, index) => ({
    beat: mongolian ? localized[index][0] : item.beat,
    purpose: mongolian ? localized[index][1] : item.purpose,
    visualDirection: ((storyParts[Math.min(storyParts.length - 1, Math.floor(index * storyParts.length / count))] || input.idea).slice(0, 750) + " — " + (mongolian ? localized[index][2] : item.visualDirection)),
    narrationDirection: item.narrationDirection,
    durationSeconds: durations[index]
  }));

  const creativeDirection = input.type === "music" || input.type === "visualizer"
    ? "Music-led visual storytelling: let rhythm, instrumentation, energy changes, and recurring visual motifs carry the emotional arc. Avoid literal illustration of every lyric."
    : input.type === "lyrics"
      ? "Lyric-first editorial design: preserve exact lyric wording, synchronize each phrase to its vocal onset, and keep typography readable with deliberate negative space."
      : "Character-led cinematic storytelling: establish a clear desire, obstacle, irreversible choice, and emotionally earned final image.";

  return {
    projectTitle: input.title,
    format: input.type,
    language: input.language,
    totalDurationSeconds: input.durationSeconds,
    aspectRatio: input.aspectRatio,
    logline: input.idea,
    creativeDirection,
    beats,
    productionNotes: [
      "Keep character appearance, wardrobe, props, and location continuity consistent across shots.",
      "Use a deliberate shot-size progression: wide, medium, close-up, and detail shots.",
      "Generate speech and subtitles in the selected language; review names, pronunciation, and cultural context.",
      "For music and lyric projects, use audio the user owns or is licensed to use.",
      "This is a structured pre-production plan, not a rendered video. Video inference requires an enabled remote provider."
    ],
    inferenceStatus: "plan-only"
  };
}

export const storyboardRequestSchema = z.object({
  title: z.string().trim().min(1).max(120),
  type: z.enum(["story", "music", "lyrics", "short", "documentary", "explainer", "advert", "visualizer"]),
  idea: z.string().trim().min(8).max(5000),
  language: z.string().trim().min(2).max(48),
  durationSeconds: z.number().int().min(3).max(600),
  aspectRatio: z.enum(["16:9", "9:16", "1:1"]),
  quality: z.enum(["free", "balanced", "cinematic"])
});
