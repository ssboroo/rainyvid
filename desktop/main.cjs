const { app, BrowserWindow, dialog } = require("electron");
const { spawn } = require("node:child_process");
const net = require("node:net");
const path = require("node:path");
const fs = require("node:fs");

const PORT = 3210;
let server;
let windowRef;
const workers = [];
const packaged = app.isPackaged;
const runtimeRoot = packaged ? path.join(process.resourcesPath, "runtime") : path.join(__dirname, "..", "offline-runtime");

function waitForServer(port, timeoutMs = 180000) {
  const started = Date.now();
  return new Promise((resolve, reject) => {
    const probe = () => {
      const socket = net.connect(port, "127.0.0.1");
      socket.once("connect", () => { socket.destroy(); resolve(); });
      socket.once("error", () => {
        socket.destroy();
        if (Date.now() - started > timeoutMs) reject(new Error(`RAINYVID local service on port ${port} did not start.`));
        else setTimeout(probe, 500);
      });
    };
    probe();
  });
}

function spawnWorker(executable, args, env, label) {
  if (!fs.existsSync(executable)) throw new Error(`Offline runtime component missing: ${label} (${executable})`);
  const child = spawn(executable, args, { env: { ...process.env, ...env }, cwd: runtimeRoot, windowsHide: true, stdio: "ignore" });
  child.once("error", (error) => dialog.showErrorBox("RAINYVID local engine", `${label}: ${error.message}`));
  workers.push(child);
  return child;
}

function startOfflineEngines() {
  if (!packaged) return;
  const renderer = path.join(runtimeRoot, "renderer", "RAINYVID-Renderer", "RAINYVID-Renderer.exe");
  const speech = path.join(runtimeRoot, "speech", "RAINYVID-Speech", "RAINYVID-Speech.exe");
  const blender = path.join(runtimeRoot, "blender", "blender.exe");
  const ffmpeg = path.join(runtimeRoot, "ffmpeg", "ffmpeg.exe");
  const espeak = path.join(runtimeRoot, "espeak-ng", "espeak-ng.exe");
  const espeakLib = path.join(runtimeRoot, "espeak-ng", "libespeak-ng.dll");
  const espeakData = path.join(runtimeRoot, "espeak-ng", "espeak-ng-data");
  const models = path.join(runtimeRoot, "models");
  for (const required of [renderer, speech, blender, ffmpeg, espeak, espeakLib, espeakData]) {
    if (!fs.existsSync(required)) throw new Error(`Бүрэн offline runtime дутуу байна: ${required}`);
  }
  const common = { PATH: path.join(runtimeRoot, "ffmpeg") + path.delimiter + path.join(runtimeRoot, "espeak-ng") + path.delimiter + process.env.PATH, PHONEMIZER_ESPEAK_LIBRARY: path.join(runtimeRoot, "espeak-ng", "libespeak-ng.dll"), PHONEMIZER_ESPEAK_PATH: path.join(runtimeRoot, "espeak-ng", "espeak-ng.exe"), ESPEAK_DATA_PATH: path.join(runtimeRoot, "espeak-ng", "espeak-ng-data"), CUDA_VISIBLE_DEVICES: "", OMP_NUM_THREADS: "4", OPENBLAS_NUM_THREADS: "4", TOKENIZERS_PARALLELISM: "false", HF_HUB_OFFLINE: "1", TRANSFORMERS_OFFLINE: "1", HF_HOME: path.join(models, "huggingface"), XDG_CACHE_HOME: path.join(models, "cache"), FFMPEG_BINARY: ffmpeg };
  spawnWorker(renderer, [], { ...common, VIDEO_OUTPUT_DIR: path.join(app.getPath("videos"), "RAINYVID"), VIDEO_RENDER_BACKEND: "blender", BLENDER_BIN: blender, RENDER_THREADS: String(Math.max(2, Math.min(8, require("node:os").cpus().length - 1))), BLENDER_SAMPLES: "16", HOST: "127.0.0.1", PORT: "8101" }, "CPU video renderer");
  spawnWorker(speech, [], { ...common, AUDIO_OUTPUT_DIR: path.join(app.getPath("userData"), "audio"), HOST: "127.0.0.1", PORT: "8102" }, "Local Mongolian VITS and multilingual Kokoro speech engine");
}

function stopProcess(child) {
  if (!child || child.killed) return;
  if (process.platform === "win32" && child.pid) {
    spawn("taskkill", ["/pid", String(child.pid), "/T", "/F"], { windowsHide: true, stdio: "ignore" });
  } else child.kill("SIGTERM");
}

async function createWindow() {
  try {
    if (packaged) startOfflineEngines();
    const appDir = path.join(process.resourcesPath, "app");
    const serverPath = packaged ? path.join(appDir, "server.js") : path.join(__dirname, "..", ".next", "standalone", "server.js");
    const cwd = path.dirname(serverPath);
    const env = {
      ...process.env, ELECTRON_RUN_AS_NODE: "1", HOSTNAME: "127.0.0.1", PORT: String(PORT), NODE_ENV: "production",
      VIDEO_PROVIDER: "rainyvid-code-renderer", VIDEO_PROVIDER_URL: "http://127.0.0.1:8101/v1/video/jobs",
      VIDEO_PROVIDER_STATUS_URL: "http://127.0.0.1:8101/v1/jobs", VIDEO_PROVIDER_MEDIA_BASE_URL: "http://127.0.0.1:8101",
      VIDEO_PROVIDER_COST_CLASS: "free", VIDEO_PROVIDER_ESTIMATED_COST_USD: "0",
      SPEECH_PROVIDER: "rainyvid-local-speech", SPEECH_PROVIDER_URL: "http://127.0.0.1:8102/v1/speech/synthesize",
      SPEECH_PROVIDER_COST_CLASS: "free", SPEECH_PROVIDER_ESTIMATED_COST_USD: "0",
      HF_HUB_OFFLINE: packaged ? "1" : process.env.HF_HUB_OFFLINE || "0"
    };
    server = spawn(process.execPath, [serverPath], { cwd, env, stdio: "ignore", windowsHide: true });
    await Promise.all([waitForServer(PORT), ...(packaged ? [waitForServer(8101), waitForServer(8102)] : [])]);
    windowRef = new BrowserWindow({
      width: 1600, height: 1000, minWidth: 1100, minHeight: 720, backgroundColor: "#090b0e",
      autoHideMenuBar: true, webPreferences: { contextIsolation: true, nodeIntegration: false, sandbox: true }
    });
    await windowRef.loadURL(`http://127.0.0.1:${PORT}`);
    windowRef.on("closed", () => { windowRef = null; });
  } catch (error) {
    dialog.showErrorBox("RAINYVID startup failed", error.message);
    app.quit();
  }
}

app.whenReady().then(createWindow);
app.on("window-all-closed", () => app.quit());
app.on("before-quit", () => { stopProcess(server); for (const worker of workers) stopProcess(worker); });
