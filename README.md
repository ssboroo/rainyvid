# RAINYVID

**A cloud-first, multilingual AI video creation studio.**

RAINYVID is designed to let users create story-driven videos, music videos, lyric videos, narrated shorts, and social content without using their own computer's GPU or RAM.

## Important architecture constraint

High-quality generative video inference requires compute. A browser-only application cannot create arbitrary photorealistic AI video at zero cost with no remote compute. RAINYVID therefore separates:
- **Free local orchestration:** scripts, storyboards, shot planning, captions, timelines, and FFmpeg-ready render plans.
- **Optional remote inference adapters:** providers with free quotas or user-supplied endpoints. Availability, speed, and quality depend on each provider's current limits.
- **No client-side GPU requirement:** all heavy inference is remote; the browser is only the control surface.

The application must never silently start paid inference. Providers are opt-in and budget-guarded.

## Initial product scope

- Multilingual project workspace (Mongolian and English first; language-neutral architecture).
- Story video: premise → outline → scenes → shots → narration → subtitle plan.
- Music video: track metadata → mood → visual treatment → shot sequence.
- Lyric video: timed lyric segments → typography and visual direction.
- Short-form, cinematic, documentary, explainer, advertisement, and social formats.
- Provider router with explicit free/paid capability labels.
- Exportable JSON project and render manifest.

## Stack

- Next.js App Router + TypeScript
- Tailwind CSS
- Provider-neutral server-side generation interfaces
- PostgreSQL/Redis and object storage are planned integration points; no credentials are committed.

## Development

```bash
npm install
npm run dev
```

Open http://localhost:3000.

## Environment

Copy `.env.example` to `.env.local`. The starter works without secrets. Remote AI providers remain unavailable until explicitly configured.

## Roadmap

1. Foundation UI and project workflow.
2. Story/shot planning and multilingual prompt pipeline.
3. Remote provider adapters and quota-aware routing.
4. Audio, speech, lyrics, subtitles, and timeline rendering.
5. Persistence, auth, billing/credits, marketplace, and deployment.

## License

MIT. See LICENSE.
