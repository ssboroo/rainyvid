# RAINYVID

**A cloud-first, multilingual AI video creation studio with a Windows desktop client.**

RAINYVID is designed for story films, music videos, lyric videos, narrated shorts, documentaries, explainers and ads. Heavy AI inference is remote: the user's Windows PC is a control surface and does not run video models locally.

## Reality of free AI generation

High-quality generative video requires remote GPU compute. No architecture can guarantee unlimited high-quality video and speech generation for $0. RAINYVID supports provider endpoints with free quotas and blocks estimated paid inference unless explicitly enabled by the operator. Provider availability, quality, latency and quota depend on the selected service.

## Implemented

- Multilingual project setup and storyboard planning.
- Server-side remote video and speech adapter routes.
- Cost guard: paid inference is blocked unless the server operator explicitly enables it.
- Windows Electron desktop shell bundling the Next.js standalone server.
- CI quality checks and Windows installer workflow.

## Provider adapter contract

Configure these server-only environment variables:

- `VIDEO_PROVIDER_URL`: accepts POST JSON with `prompt`, `duration_seconds`, `aspect_ratio`, `language`, and `project_type`.
- `SPEECH_PROVIDER_URL`: accepts POST JSON with `input`, `text`, `language`, `voice`, and `format`.
- Optional bearer tokens: `VIDEO_PROVIDER_API_KEY`, `SPEECH_PROVIDER_API_KEY`.
- Set the matching `*_PROVIDER_ESTIMATED_COST_USD` accurately. If cost is greater than zero, set `VIDEO_PROVIDER_ALLOW_PAID=true` only after explicit operator approval.

Routes:
- `POST /api/generate/video`
- `POST /api/generate/speech`

These routes are provider-neutral transport adapters, not a claim that a particular provider account or model is already connected. Provider-specific response parsing, job polling, media download and object-storage persistence remain integration work.

## Windows desktop build

On a Windows 10/11 x64 machine:

```powershell
npm install
npm run desktop:pack
```

The NSIS installer is generated in `release/RAINYVID Setup *.exe`. GitHub Actions can build it on a Windows runner by pushing a `v*` tag or manually starting the Windows Desktop workflow. The desktop shell runs the bundled Next.js server locally, while AI inference remains remote.

## Development

```bash
npm install
npm run dev
``

Open http://localhost:3000. Copy `.env.example` to `.env.local` for server-side provider configuration.

## Not yet complete

- Real provider-specific video model integrations and asynchronous job polling.
- Real TTS provider-specific audio decoding, playback and storage.
- User authentication, PostgreSQL persistence, Redis queue and object storage.
- Hosted production deployment, subscription/credit accounting and auto-update signing.

Do not advertise these unfinished capabilities as live until connected and tested.

## License

MIT. See LICENSE.
