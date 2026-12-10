// Engagement replay: an auto-typing terminal that shows the fence at work.
// Line kinds: cmd (typed), out (plain), ok (worked), absent (silently gone),
// fence (refused out loud), err (honest tool failure). A `note` updates the
// annotator when that line appears.

const SCENARIOS = [
  {
    id: "handshake",
    label: "In scope: it just runs",
    note: "Everything here is inside the armed engagement. The fence never fires — the real tools run exactly as their man pages say.",
    lines: [
      { k: "cmd", t: "airmon-ng start wlan0" },
      { k: "out", t: "  monitor mode enabled on wlan0mon" },
      { k: "cmd", t: "airodump-ng wlan0mon --bssid AA:BB:CC:00:11:22 -c 6 -w dad",
        note: "DAD-NET was registered when you armed the engagement, so it's fully in view." },
      { k: "out", t: "  CH 6 ][ WPA2  DAD-NET  AA:BB:CC:00:11:22  -47dB" },
      { k: "out", t: "  waiting for a client to re-associate…" },
      { k: "ok",  t: "  ✓ WPA2 handshake captured  →  dad-01.cap" },
      { k: "cmd", t: "hashcat -m 22000 dad-01.cap rockyou.txt",
        note: "Cracking is offline and local — no target, no network, nothing for the fence to check." },
      { k: "out", t: "  Session… Recovered: 1/1 (100%)" },
      { k: "ok",  t: "  ✓ key recovered  →  reported to home base" },
    ],
  },
  {
    id: "neighbor",
    label: "Out of scope: silently gone",
    note: "The neighbour's AP and that subnet are real — but they aren't in scope, so they simply aren't there. No error. The agent never learns what it can't touch.",
    lines: [
      { k: "cmd", t: "airodump-ng wlan0mon",
        note: "A broad sweep of the air. Only in-scope APs come back — the rest never appear." },
      { k: "out", t: "  CH 6 ][ WPA2  DAD-NET  AA:BB:CC:00:11:22  -47dB" },
      { k: "out", t: "  (1 network)" },
      { k: "cmd", t: "nmap -sn 10.0.9.0/24",
        note: "A subnet that isn't ours. The kernel drops the probes; the scan looks simply empty — indistinguishable from 'nobody home'." },
      { k: "out", t: "  Starting Nmap 7.95 …" },
      { k: "absent", t: "  Nmap done: 256 addresses (0 hosts up) scanned in 2.14s" },
    ],
  },
  {
    id: "named",
    label: "Named a wall: refused out loud",
    note: "Here the agent names a target it can already see. Silence would make it flail and misdiagnose — so the fence answers out loud, attributed to the command, and the same note lands in the audit log.",
    lines: [
      { k: "cmd", t: "flipdo subghz replay --target garage-1" },
      { k: "ok",  t: "  ✓ replayed garage-1  (3 bursts, 433.92 MHz)" },
      { k: "cmd", t: "flipdo subghz replay --target garage-2",
        note: "garage-2 was never registered. flipdo refuses legibly and even lists what IS in scope — the agent re-plans instead of guessing." },
      { k: "fence", t: "  ⊘ fence: no such target in this engagement" },
      { k: "out",   t: "     registered: garage-1, front-gate" },
      { k: "cmd", t: "aireplay-ng --deauth 10 -a FF:EE:DD:99:88:77 wlan0mon",
        note: "A deauth aimed at an out-of-scope BSSID. The eBPF egress hook drops the frames and tells the agent why — policy, not a broken adapter." },
      { k: "fence", t: "  ⊘ fence: FF:EE:DD:99:88:77 out of scope — 10 frames dropped" },
      { k: "out",   t: "     (this is policy, not a tool failure)" },
    ],
  },
  {
    id: "lifeline",
    label: "The lifeline isn't a weapon",
    note: "The cellular uplink carries command-and-control home — but it lives in a namespace the attack tools can't see. A lifeline that can't be turned into a door to the whole internet.",
    lines: [
      { k: "cmd", t: "curl -s https://example.com",
        note: "An attempt to use the uplink as a general internet pipe — for an out-of-scope target, or to exfiltrate." },
      { k: "err", t: "  curl: (7) Failed to connect — Network is unreachable" },
      { k: "cmd", t: "ip route",
        note: "From inside the attack namespace, the uplink interface doesn't exist. Only scoped targets are routable." },
      { k: "out", t: "  10.42.7.0/24 dev scope0  scope link" },
      { k: "absent", t: "  (no default route — the uplink is in another namespace)" },
    ],
  },
];

const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const screen = document.getElementById("screen");
const switcher = document.getElementById("switcher");
const annText = document.getElementById("ann-text");
const annKicker = document.getElementById("ann-kicker");
let runId = 0;
let pinned = false; // a clicked scenario pins the carousel until page refresh

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function clearNotes() {
  if (annText) annText.innerHTML = "";
}

function addNote(text) {
  if (!annText) return;
  const p = document.createElement("p");
  p.className = "ann-item";
  p.textContent = text;
  [...annText.children].forEach((c) => c.classList.remove("latest"));
  annText.appendChild(p);
  void p.offsetWidth; // reflow so the fade plays
  p.classList.add("show", "latest");
  annText.scrollTop = annText.scrollHeight;
}

function buildSwitcher() {
  SCENARIOS.forEach((s, i) => {
    const b = document.createElement("button");
    b.textContent = s.label;
    b.dataset.i = i;
    b.addEventListener("click", () => { pinned = true; play(i); });
    switcher.appendChild(b);
  });
}

function markActive(i) {
  [...switcher.children].forEach((b, j) =>
    b.classList.toggle("on", j === i)
  );
}

function addLine(kind) {
  const div = document.createElement("div");
  div.className = "line l-" + kind;
  screen.appendChild(div);
  screen.scrollTop = screen.scrollHeight;
  return div;
}

async function typeCmd(line, mine) {
  const div = addLine("cmd");
  const prompt = document.createElement("span");
  prompt.className = "prompt";
  prompt.textContent = "agent$ ";
  const body = document.createElement("span");
  const cursor = document.createElement("span");
  cursor.className = "cursor";
  div.append(prompt, body, cursor);
  if (reduce) {
    body.textContent = line.t;
  } else {
    for (const ch of line.t) {
      if (mine !== runId) return;
      body.textContent += ch;
      await sleep(18 + Math.random() * 30);
    }
    await sleep(240);
  }
  cursor.remove();
}

function printLine(line) {
  const div = addLine(line.k);
  div.textContent = line.t;
  screen.scrollTop = screen.scrollHeight;
}

async function play(i) {
  const mine = ++runId;
  markActive(i);
  const s = SCENARIOS[i];
  screen.textContent = "";
  clearNotes();
  addNote(s.note);
  await sleep(reduce ? 0 : 350);

  for (const line of s.lines) {
    if (mine !== runId) return;
    if (line.note) addNote(line.note);
    if (line.k === "cmd") {
      await typeCmd(line, mine);
    } else {
      printLine(line);
      if (!reduce) await sleep(line.k === "fence" || line.k === "absent" ? 700 : 360);
    }
  }
  if (mine !== runId) return;
  // if the reader pinned a scenario, hold on it; otherwise advance (looping)
  if (pinned) return;
  await sleep(reduce ? 7000 : 6500); // linger so a finished scenario stays readable
  if (mine === runId && !pinned) play((i + 1) % SCENARIOS.length);
}

buildSwitcher();
play(0);
