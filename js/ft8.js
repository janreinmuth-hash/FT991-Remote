import { formatFrequency } from "./cat.js";
import { t, text } from "./i18n.js?v=jtty";
import { countriesIn, flagSvg } from "./dxcc.js";

const RATE = 12000;
const SLOT_MS = 15000;
const RING = RATE * 20;
const TX_MS = 79 * 160;
const WATER_BLUE = "#02102e";
const DIALS = [
  ["160 m", 1_840_000],
  ["80 m", 3_573_000],
  ["40 m", 7_074_000],
  ["30 m", 10_136_000],
  ["20 m", 14_074_000],
  ["17 m", 18_100_000],
  ["15 m", 21_074_000],
  ["12 m", 24_915_000],
  ["10 m", 28_074_000],
  ["6 m", 50_313_000],
  ["2 m", 144_174_000],
];

const $ = (id) => document.getElementById(id);

function store(key, value) {
  localStorage.setItem(key, value);
}

function utcStamp(ms) {
  return new Date(ms).toLocaleTimeString("de-DE", { hour12: false, timeZone: "UTC" });
}

function reportOf(snr) {
  const n = Math.max(-30, Math.min(30, Math.round(Number(snr) || 0)));
  const body = String(Math.abs(n)).padStart(2, "0");
  return n < 0 ? `-${body}` : `+${body}`;
}

function gridOf(message) {
  const parts = String(message || "").toUpperCase().split(/\s+/);
  for (let i = parts.length - 1; i >= 0; i -= 1) {
    if (/^[A-R]{2}\d{2}$/.test(parts[i])) return parts[i];
  }
  return "";
}

function gridPos(grid) {
  if (!/^[A-R]{2}\d{2}$/.test(grid)) return null;
  return {
    lon: (grid.charCodeAt(0) - 65) * 20 - 180 + (grid.charCodeAt(2) - 48) * 2 + 1,
    lat: (grid.charCodeAt(1) - 65) * 10 - 90 + (grid.charCodeAt(3) - 48) + 0.5,
  };
}

function distanceKm(from, to) {
  const a = gridPos(from);
  const b = gridPos(to);
  if (!a || !b) return null;
  const rad = Math.PI / 180;
  const dLat = (b.lat - a.lat) * rad;
  const dLon = (b.lon - a.lon) * rad;
  const h = Math.sin(dLat / 2) ** 2
    + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLon / 2) ** 2;
  return Math.round(6371 * 2 * Math.asin(Math.min(1, Math.sqrt(h))));
}

function formatDt(dt) {
  if (!Number.isFinite(dt)) return "—";
  const n = Math.round(dt * 10) / 10;
  return `${n > 0 ? "+" : ""}${n.toFixed(1)}`;
}

function callOf(parts) {
  return parts.find((part, index) => {
    if (index === 0) return false;
    if (/^[A-R]{2}\d{2}$/i.test(part)) return false;
    if (/^R?[+-]?\d{2}$/.test(part)) return false;
    return /\d/.test(part);
  });
}

function answer(them, rest, me, snr, lastSent) {
  const report = reportOf(snr);
  if (rest === "RR73") return `${them} ${me} 73`;
  if (rest === "RRR" || /^R[+-]\d{2}$/.test(rest)) return `${them} ${me} RR73`;
  if (/^[+-]\d{2}$/.test(rest)) return `${them} ${me} R${rest}`;
  if (rest === "73") return /(?:^|\s)73$/.test(lastSent) ? "" : `${them} ${me} 73`;
  if (!rest || /^[A-R]{2}\d{2}$/i.test(rest)) return `${them} ${me} ${report}`;
  return `${them} ${me} ${report}`;
}

export function nextFt8Reply(message, me, grid, snr, lastSent = "") {
  const parts = String(message || "").trim().toUpperCase().split(/\s+/);
  const mine = String(me || "").trim().toUpperCase();
  const locator = String(grid || "").trim().toUpperCase();
  if (!mine || parts.length < 2) return "";
  if (parts[0] === "CQ") {
    const call = callOf(parts);
    if (!call || call === mine) return "";
    return locator ? `${call} ${mine} ${locator}` : `${call} ${mine}`;
  }
  const them = parts[1] === mine ? parts[0] : parts[0] === mine ? parts[1] : "";
  if (!them || !/\d/.test(them)) return "";
  return answer(them, parts.slice(2).join(" "), mine, snr, String(lastSent || "").toUpperCase());
}

function partnerOf(message, me) {
  const parts = String(message || "").trim().toUpperCase().split(/\s+/);
  if (parts[0] === "CQ") return callOf(parts) || "";
  if (parts[1] === me) return parts[0] || "";
  if (parts[0] === me) return parts[1] || "";
  return "";
}

export function mountFt8(hooks) {
  const inSelect = $("ft8-in");
  const outSelect = $("ft8-out");
  const rxButton = $("ft8-rx");
  const rxStatus = $("ft8-rx-status");
  const txStatus = $("ft8-tx-status");
  const logEl = $("ft8-log");
  const landBar = $("ft8-lands");
  const heardLands = new Set();

  function rememberLand(country) {
    if (heardLands.has(country.name)) return;
    heardLands.add(country.name);
    const chip = document.createElement("span");
    chip.className = "land";
    const name = document.createElement("span");
    text(name, country.name);
    chip.append(flagSvg(country.spec), name);
    landBar.append(chip);
    landBar.hidden = false;
  }
  const callInput = $("ft8-call");
  const gridInput = $("ft8-grid");
  const msgInput = $("ft8-msg");
  const afInput = $("ft8-af");
  const gainInput = $("ft8-gain");
  const gainValue = $("ft8-gain-value");
  const depthSelect = $("ft8-depth");
  const holdInput = $("ft8-hold");
  const autoInput = $("ft8-auto");
  const armButton = $("ft8-arm");
  const stopButton = $("ft8-stop");
  const level = $("ft8-level");
  const levelTrack = level.parentElement;
  const canvas = $("ft8-water");
  const paint = canvas.getContext("2d", { willReadFrequently: true });
  const PIX = 2;
  let markedSlot = null;
  const slotbar = $("ft8-slotbar");
  const slotTrack = slotbar.parentElement;

  const ring = new Float32Array(RING);
  let total = 0;
  let utc0 = 0;
  let rxOn = false;
  let decoding = false;
  let lastSlot = Math.floor(Date.now() / SLOT_MS);
  let stream = null;
  let captureCtx = null;
  let playCtx = null;
  let playSink = "";
  let sinkMode = "";
  let sinkEl = null;
  let streamDest = null;
  let toldDefaultSink = false;
  let keeper = null;
  let source = null;
  let gainNode = null;
  let txOn = false;
  let armed = false;
  let txGen = 0;
  let confirmed = false;
  let lib = null;
  let pool = null;
  let book = null;
  let history = null;
  const chatEl = $("ft8-chat");
  const chatWith = $("ft8-chat-with");
  let chatLive = false;
  let chatPartner = "";
  let chatFreq = null;
  let chatSnr = null;
  let chatPhase = null;
  let chatQueued = "";
  let lastTx = "";

  callInput.value = localStorage.getItem("ft8-call") || "";
  gridInput.value = localStorage.getItem("ft8-grid") || "";
  afInput.value = localStorage.getItem("ft8-af") || "1500";
  gainInput.value = localStorage.getItem("ft8-gain") || "40";
  depthSelect.value = localStorage.getItem("ft8-depth") || "2";
  gainValue.textContent = `${gainInput.value} %`;
  paint.fillStyle = WATER_BLUE;
  paint.fillRect(0, 0, canvas.width, canvas.height);

  for (const [label, hz] of DIALS) {
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = label;
    button.title = formatFrequency(hz);
    button.addEventListener("click", () => hooks.setFrequency(hz));
    $("ft8-dials").appendChild(button);
  }

  function myCall() {
    return callInput.value.trim().toUpperCase();
  }

  function myGrid() {
    return gridInput.value.trim().toUpperCase();
  }

  function showRx(key, vars) {
    text(rxStatus, key, vars);
  }

  function showTx(key, banner = false, vars) {
    text(txStatus, key, vars);
    if (banner) hooks.flash?.(key, vars);
  }

  function pushSamples(chunk) {
    const now = Date.now();
    if (total === 0) utc0 = now - (chunk.length * 1000) / RATE;
    else {
      const expected = utc0 + ((total + chunk.length) * 1000) / RATE;
      const drift = now - expected;
      if (drift > 80) {
        const gap = Math.min(RATE, Math.round((drift / 1000) * RATE));
        for (let i = 0; i < gap; i += 1) ring[(total + i) % RING] = 0;
        total += gap;
      }
    }
    for (let i = 0; i < chunk.length; i += 1) ring[(total + i) % RING] = chunk[i];
    total += chunk.length;
    let energy = 0;
    for (let i = 0; i < chunk.length; i += 1) energy += chunk[i] * chunk[i];
    const rms = Math.sqrt(energy / chunk.length);
    const pct = Math.max(0, Math.min(100, rms * 400));
    level.style.width = `${pct}%`;
    levelTrack.classList.toggle("hot", pct >= 55 && pct < 85);
    levelTrack.classList.toggle("clip", pct >= 85);
    drawWater();
  }

  function extractSlot(slotStart) {
    const start = Math.round(((slotStart - utc0) * RATE) / 1000);
    const out = new Float32Array(RATE * 15);
    let filled = 0;
    const oldest = total - RING;
    for (let i = 0; i < out.length; i += 1) {
      const idx = start + i;
      if (idx >= 0 && idx >= oldest && idx < total) {
        out[i] = ring[idx % RING];
        filled += 1;
      }
    }
    return { out, filled };
  }

  function clearWater() {
    markedSlot = null;
    paint.fillStyle = WATER_BLUE;
    paint.fillRect(0, 0, canvas.width, canvas.height);
  }

  function waterNow() {
    return utc0 + (total * 1000) / RATE;
  }

  function drawWater() {
    const image = paint.getImageData(0, 0, canvas.width, canvas.height - PIX);
    paint.putImageData(image, 0, PIX);
    paint.fillStyle = WATER_BLUE;
    paint.fillRect(0, 0, canvas.width, PIX);
    const slot = Math.floor(waterNow() / SLOT_MS);
    if (markedSlot !== slot) {
      if (markedSlot != null) {
        paint.fillStyle = "rgba(220, 250, 255, 0.9)";
        paint.fillRect(0, PIX, canvas.width, 1);
        paint.font = "12px Segoe UI, sans-serif";
        paint.fillStyle = "#5af6f6";
        paint.textAlign = "left";
        paint.textBaseline = "top";
        paint.fillText(`UTC ${utcStamp(markedSlot * SLOT_MS)}`, 6, PIX + 2);
      }
      markedSlot = slot;
    }
  }

  function paintTrace(slotStart, freq) {
    if (!utc0 || total < 1) return;
    const now = waterNow();
    const yTop = ((now - (slotStart + TX_MS)) * PIX) / 200;
    const yBot = ((now - slotStart) * PIX) / 200;
    const top = Math.max(0, yTop);
    const bot = Math.min(canvas.height, yBot);
    if (bot - top < 2) return;
    const x = (Math.max(0, Math.min(3000, freq)) / 3000) * canvas.width;
    paint.fillStyle = "#7aefff";
    paint.fillRect(x - 3, top, 7, bot - top);
    paint.fillStyle = "#f7feff";
    paint.fillRect(x - 1, top, 3, bot - top);
  }

  function paintSpot(slotStart, freq, message) {
    paintTrace(slotStart, freq);
    if (!utc0 || total < 1) return;
    const y = (waterNow() - (slotStart + 7500)) / (200 / PIX);
    const x = (Math.max(0, Math.min(3000, freq)) / 3000) * canvas.width;
    if (y < -40 || y > canvas.height + 40) return;
    const cq = message.toUpperCase().startsWith("CQ");
    paint.save();
    paint.translate(Math.max(18, Math.min(canvas.width - 8, x)), y);
    paint.rotate(-Math.PI / 2);
    paint.font = "600 15px Segoe UI, sans-serif";
    paint.textAlign = "center";
    paint.textBaseline = "middle";
    paint.lineWidth = 3;
    paint.strokeStyle = "rgba(0, 10, 50, 0.92)";
    paint.strokeText(message, 0, 0);
    paint.fillStyle = cq ? "#f4f04a" : "#46f0f0";
    paint.fillText(message, 0, 0);
    paint.restore();
  }

  async function loadLib() {
    if (lib) return lib;
    showRx("Dekoder wird geladen …");
    lib = await import("./vendor/ft8ts/ft8ts.mjs");
    const threads = Math.min(4, navigator.hardwareConcurrency || 2);
    pool = new lib.FT8DecoderPool({ threads });
    book = new lib.HashCallBook();
    history = new lib.FT8History();
    return lib;
  }

  async function loadDevices() {
    const probe = await navigator.mediaDevices.getUserMedia({
      audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false },
      video: false,
    });
    probe.getTracks().forEach((track) => track.stop());
    const devices = await navigator.mediaDevices.enumerateDevices();
    fill(inSelect, devices.filter((device) => device.kind === "audioinput"), "ft8-in", "Eingang");
    fill(outSelect, devices.filter((device) => device.kind === "audiooutput"), "ft8-out", "Ausgang");
  }

  function fill(select, devices, key, fallback) {
    const saved = localStorage.getItem(key) || "";
    select.replaceChildren();
    devices.forEach((device, index) => {
      const option = document.createElement("option");
      option.value = device.deviceId;
      if (device.label) option.textContent = device.label;
      else text(option, `${fallback} {n}`, { n: index + 1 });
      select.appendChild(option);
    });
    if (!devices.length) return;
    const preferred = devices.find((device) => device.deviceId === saved)
      || devices.find((device) => /codec|yaesu|usb audio/i.test(device.label))
      || devices[0];
    select.value = preferred.deviceId;
  }

  async function startRx() {
    if (rxOn) {
      stopRx();
      return;
    }
    const preset = await loadFt8Preset(false);
    if (!inSelect.value) {
      showRx("Zuerst die Audiogeräte laden und den USB-Eingang des FT-991 wählen.");
      return;
    }
    try {
      await loadLib();
      stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          deviceId: { exact: inSelect.value },
          echoCancellation: false,
          noiseSuppression: false,
          autoGainControl: false,
          channelCount: 1,
        },
        video: false,
      });
      captureCtx = new AudioContext();
      await captureCtx.audioWorklet.addModule(new URL("./ft8-worklet.js", import.meta.url));
      const node = new AudioWorkletNode(captureCtx, "ft8-capture");
      node.port.onmessage = (event) => pushSamples(event.data);
      const sourceNode = captureCtx.createMediaStreamSource(stream);
      sourceNode.connect(node);
      rxOn = true;
      lastSlot = Math.floor(Date.now() / SLOT_MS);
      total = 0;
      clearWater();
      text(rxButton, "Empfang stoppen");
      showRx(Array.isArray(preset)
        ? "Empfang läuft. Preset ist geladen: DATA-USB, 062 OTHERS, 070 REAR, 072 USB. 064 und 065 bleiben."
        : "Empfang läuft. Der erste vollständige Durchgang wird dekodiert. Das Preset wartet auf die CAT-Verbindung.");
    } catch (err) {
      stopRx();
      showRx(err?.message || "Audioeingang ließ sich nicht öffnen.");
    }
  }

  function stopRx() {
    rxOn = false;
    stream?.getTracks().forEach((track) => track.stop());
    stream = null;
    captureCtx?.close().catch(() => {});
    captureCtx = null;
    text(rxButton, "Empfang starten");
    level.style.width = "0";
    const kept = rxStatus.dataset.i18n || "";
    if (!kept.startsWith("Audio") && !kept.startsWith("Dekoder")) {
      showRx("Empfang aus.");
    }
  }

  async function onSlot(slotStart) {
    if (!rxOn || decoding) {
      if (decoding) showRx("Vorheriger Durchgang wird noch dekodiert.");
      return;
    }
    const { out, filled } = extractSlot(slotStart);
    if (filled < RATE * 12) {
      showRx("Durchgang war noch nicht vollständig.");
      return;
    }
    decoding = true;
    slotTrack.classList.add("dec");
    const started = performance.now();
    showRx("Dekodiere {utc} UTC …", { utc: utcStamp(slotStart) });
    try {
      const depth = Number(depthSelect.value) || 2;
      const decoded = await pool.decode(out, {
        sampleRate: RATE,
        freqLow: 200,
        freqHigh: 3000,
        depth,
        hashCallBook: book,
        history,
        slotStart,
      });
      const elapsed = performance.now() - started;
      appendDecodes(slotStart, decoded, elapsed);
      showRx("{n} Meldungen um {utc} UTC, {sec} s.", { n: decoded.length, utc: utcStamp(slotStart), sec: (elapsed / 1000).toFixed(1) });
    } catch (err) {
      showRx(err?.message || "Dekodieren fehlgeschlagen.");
    } finally {
      decoding = false;
      slotTrack.classList.remove("dec");
    }
  }

  function nextSlotStart(from = Date.now()) {
    let slot = Math.ceil(from / SLOT_MS) * SLOT_MS;
    if (slot - from < 1600) slot += SLOT_MS;
    return slot;
  }

  function renderChatHead() {
    if (!chatPartner) {
      text(chatWith, messageText().startsWith("CQ")
        ? "CQ. Wer antwortet, erscheint hier. Gesendet wird in jedem zweiten Durchgang."
        : "Auto-QSO: eine CQ-Zeile anklicken, oder selbst CQ rufen. Das Gespräch läuft bis 73 von allein.");
      return;
    }
    const report = chatSnr == null ? "" : ` · ${reportOf(chatSnr)}`;
    text(chatWith, chatPhase === 0
      ? "{partner}{report} · Senden in den geraden Durchgängen."
      : "{partner}{report} · Senden in den ungeraden Durchgängen.",
    { partner: chatPartner, report });
  }

  function pushChat(dir, text, slot, snr) {
    const key = `${dir}|${slot}|${text}`;
    if ([...chatEl.children].some((node) => node.dataset.key === key)) return;
    const item = document.createElement("p");
    item.className = `bubble ${dir}`;
    item.dataset.key = key;
    const meta = document.createElement("small");
    const who = dir === "out" ? (myCall() || t("Ich")) : (chatPartner || t("das Band"));
    meta.textContent = `${who} · ${utcStamp(slot)}${snr == null ? "" : ` · ${reportOf(snr)}`}`;
    const line = document.createElement("span");
    line.textContent = text;
    item.append(meta, line);
    chatEl.appendChild(item);
    while (chatEl.children.length > 40) chatEl.firstChild.remove();
    chatEl.scrollTop = chatEl.scrollHeight;
  }

  async function selectStation(message, hz, snr, slotStart, button) {
    const mine = myCall();
    const upper = String(message || "").trim().toUpperCase();
    const cq = upper.startsWith("CQ ") || upper === "CQ";
    if (!mine) {
      showTx("Eigenes Rufzeichen eintragen, dann setzt ein Klick die Antwort.", true);
      return;
    }
    if (armed || chatLive) {
      showTx("Zuerst das laufende Senden beenden.", true);
      return;
    }
    const partner = partnerOf(upper, mine);
    if (!partner || partner === mine) {
      showTx("In dieser Zeile steht kein Rufzeichen für ein Gespräch.", true);
      return;
    }
    if (cq && !myGrid()) {
      showTx("Für eine CQ-Antwort den eigenen Locator eintragen.", true);
      return;
    }
    chatPartner = partner;
    chatFreq = hz;
    chatSnr = snr;
    chatPhase = (Math.floor(slotStart / SLOT_MS) + 1) % 2;
    chatQueued = "";
    lastTx = "";
    chatEl.replaceChildren();
    const reply = nextFt8Reply(upper, mine, myGrid(), snr, "");
    if (reply) msgInput.value = reply;
    if (!holdInput.checked) afInput.value = String(Math.max(300, Math.min(2700, Math.round(hz))));
    logEl.querySelectorAll(".spot.picked").forEach((node) => node.classList.remove("picked"));
    button?.classList.add("picked");
    pushChat("in", upper, slotStart, snr);
    renderChatHead();
    if (!autoInput.checked || !reply) {
      if (reply) showTx("Nächste Meldung: {reply}", false, { reply });
      return;
    }
    showTx("QSO mit {partner}: {reply}", false, { partner, reply });
    chatLive = true;
    renderChatHead();
    const started = await arm();
    if (!started) {
      chatLive = false;
      renderChatHead();
    }
  }

  function autoOn() {
    return autoInput.checked;
  }

  async function ensureRx() {
    if (rxOn) return true;
    await startRx();
    return rxOn;
  }

  function considerChat(row, slotStart) {
    const mine = myCall();
    const msg = row.msg.toUpperCase();
    if (!mine || msg === lastTx) return;
    const named = partnerOf(msg, mine);
    const answeredUs = autoOn() && armed && !msg.startsWith("CQ") && named && named !== mine && msg.split(/\s+/).includes(mine);
    if (!chatPartner && answeredUs) {
      chatPartner = named;
      chatFreq = Math.round(row.freq);
      chatEl.replaceChildren();
      chatLive = true;
      $("ft8-chat-start").hidden = true;
    }
    if (!chatPartner) return;
    if (msg === lastTx) return;
    const near = chatFreq != null && Math.abs(row.freq - chatFreq) <= 25;
    if (named !== chatPartner && !(near && named !== mine && !msg.startsWith("CQ"))) return;
    if (named && named !== chatPartner) return;
    chatFreq = Math.round(row.freq);
    chatSnr = row.snr;
    chatPhase = (Math.floor(slotStart / SLOT_MS) + 1) % 2;
    pushChat("in", msg, slotStart, row.snr);
    const reply = nextFt8Reply(msg, mine, myGrid(), row.snr, lastTx);
    if (reply) {
      msgInput.value = reply;
      showTx("Nächste Meldung: {reply}", false, { reply });
    } else if (/(?:^|\s)73$/.test(msg)) {
      showTx("73 empfangen. Gespräch beendet.");
      if (chatLive) finishTx();
    }
    renderChatHead();
  }

  function spotCell(className, text) {
    const span = document.createElement("span");
    span.className = className;
    span.textContent = text;
    return span;
  }

  function appendDecodes(slotStart, decoded, elapsed) {
    if (!decoded.length) return;
    const dial = hooks.frequency();
    const mine = myCall();
    const home = myGrid();
    const rows = [...decoded].sort((a, b) => a.freq - b.freq);
    const dts = rows.map((row) => row.dt).filter((dt) => Number.isFinite(dt));
    if (dts.length) {
      const avg = dts.reduce((sum, dt) => sum + dt, 0) / dts.length;
      text($("ft8-offset"), "Versatz {dt} s", { dt: formatDt(avg) });
    }
    if (Number.isFinite(elapsed)) text($("ft8-decode-ms"), "Dekodieren {ms} ms", { ms: Math.round(elapsed) });
    const group = document.createElement("div");
    group.className = "spot-slot";
    rows.forEach((row, index) => {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "spot";
      const hz = Math.round(row.freq);
      const msg = row.msg;
      const upper = msg.toUpperCase();
      if (upper.startsWith("CQ")) button.classList.add("cq");
      if (mine && upper.split(/\s+/).includes(mine)) button.classList.add("mine");
      const dt = document.createElement("span");
      dt.textContent = formatDt(row.dt);
      if (row.dt <= -0.2) dt.className = "dt-early";
      else if (row.dt >= 0.2) dt.className = "dt-late";
      const side = document.createElement("span");
      side.className = "spot-side";
      const lands = countriesIn(msg);
      if (lands.length) {
        const line = document.createElement("span");
        line.className = "spot-lands";
        for (const country of lands) {
          const item = document.createElement("span");
          item.className = "spot-land";
          const name = document.createElement("span");
          text(name, country.name);
          item.append(flagSvg(country.spec), name);
          line.append(item);
          rememberLand(country);
        }
        side.append(line);
      }
      if (dial != null) {
        const rf = document.createElement("b");
        rf.textContent = `${(dial / 1e6).toFixed(3)} MHz`;
        side.append(rf);
      }
      const km = distanceKm(home, gridOf(msg));
      if (km != null) {
        const dist = document.createElement("small");
        dist.textContent = `${km} km`;
        side.append(dist);
      }
      button.append(
        spotCell("spot-s", String(index)),
        spotCell("spot-db", String(Math.round(row.snr))),
        dt,
        spotCell("spot-hz", String(hz)),
        spotCell("spot-msg", row.ap ? `${msg} · a` : msg),
        side,
      );
      button.addEventListener("click", () => selectStation(msg, hz, row.snr, slotStart, button));
      group.append(button);
      paintSpot(slotStart, hz, upper);
      considerChat(row, slotStart);
    });
    logEl.querySelector(".hint")?.remove();
    logEl.prepend(group);
    while (logEl.querySelectorAll(".spot").length > 80 && logEl.lastElementChild) logEl.lastElementChild.remove();
    applyCqFilter();
    logEl.scrollTop = 0;
  }

  let cqOnly = false;

  function applyCqFilter() {
    logEl.classList.toggle("cq-only", cqOnly);
    const toggle = $("ft8-cq-only");
    toggle.setAttribute("aria-pressed", cqOnly ? "true" : "false");
    const spots = logEl.querySelectorAll(".spot");
    const shown = cqOnly ? logEl.querySelectorAll(".spot.cq").length : spots.length;
    text($("ft8-count"), cqOnly ? "Meldung ({n} CQ)" : "Meldung ({n})", { n: cqOnly ? shown : spots.length });
    logEl.querySelector(".cq-empty")?.remove();
    if (cqOnly && spots.length && shown === 0) {
      const note = document.createElement("p");
      note.className = "hint cq-empty";
      text(note, "Keine CQ-Rufe in der Liste.");
      logEl.prepend(note);
    }
  }

  $("ft8-cq-only").addEventListener("click", () => {
    cqOnly = !cqOnly;
    applyCqFilter();
  });

  function messageText() {
    return msgInput.value.trim().replace(/\s+/g, " ").toUpperCase();
  }

  function audioHz() {
    return Math.max(300, Math.min(2700, Math.round(Number(afInput.value) || 1500)));
  }

  function looksLikeRadio(label) {
    return /codec|yaesu|usb audio|ft-?991/i.test(label || "");
  }

  function preferRadio(select, key) {
    const options = [...select.options];
    if (!options.length) return false;
    const current = options.find((option) => option.value === select.value);
    if (current && looksLikeRadio(current.textContent)) return true;
    const radio = options.find((option) => looksLikeRadio(option.textContent));
    if (radio) {
      select.value = radio.value;
      store(key, radio.value);
      if (select === outSelect) playSink = "";
      return true;
    }
    return !!select.value;
  }

  const PRESET_NOTE = "FT8-Preset geladen: DATA-USB, 062 OTHERS, 070 REAR, 072 USB. 064 und 065 bleiben. Sendepegel ist die Windows-Lautstärke „USB Audio CODEC“, ALC nur kurz. Die Windows-Uhr sollte auf unter eine Sekunde genau sein.";

  async function selectCodec() {
    const unnamed = (select) => [...select.options].every((option) => /^(?:Eingang|Ausgang|Input|Output) \d+$/.test(option.textContent || ""));
    if (!inSelect.options.length || !outSelect.options.length || unnamed(inSelect) || unnamed(outSelect)) {
      await loadDevices();
    }
    preferRadio(inSelect, "ft8-in");
    preferRadio(outSelect, "ft8-out");
  }

  let presetTask = null;

  function loadFt8Preset(announce = true) {
    if (presetTask) return presetTask;
    presetTask = runFt8Preset(announce).finally(() => {
      presetTask = null;
    });
    return presetTask;
  }

  async function runFt8Preset(announce) {
    if (!hooks.connected()) {
      if (announce) showRx("FT8-Preset wartet auf die CAT-Verbindung. 064 und 065 bleiben, wie sie sind.");
    } else if (announce) {
      showRx("FT8-Preset wird geladen …");
    }
    try {
      await selectCodec();
    } catch {
      /* Der CAT-Weg wird auch ohne Audiogerät gesetzt. */
    }
    if (!hooks.connected()) return null;
    try {
      const failed = await hooks.prepareRadio();
      if (failed == null) {
        if (announce) showRx("FT8-Preset wartet auf die CAT-Verbindung. 064 und 065 bleiben, wie sie sind.");
        return null;
      }
      if (announce && failed.length) showRx("Nicht übernommen: {list}. {note}", { list: failed.map((item) => t(item)).join(", "), note: t(PRESET_NOTE) });
      else if (announce) showRx(PRESET_NOTE);
      return failed;
    } catch (err) {
      if (announce) showRx(err?.message || "FT8-Preset nicht geladen.");
      throw err;
    }
  }

  function resample(input, fromRate, toRate) {
    if (fromRate === toRate) return input;
    const outLen = Math.max(1, Math.round((input.length * toRate) / fromRate));
    const out = new Float32Array(outLen);
    const scale = fromRate / toRate;
    const last = input.length - 1;
    for (let i = 0; i < outLen; i += 1) {
      const pos = i * scale;
      const i0 = Math.min(last, Math.floor(pos));
      const i1 = Math.min(last, i0 + 1);
      const frac = pos - i0;
      out[i] = input[i0] * (1 - frac) + input[i1] * frac;
    }
    return out;
  }

  function stopKeeper() {
    try {
      keeper?.stop();
    } catch {
      /* schon zu Ende */
    }
    keeper = null;
  }

  async function openPlayContext() {
    try {
      return new AudioContext({ sampleRate: 48000 });
    } catch {
      return new AudioContext();
    }
  }

  function playTarget() {
    return streamDest || playCtx.destination;
  }

  function releaseElement() {
    if (sinkEl) {
      sinkEl.pause();
      sinkEl.srcObject = null;
      sinkEl.remove();
      sinkEl = null;
    }
    streamDest = null;
  }

  async function routeElement(id) {
    if (!streamDest || streamDest.context !== playCtx) streamDest = playCtx.createMediaStreamDestination();
    if (!sinkEl) {
      sinkEl = document.createElement("audio");
      sinkEl.autoplay = true;
      sinkEl.setAttribute("playsinline", "");
      document.body.appendChild(sinkEl);
    }
    if (sinkEl.srcObject !== streamDest.stream) sinkEl.srcObject = streamDest.stream;
    await sinkEl.setSinkId(id);
    await sinkEl.play();
  }

  async function chooseSink(id) {
    if (typeof playCtx.setSinkId === "function") {
      try {
        await playCtx.setSinkId(id);
        releaseElement();
        return "context";
      } catch {
        /* Nächster Weg: Audioelement oder Windows-Standard. */
      }
    }
    if (typeof HTMLAudioElement !== "undefined" && typeof HTMLAudioElement.prototype.setSinkId === "function") {
      try {
        await routeElement(id);
        return "element";
      } catch {
        releaseElement();
      }
    }
    releaseElement();
    return "default";
  }

  function startKeeper() {
    const osc = playCtx.createOscillator();
    const silent = playCtx.createGain();
    silent.gain.value = 0;
    osc.connect(silent);
    silent.connect(playTarget());
    osc.start();
    keeper = osc;
  }

  async function ensureOutput() {
    const id = outSelect.value;
    if (!id) throw new Error("Kein USB-Audioausgang. Den FT-991 anstecken und die Audiogeräte neu laden.");
    if (!playCtx || playCtx.state === "closed") {
      playCtx = await openPlayContext();
      playSink = "";
      sinkMode = "";
      stopKeeper();
      releaseElement();
    }
    if (playCtx.state !== "running") await playCtx.resume();
    if (playSink !== id || !sinkMode) {
      const next = await chooseSink(id);
      if (next !== sinkMode) stopKeeper();
      playSink = id;
      sinkMode = next;
    }
    if (sinkMode === "element" && sinkEl?.paused) await sinkEl.play();
    if (playCtx.state !== "running") await playCtx.resume();
    if (!keeper) startKeeper();
    if (sinkMode === "default" && !toldDefaultSink) {
      toldDefaultSink = true;
      const name = outSelect.selectedOptions[0]?.textContent || "USB Audio CODEC";
      showTx("Der Browser kann „{name}“ nicht direkt wählen. In Windows dieses Gerät als Standard-Wiedergabe setzen, sonst kommt der Ton aus den Lautsprechern.", true, { name });
    }
  }

  function stopSource() {
    try {
      source?.stop();
    } catch {
      /* schon zu Ende */
    }
    try {
      source?.disconnect();
    } catch {
      /* schon getrennt */
    }
    try {
      gainNode?.disconnect();
    } catch {
      /* schon getrennt */
    }
    source = null;
    gainNode = null;
  }

  function finishTx() {
    armed = false;
    chatLive = false;
    chatQueued = "";
    txOn = false;
    hooks.setFt8Hold(false);
    hooks.setTx(false);
    stopSource();
    stopKeeper();
    armButton.hidden = false;
    stopButton.hidden = true;
    $("ft8-chat-start").hidden = false;
    slotTrack.classList.remove("tx");
    renderChatHead();
  }

  async function txLoop(gen) {
    let announced = false;
    while (armed && gen === txGen) {
      const slot = nextSlotStart();
      if (hooks.needsTune?.()) {
        if (slot - Date.now() < 12000) {
          showTx("Tuner vor dem Senden. Dieser Durchgang bleibt still.");
          await sleepUntil(slot + 200, gen);
          if (!armed || gen !== txGen) return;
        }
        showTx("Tuner vor dem Senden. Das Gerät gibt ein Trägersignal aus.");
        const tuned = await hooks.tuneBeforeTx();
        if (!armed || gen !== txGen) return;
        if (!tuned) {
          showTx("Tuner abgebrochen. Es wurde nicht gesendet.", true);
          finishTx();
          return;
        }
        continue;
      }
      if (chatLive && chatPhase == null) chatPhase = Math.floor(slot / SLOT_MS) % 2;
      if (chatLive && Math.floor(slot / SLOT_MS) % 2 !== chatPhase) {
        showTx("Hört {who} bis {utc} UTC.", false, { who: chatPartner || t("das Band"), utc: utcStamp(slot + SLOT_MS) });
        await sleepUntil(slot, gen);
        continue;
      }
      const text = (chatLive && chatQueued) || messageText();
      showTx("Nächster Durchgang {utc} UTC. Escape bricht ab.", false, { utc: utcStamp(slot) });
      let prepError = null;
      const prepPromise = (async () => {
        try {
          await ensureOutput();
          const api = await loadLib();
          const raw = api.encodeFT8(text, { sampleRate: RATE, baseFrequency: audioHz() });
          const data = resample(raw, RATE, playCtx.sampleRate);
          const buffer = playCtx.createBuffer(1, data.length, playCtx.sampleRate);
          buffer.copyToChannel(data, 0);
          return buffer;
        } catch (err) {
          prepError = err;
          return null;
        }
      })();
      await sleepUntil(slot - 400, gen);
      if (!armed || gen !== txGen) return;
      const buffer = await prepPromise;
      if (!armed || gen !== txGen) {
        stopKeeper();
        return;
      }
      if (!buffer) {
        showTx(prepError?.message || "Audioausgang nicht bereit. Es wurde nicht gesendet.", true);
        finishTx();
        return;
      }
      if (!hooks.connected()) {
        showTx("CAT ist getrennt. Der Sender wurde nicht getastet.", true);
        finishTx();
        return;
      }
      if (Date.now() > slot + 1500) {
        showTx("Durchgang verpasst, der nächste wird genommen.");
        continue;
      }
      try {
        if (playCtx.state !== "running") await playCtx.resume();
        if (playCtx.state !== "running") {
          throw new Error("Der Audioausgang ist stumm. Die Seite kurz anklicken und Senden erneut starten.");
        }
        stopSource();
        gainNode = playCtx.createGain();
        gainNode.gain.value = Math.max(0.01, Math.min(1, Number(gainInput.value) / 100));
        source = playCtx.createBufferSource();
        source.buffer = buffer;
        source.connect(gainNode);
        gainNode.connect(playTarget());
        hooks.setFt8Hold(true);
        hooks.setTx(true);
        txOn = true;
        slotTrack.classList.add("tx");
        const lead = Math.max(0, (slot - Date.now()) / 1000);
        source.start(playCtx.currentTime + lead);
        await sleepUntil(Math.min(slot, Date.now() + 800), gen);
        if (!armed || gen !== txGen) return;
        if (!hooks.txWanted?.() && !hooks.onAir()) {
          throw new Error("Der Sender hat die Taste nicht angenommen. Menü 031 und den Enhanced-Port prüfen.");
        }
        const tail = (buffer.duration * 1000) + 250;
        const outName = outSelect.selectedOptions[0]?.textContent || "USB-Ausgang";
        showTx("Sendet über {name} bis {utc} UTC. ALC nur kurz: Tonpegel und die Windows-Lautstärke des USB-CODEC.", !announced, { name: outName, utc: utcStamp(slot + tail) });
        announced = true;
        lastTx = text;
        if (chatLive) {
          pushChat("out", text, slot);
          if (chatQueued === text) chatQueued = "";
        }
        await sleepUntil(slot + tail, gen);
        if (gen !== txGen) return;
        stopSource();
        txOn = false;
        hooks.setTx(false);
        slotTrack.classList.remove("tx");
        if (chatLive && /(?:^|\s)73$/.test(text) && !text.startsWith("CQ ")) {
          showTx("73 gesendet. Gespräch beendet.");
          finishTx();
          return;
        }
      } catch (err) {
        showTx(err?.message || "Senden abgebrochen.", true);
        finishTx();
        return;
      }
    }
  }

  function sleepUntil(utc, gen) {
    return new Promise((resolve) => {
      const step = () => {
        if (gen !== txGen) {
          resolve();
          return;
        }
        const left = utc - Date.now();
        if (left <= 0) resolve();
        else setTimeout(step, Math.min(left, left > 1000 ? 250 : 20));
      };
      step();
    });
  }

  async function arm() {
    const text = (chatLive && chatQueued) || messageText();
    if (!text) {
      showTx("Zuerst eine Meldung eintragen, zum Beispiel über CQ.", true);
      return false;
    }
    if (!hooks.connected()) {
      showTx("Zuerst das Funkgerät per CAT verbinden. Ohne CAT wird der Sender nicht getastet.", true);
      return false;
    }
    let openedLive = false;
    if (autoOn() && !chatLive && text.startsWith("CQ ")) {
      chatLive = true;
      openedLive = true;
      if (chatPhase == null) chatPhase = Math.floor(nextSlotStart() / SLOT_MS) % 2;
    }
    if ((autoOn() || chatLive) && !(await ensureRx())) {
      if (openedLive) chatLive = false;
      showTx(rxStatus.textContent || "Ohne Empfang kein automatisches QSO.", true);
      return false;
    }
    const dropLive = () => {
      if (openedLive) chatLive = false;
    };
    if (hooks.onAir()) {
      dropLive();
      showTx("Der Sender ist schon oben. Zuerst das andere Senden beenden.", true);
      return false;
    }
    try {
      const unnamed = [...outSelect.options].every((option) => /^(?:Ausgang|Output) \d+$/.test(option.textContent || ""));
      if (!outSelect.options.length || unnamed) await loadDevices();
      if (!preferRadio(outSelect, "ft8-out")) throw new Error("Kein Audioausgang. Den FT-991 per USB anstecken und Audiogeräte laden.");
      await ensureOutput();
      const api = await loadLib();
      api.encodeFT8(text, { sampleRate: RATE, baseFrequency: audioHz() });
    } catch (err) {
      stopKeeper();
      dropLive();
      showTx(err?.message || "Audioausgang nicht bereit. Es wurde nicht gesendet.", true);
      return false;
    }
    if (!confirmed) {
      const name = outSelect.selectedOptions[0]?.textContent || "USB-Ausgang";
      const question = t(chatLive
        ? "Das Gespräch sendet abwechselnd und gibt den Ton über „{name}“ aus. Das Funkgerät wird auf DATA-USB gestellt. Nur mit Zulassung, Antenne und freier Frequenz. Jetzt senden?"
        : "FT8 tastet den Sender in jedem 15-Sekunden-Durchgang und gibt den Ton über „{name}“ aus. Das Funkgerät wird auf DATA-USB gestellt. Nur mit Zulassung, Antenne und freier Frequenz. Jetzt senden?",
      { name });
      if (!window.confirm(question)) {
        stopKeeper();
        dropLive();
        return false;
      }
      confirmed = true;
    }
    hooks.setFt8Hold(true);
    let failed = [];
    try {
      failed = await hooks.prepareRadio();
    } catch (err) {
      hooks.setFt8Hold(false);
      dropLive();
      showTx(err?.message || "Das Funkgerät hat den Datenweg nicht übernommen.", true);
      return false;
    }
    if (failed == null) {
      hooks.setFt8Hold(false);
      dropLive();
      showTx("CAT ist getrennt. Der Sender wurde nicht getastet.", true);
      return false;
    }
    if (!chatQueued) msgInput.value = text;
    showTx("Tuner vor dem Senden. Das Gerät gibt ein Trägersignal aus.");
    const tuned = await hooks.tuneBeforeTx?.();
    if (tuned === false) {
      hooks.setFt8Hold(false);
      dropLive();
      showTx("Tuner abgebrochen. Es wurde nicht gesendet.", true);
      return false;
    }
    armed = true;
    txGen += 1;
    armButton.hidden = true;
    stopButton.hidden = false;
    $("ft8-chat-start").hidden = chatLive;
    showTx(failed.length ? "Nicht übernommen: {list}. Senden startet trotzdem." : "DATA-USB und USB-Tonweg sind gesetzt.", false, failed.length ? { list: failed.map((item) => t(item)).join(", ") } : undefined);
    txLoop(txGen);
    return true;
  }

  function abort() {
    const was = armed || source != null || hooks.ft8Hold();
    txGen += 1;
    hooks.cancelTune?.();
    finishTx();
    if (was) showTx("Senden aus.");
  }

  $("ft8-devices").addEventListener("click", () => {
    loadDevices().catch((err) => showRx(err?.message || "Audiogeräte nicht verfügbar."));
  });
  rxButton.addEventListener("click", () => startRx());
  $("ft8-prepare").addEventListener("click", () => {
    loadFt8Preset().catch(() => {});
  });
  $("ft8-cq").addEventListener("click", () => {
    const call = myCall();
    const grid = myGrid();
    if (!call || !grid) {
      showTx("Für CQ Rufzeichen und Locator eintragen.");
      return;
    }
    if (chatLive) {
      showTx("Zuerst das laufende Gespräch beenden.");
      return;
    }
    chatPartner = "";
    chatFreq = null;
    chatSnr = null;
    chatPhase = null;
    chatEl.replaceChildren();
    msgInput.value = `CQ ${call} ${grid}`;
    renderChatHead();
  });
  $("ft8-chat-start").addEventListener("click", async () => {
    const text = messageText();
    if (!text) {
      showTx("Zuerst eine Meldung eintragen, zum Beispiel über CQ.");
      return;
    }
    if (!myCall()) {
      showTx("Eigenes Rufzeichen eintragen.");
      return;
    }
    chatLive = true;
    renderChatHead();
    const started = await arm();
    if (!started) chatLive = false;
  });
  $("ft8-free-form").addEventListener("submit", (event) => {
    event.preventDefault();
    const raw = $("ft8-free").value.trim().toUpperCase();
    if (!raw) return;
    if (raw.length > 13 || /[^ 0-9A-Z+\-./?]/.test(raw)) {
      showTx("Kurztext: höchstens 13 Zeichen aus Buchstaben, Ziffern, Leerzeichen und + - . / ?");
      return;
    }
    chatQueued = raw;
    $("ft8-free").value = "";
    showTx(chatLive
      ? "Kurztext im nächsten eigenen Durchgang: {text}"
      : "Kurztext steht bereit: {text}. Gespräch starten sendet ihn einmal.", false, { text: raw });
  });
  armButton.addEventListener("click", () => {
    chatLive = false;
    arm();
  });
  stopButton.addEventListener("click", () => abort());
  $("ft8-tx").addEventListener("submit", (event) => {
    event.preventDefault();
    if (armed) abort();
    else arm();
  });

  callInput.addEventListener("change", () => {
    callInput.value = myCall();
    store("ft8-call", callInput.value);
  });
  gridInput.addEventListener("change", () => {
    gridInput.value = myGrid();
    store("ft8-grid", gridInput.value);
  });
  afInput.addEventListener("change", () => {
    afInput.value = String(audioHz());
    store("ft8-af", afInput.value);
  });
  gainInput.addEventListener("input", () => {
    gainValue.textContent = `${gainInput.value} %`;
    store("ft8-gain", gainInput.value);
  });
  depthSelect.addEventListener("change", () => store("ft8-depth", depthSelect.value));
  inSelect.addEventListener("change", () => store("ft8-in", inSelect.value));
  outSelect.addEventListener("change", () => {
    store("ft8-out", outSelect.value);
    playSink = "";
  });

  document.addEventListener("visibilitychange", () => {
    if (document.hidden && armed) {
      abort();
      showTx("Senden gestoppt, weil der Tab im Hintergrund ist.");
    }
  });

  clearWater();

  setInterval(() => {
    const now = Date.now();
    const into = now % SLOT_MS;
    $("ft8-utc").textContent = `UTC ${utcStamp(now)}`;
    $("ft8-board-utc").textContent = `UTC ${utcStamp(now)}`;
    $("ft8-mygrid").textContent = myGrid() || "—";
    if (!armed) text($("ft8-phase"), "Durchgang {sec} s", { sec: (into / 1000).toFixed(0) });
    else if (txOn) text($("ft8-phase"), "Sendet");
    else if (chatLive && chatPhase != null && Math.floor(now / SLOT_MS) % 2 !== chatPhase) text($("ft8-phase"), "Hört");
    else text($("ft8-phase"), "Wartet auf den Durchgang");
    slotbar.style.width = `${(into / SLOT_MS) * 100}%`;
    const slot = Math.floor(now / SLOT_MS);
    if (slot !== lastSlot) {
      const ended = lastSlot * SLOT_MS;
      lastSlot = slot;
      if (rxOn) onSlot(ended);
    }
  }, 200);

  return { abort, loadPreset: () => loadFt8Preset() };
}
