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
  const weights = [0.12, 0.14, 0.14, 0.24, 0.18, 0.18].slice(0, count);
  const sum = weights.reduce((a, b) => a + b, 0);
  const values = weights.map(w => Math.max(2, Math.floor(total * w / sum)));
  values[values.length - 1] += total - values.reduce((a, b) => a + b, 0);
  return values;
}

export function createStoryboard(input: ProjectInput): StoryboardPlan {
  const count = input.type === "lyrics" ? 4 : input.type === "music" || input.type === "visualizer" ? 5 : 6;
  const durations = allocateDurations(input.durationSeconds, count);
  const beats = STORY_ARC.slice(0, count).map((item, index) => ({
    beat: item.beat,
    purpose: item.purpose,
    visualDirection: item.visualDirection,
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
