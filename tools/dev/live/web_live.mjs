// Load the Web UI once in headless Chromium and screenshot it every time the
// daemon's registry version changes, without reloading the page.
// usage: node web_live.mjs CHROMIUM BASE_URL OUT_DIR STOP_FILE
import { spawn } from "node:child_process";
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
const [chromium, base, out, stop] = process.argv.slice(2);
mkdirSync(out, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const version = async () => { try { return (await (await fetch(base + "/api/v1/plugins")).json()).registryVersion; } catch { return null; } };
while ((await version()) === null) await sleep(500);
const port = 9333;
const proc = spawn(chromium, ["--headless", "--no-sandbox", `--remote-debugging-port=${port}`, "--window-size=1280,1400", "about:blank"], { stdio: "ignore" });
let target;
for (let i = 0; i < 50 && !target; i++) { await sleep(200); try { target = (await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()).find((t) => t.type === "page"); } catch {} }
const ws = new WebSocket(target.webSocketDebuggerUrl);
await new Promise((r) => ws.addEventListener("open", r, { once: true }));
let id = 0; const pending = new Map();
ws.addEventListener("message", (m) => { const d = JSON.parse(m.data); if (d.id && pending.has(d.id)) { pending.get(d.id)(d.result); pending.delete(d.id); } });
const send = (method, params = {}) => new Promise((r) => { const i = ++id; pending.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
await send("Page.enable");
await send("Emulation.setDeviceMetricsOverride", { width: 1280, height: 1400, deviceScaleFactor: 1, mobile: false });
await send("Page.navigate", { url: base + "/" });
const shot = async (name) => { const r = await send("Page.captureScreenshot", { format: "png" }); writeFileSync(`${out}/${name}`, Buffer.from(r.data, "base64")); };
const navs = async () => (await send("Runtime.evaluate", { expression: "performance.getEntriesByType('navigation').length + ':' + performance.timeOrigin" })).result.value;
await sleep(2500);
const origin = await navs();
await shot("web-live-00-start.png");
let last = await version(), changedAt = null, n = 0;
const start = Date.now();
while (!existsSync(stop) && Date.now() - start < 600000) {
  await sleep(150);
  const v = await version();
  if (v !== null && v !== last) { last = v; changedAt = Date.now(); }
  if (changedAt && Date.now() - changedAt > 1200) { n++; await shot(`web-live-${String(n).padStart(2, "0")}-registry-v${last}.png`); changedAt = null; }
}
const final = await navs();
writeFileSync(`${out}/web-live-page-origin.txt`, `page timeOrigin at start ${origin}\npage timeOrigin at end   ${final}\n${origin === final ? "same document: no reload happened" : "PAGE RELOADED"}\n`);
ws.close(); proc.kill();
