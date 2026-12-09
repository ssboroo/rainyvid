# RAINYVID Windows desktop

The Windows build bundles the Next.js standalone server and opens it in a hardened Electron window. AI inference stays remote; this desktop shell does not run video models locally.

## Build

```bash
npm install
npm run desktop:pack
```

The NSIS installer is written to `release/`. Build on Windows (or use the GitHub Actions Windows runner). Configure remote provider secrets on the hosted server, never in the desktop client.
