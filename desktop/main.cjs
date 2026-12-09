const { app, BrowserWindow, dialog } = require("electron");
const { spawn } = require("node:child_process");
const net = require("node:net");
const path = require("node:path");

const PORT = 3210;
let server;
let windowRef;

function waitForServer(port, timeoutMs = 30000) {
  const started = Date.now();
  return new Promise((resolve, reject) => {
    const probe = () => {
      const socket = net.connect(port, "127.0.0.1");
      socket.once("connect", () => { socket.destroy(); resolve(); });
      socket.once("error", () => {
        socket.destroy();
        if (Date.now() - started > timeoutMs) reject(new Error("RAINYVID local service did not start."));
        else setTimeout(probe, 350);
      });
    };
    probe();
  });
}

async function createWindow() {
  const appDir = path.join(process.resourcesPath, "app");
  const serverPath = app.isPackaged ? path.join(appDir, "server.js") : path.join(__dirname, "..", ".next", "standalone", "server.js");
  const cwd = path.dirname(serverPath);
  server = spawn(process.execPath, [serverPath], {
    cwd,
    env: { ...process.env, ELECTRON_RUN_AS_NODE: "1", HOSTNAME: "127.0.0.1", PORT: String(PORT), NODE_ENV: "production" },
    stdio: "ignore",
    windowsHide: true
  });
  try {
    await waitForServer(PORT);
    windowRef = new BrowserWindow({
      width: 1440, height: 920, minWidth: 980, minHeight: 680,
      backgroundColor: "#090b0e",
      autoHideMenuBar: true,
      webPreferences: { contextIsolation: true, nodeIntegration: false, sandbox: true }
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
app.on("before-quit", () => { if (server && !server.killed) server.kill(); });
