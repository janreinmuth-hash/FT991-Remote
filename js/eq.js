/** Parametrischer Mikrofon-Equalizer des FT-991, Menüs wie im FT991 Audio Manager. */

import { text } from "./i18n.js?v=jtty";

const LOW = [null, 100, 200, 300, 400, 500, 600, 700];
const MID = [null, 700, 800, 900, 1000, 1100, 1200, 1300, 1400, 1500];
const HIGH = [null, 1500, 1600, 1700, 1800, 1900, 2000, 2100, 2200, 2300, 2400, 2500, 2600, 2700, 2800, 2900, 3000, 3100, 3200];

const SETS = [
  {
    key: "n",
    title: "Ohne Speech Processor",
    bands: [
      ["Tief", 119, 120, 121, LOW],
      ["Mitte", 122, 123, 124, MID],
      ["Hoch", 125, 126, 127, HIGH],
    ],
  },
  {
    key: "p",
    title: "Mit Speech Processor",
    bands: [
      ["Tief", 128, 129, 130, LOW],
      ["Mitte", 131, 132, 133, MID],
      ["Hoch", 134, 135, 136, HIGH],
    ],
  },
];

const BPF = ["50–3000 Hz", "100–2900 Hz", "200–2800 Hz", "300–2700 Hz", "400–2600 Hz"];

const $ = (id) => document.getElementById(id);

function clamp(n, min, max) {
  return Math.max(min, Math.min(max, n));
}

function encodeLevel(db) {
  const n = clamp(Math.round(db), -20, 10);
  return `${n < 0 ? "-" : "+"}${String(Math.abs(n)).padStart(2, "0")}`;
}

function decodeLevel(raw) {
  const n = Number(raw);
  return Number.isFinite(n) ? clamp(n, -20, 10) : 0;
}

function menuCommand(menu, raw) {
  return `EX${String(menu).padStart(3, "0")}${raw};`;
}

export function mountEq(hooks) {
  const fields = $("eq-fields");
  const note = $("eq-note");
  const canvas = $("eq-curve");
  const host = $("eq-bands");
  const state = {
    mic: 50,
    eqOn: false,
    procOn: false,
    procLevel: 35,
    bpf: 1,
    bands: {
      n: SETS[0].bands.map(() => ({ freq: 0, level: 0, bw: 5 })),
      p: SETS[1].bands.map(() => ({ freq: 0, level: 0, bw: 5 })),
    },
  };
  state.bands.n[0].freq = 3;
  state.bands.n[1].freq = 5;
  state.bands.n[2].freq = 6;
  state.bands.p[0].freq = 3;
  state.bands.p[1].freq = 5;
  state.bands.p[2].freq = 6;

  const held = new Map();
  let painting = false;
  let loading = false;
  let drag = null;

  SETS.forEach((set) => {
    const block = document.createElement("section");
    block.className = "eq-set";
    block.dataset.set = set.key;
    const heading = document.createElement("h2");
    text(heading, set.title);
    block.appendChild(heading);
    set.bands.forEach(([name, , , , table], index) => {
      const row = document.createElement("div");
      row.className = "eq-band";
      const freq = document.createElement("select");
      freq.id = `eq-${set.key}-${index}-freq`;
      table.forEach((hz, i) => {
        const option = document.createElement("option");
        option.value = String(i);
        if (hz == null) text(option, "Aus");
        else option.textContent = `${hz} Hz`;
        freq.appendChild(option);
      });
      const level = document.createElement("input");
      level.type = "range";
      level.min = "-20";
      level.max = "10";
      level.step = "1";
      level.id = `eq-${set.key}-${index}-level`;
      const levelLabel = document.createElement("span");
      levelLabel.id = `eq-${set.key}-${index}-level-label`;
      const bw = document.createElement("input");
      bw.type = "range";
      bw.min = "1";
      bw.max = "10";
      bw.step = "1";
      bw.id = `eq-${set.key}-${index}-bw`;
      const bwLabel = document.createElement("span");
      bwLabel.id = `eq-${set.key}-${index}-bw-label`;
      const title = document.createElement("strong");
      text(title, name);
      row.append(title, labeled("Frequenz", freq), labeled("Pegel", level, levelLabel), labeled("Breite", bw, bwLabel));
      block.appendChild(row);
      freq.addEventListener("change", () => {
        state.bands[set.key][index].freq = Number(freq.value);
        paint();
        writeMenu(set.bands[index][1], String(freq.value).padStart(2, "0"));
      });
      level.addEventListener("input", () => {
        state.bands[set.key][index].level = Number(level.value);
        paint();
        writeMenu(set.bands[index][2], encodeLevel(level.value));
      });
      bw.addEventListener("input", () => {
        state.bands[set.key][index].bw = Number(bw.value);
        paint();
        writeMenu(set.bands[index][3], String(bw.value).padStart(2, "0"));
      });
    });
    host.appendChild(block);
  });

  $("eq-mic").addEventListener("input", () => {
    state.mic = Number($("eq-mic").value);
    $("eq-mic-value").textContent = `${state.mic}`;
    schedule("MG", `MG${String(state.mic).padStart(3, "0")};`, true);
  });
  $("eq-on").addEventListener("change", () => {
    state.eqOn = $("eq-on").checked;
    if (state.eqOn && state.procOn) {
      state.procOn = false;
      $("eq-proc").checked = false;
      schedule("PR0", "PR00;");
    }
    paint();
    schedule("PR1", state.eqOn ? "PR11;" : "PR10;");
  });
  $("eq-proc").addEventListener("change", () => {
    state.procOn = $("eq-proc").checked;
    if (state.procOn && state.eqOn) {
      state.eqOn = false;
      $("eq-on").checked = false;
      schedule("PR1", "PR10;");
    }
    paint();
    schedule("PR0", state.procOn ? "PR01;" : "PR00;");
  });
  $("eq-pl").addEventListener("input", () => {
    state.procLevel = Number($("eq-pl").value);
    $("eq-pl-value").textContent = `${state.procLevel}`;
    schedule("PL", `PL${String(state.procLevel).padStart(3, "0")};`);
  });
  $("eq-bpf").addEventListener("change", () => {
    state.bpf = Number($("eq-bpf").value);
    schedule("EX110", menuCommand(110, String(state.bpf)));
  });
  $("eq-read").addEventListener("click", () => load());

  canvas.addEventListener("contextmenu", (event) => event.preventDefault());
  canvas.addEventListener("pointerdown", (event) => {
    if (fields.disabled) return;
    const hit = pointAt(event);
    if (!hit) return;
    if (event.button === 2) {
      state.bands[hit.set][hit.index].freq = 0;
      paint();
      const menu = SETS.find((set) => set.key === hit.set).bands[hit.index][1];
      writeMenu(menu, "00");
      return;
    }
    drag = hit;
    canvas.setPointerCapture(event.pointerId);
    movePoint(event);
  });
  canvas.addEventListener("pointermove", (event) => {
    if (!drag) return;
    movePoint(event);
  });
  const stopDrag = () => {
    drag = null;
  };
  canvas.addEventListener("pointerup", stopDrag);
  canvas.addEventListener("pointercancel", stopDrag);
  new ResizeObserver(() => draw()).observe(canvas);

  function labeled(caption, control, value) {
    const label = document.createElement("label");
    if (caption) {
      const span = document.createElement("span");
      text(span, caption);
      label.appendChild(span);
    }
    if (control.nodeType) label.appendChild(control);
    if (value) label.appendChild(value);
    return label;
  }

  function activeSet() {
    return ssb() && state.procOn ? "p" : "n";
  }

  function eligible() {
    return ["1", "2", "5"].includes(hooks.mode());
  }

  function ssb() {
    return ["1", "2"].includes(hooks.mode());
  }

  function sync() {
    const connected = hooks.connected();
    const ok = connected && eligible();
    fields.disabled = !ok;
    $("eq-read").disabled = !connected;
    $("eq-proc-row").hidden = !ssb();
    $("eq-pl-field").hidden = !ssb();
    $("eq-bpf-field").hidden = !ssb();
    host.querySelector('[data-set="p"]').hidden = !ssb();
    if (!connected) text(note, "Zuerst das Funkgerät verbinden. Der Equalizer gilt für LSB, USB und AM.");
    else if (!eligible()) text(note, "Der Equalizer wirkt nur in LSB, USB und AM.");
    else if (held.size) text(note, "Während des Sendens wartet der Equalizer. Mikrofonpegel geht sofort.");
    else text(note, "Punkt ziehen ändert Frequenz und Pegel. Rechtsklick schaltet das Band aus. Breite steht unter der Kurve.");
    paint();
  }

  function paint() {
    painting = true;
    $("eq-mic").value = String(state.mic);
    $("eq-mic-value").textContent = `${state.mic}`;
    $("eq-on").checked = state.eqOn;
    $("eq-proc").checked = state.procOn;
    $("eq-pl").value = String(state.procLevel);
    $("eq-pl-value").textContent = `${state.procLevel}`;
    $("eq-bpf").value = String(state.bpf);
    for (const set of SETS) {
      const live = set.key === activeSet();
      host.querySelector(`[data-set="${set.key}"]`).classList.toggle("live", live && (set.key === "p" ? state.procOn : state.eqOn));
      set.bands.forEach((band, index) => {
        const slot = state.bands[set.key][index];
        $(`eq-${set.key}-${index}-freq`).value = String(slot.freq);
        $(`eq-${set.key}-${index}-level`).value = String(slot.level);
        $(`eq-${set.key}-${index}-level-label`).textContent = `${slot.level} dB`;
        $(`eq-${set.key}-${index}-bw`).value = String(slot.bw);
        $(`eq-${set.key}-${index}-bw-label`).textContent = `${slot.bw}`;
      });
    }
    painting = false;
    draw();
  }

  function writeMenu(menu, raw) {
    if (painting) return;
    schedule(`EX${menu}`, menuCommand(menu, raw));
  }

  function schedule(key, cmd, allowOnAir = false) {
    if (painting) return;
    clearTimeout(schedule.timers?.get(key));
    if (!schedule.timers) schedule.timers = new Map();
    schedule.timers.set(key, setTimeout(() => {
      schedule.timers.delete(key);
      sendOrHold(key, cmd, allowOnAir);
    }, 160));
  }

  function sendOrHold(key, cmd, allowOnAir) {
    if (!hooks.connected()) return;
    if (hooks.onAir() && !allowOnAir) {
      held.set(key, cmd);
      sync();
      return;
    }
    held.delete(key);
    hooks.command(cmd).catch((err) => {
      const text = err?.message || String(err);
      if (text === "Nicht verbunden" || text === "getrennt") return;
      hooks.flash(text === "Befehl abgelehnt" ? "Das Funkgerät hat den Befehl abgelehnt." : text);
    });
  }

  function flush() {
    if (hooks.onAir() || !hooks.connected()) return;
    for (const [key, cmd] of held) {
      held.delete(key);
      hooks.command(cmd).catch(() => {});
    }
    sync();
  }

  function geometry() {
    const width = canvas.clientWidth || 640;
    const height = canvas.clientHeight || 220;
    return { width, height, left: 36, right: width - 12, top: 12, bottom: height - 22 };
  }

  function xOf(hz, box) {
    const min = Math.log(80);
    const max = Math.log(3500);
    const t = (Math.log(hz) - min) / (max - min);
    return box.left + clamp(t, 0, 1) * (box.right - box.left);
  }

  function yOf(db, box) {
    return box.top + ((10 - clamp(db, -20, 10)) / 30) * (box.bottom - box.top);
  }

  function hzOf(x, box) {
    const t = clamp((x - box.left) / (box.right - box.left), 0, 1);
    return Math.exp(Math.log(80) + t * (Math.log(3500) - Math.log(80)));
  }

  function dbOf(y, box) {
    const t = clamp((y - box.top) / (box.bottom - box.top), 0, 1);
    return Math.round(10 - t * 30);
  }

  function points(box) {
    const key = activeSet();
    const tables = key === "p" ? [LOW, MID, HIGH] : [LOW, MID, HIGH];
    return state.bands[key].map((slot, index) => {
      const hz = tables[index][slot.freq];
      if (!hz) return null;
      return { set: key, index, hz, db: slot.level, x: xOf(hz, box), y: yOf(slot.level, box) };
    }).filter(Boolean);
  }

  function gainAt(hz) {
    const key = activeSet();
    const tables = [LOW, MID, HIGH];
    let sum = 0;
    state.bands[key].forEach((slot, index) => {
      const center = tables[index][slot.freq];
      if (!center || !slot.level) return;
      const width = 0.18 + (slot.bw / 10) * 1.15;
      const x = Math.log2(hz / center) / width;
      sum += slot.level * Math.exp(-2 * x * x);
    });
    return sum;
  }

  function draw() {
    const box = geometry();
    const ratio = window.devicePixelRatio || 1;
    canvas.width = Math.round(box.width * ratio);
    canvas.height = Math.round(box.height * ratio);
    const ctx = canvas.getContext("2d");
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    ctx.clearRect(0, 0, box.width, box.height);
    ctx.fillStyle = "#070b12";
    ctx.fillRect(0, 0, box.width, box.height);
    ctx.strokeStyle = "#243140";
    ctx.lineWidth = 1;
    for (const db of [10, 0, -10, -20]) {
      const y = yOf(db, box);
      ctx.beginPath();
      ctx.moveTo(box.left, y);
      ctx.lineTo(box.right, y);
      ctx.stroke();
      ctx.fillStyle = "#8e9bab";
      ctx.font = "11px Segoe UI";
      ctx.fillText(`${db}`, 4, y + 4);
    }
    ctx.beginPath();
    ctx.strokeStyle = "#f0a202";
    ctx.lineWidth = 2;
    for (let i = 0; i <= 240; i += 1) {
      const hz = 80 * (3500 / 80) ** (i / 240);
      const x = xOf(hz, box);
      const y = yOf(gainAt(hz), box);
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
    for (const point of points(box)) {
      ctx.beginPath();
      ctx.fillStyle = "#d7eaf1";
      ctx.arc(point.x, point.y, 6, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#d7eaf1";
      ctx.fillText(`${point.hz}`, point.x - 12, point.y - 10);
    }
  }

  function pointAt(event) {
    const rect = canvas.getBoundingClientRect();
    const box = geometry();
    const x = event.clientX - rect.left;
    const y = event.clientY - rect.top;
    let best = null;
    let bestDist = 18;
    for (const point of points(box)) {
      const dist = Math.hypot(point.x - x, point.y - y);
      if (dist < bestDist) {
        best = point;
        bestDist = dist;
      }
    }
    return best;
  }

  function movePoint(event) {
    const rect = canvas.getBoundingClientRect();
    const box = geometry();
    const x = event.clientX - rect.left;
    const y = event.clientY - rect.top;
    const tables = [LOW, MID, HIGH];
    const table = tables[drag.index];
    const hz = hzOf(x, box);
    let nearest = 1;
    let gap = Infinity;
    for (let i = 1; i < table.length; i += 1) {
      const d = Math.abs(Math.log(table[i]) - Math.log(hz));
      if (d < gap) {
        gap = d;
        nearest = i;
      }
    }
    const slot = state.bands[drag.set][drag.index];
    const level = dbOf(y, box);
    const freqChanged = slot.freq !== nearest;
    const levelChanged = slot.level !== level;
    slot.freq = nearest;
    slot.level = level;
    paint();
    const band = SETS.find((set) => set.key === drag.set).bands[drag.index];
    if (freqChanged) writeMenu(band[1], String(nearest).padStart(2, "0"));
    if (levelChanged) writeMenu(band[2], encodeLevel(level));
  }

  async function ask(cmd) {
    const frame = await hooks.command(cmd, { expectReply: true, timeout: 1200, silent: true });
    return String(frame || "").toUpperCase();
  }

  async function load() {
    sync();
    if (!hooks.connected() || loading) return;
    loading = true;
    text(note, "Equalizer wird gelesen …");
    try {
      const mg = await ask("MG;");
      const mic = Number(mg.slice(2, -1));
      if (Number.isFinite(mic)) state.mic = clamp(mic, 0, 100);
      const pr0 = await ask("PR0;");
      const pr1 = await ask("PR1;");
      state.procOn = "12".includes(pr0[3] || "");
      state.eqOn = "12".includes(pr1[3] || "");
      const pl = await ask("PL;");
      const level = Number(pl.slice(2, -1));
      if (Number.isFinite(level)) state.procLevel = clamp(level, 0, 100);
      const bpf = await ask("EX110;");
      const bpfRaw = Number(bpf.slice(5, -1));
      if (Number.isFinite(bpfRaw)) state.bpf = clamp(bpfRaw, 0, 4);
      for (const set of SETS) {
        for (let index = 0; index < set.bands.length; index += 1) {
          const [, freqMenu, levelMenu, bwMenu, table] = set.bands[index];
          const freq = await ask(menuCommand(freqMenu, ""));
          const lvl = await ask(menuCommand(levelMenu, ""));
          const bw = await ask(menuCommand(bwMenu, ""));
          const freqIndex = Number(freq.slice(5, -1));
          const bwIndex = Number(bw.slice(5, -1));
          state.bands[set.key][index] = {
            freq: Number.isFinite(freqIndex) && freqIndex < table.length ? freqIndex : 0,
            level: decodeLevel(lvl.slice(5, -1)),
            bw: Number.isFinite(bwIndex) ? clamp(bwIndex, 1, 10) : 5,
          };
        }
      }
    } catch (err) {
      const text = err?.message || String(err);
      if (text !== "Nicht verbunden" && text !== "getrennt") {
        hooks.flash(text === "Keine Antwort" ? "Keine Antwort vom Funkgerät." : text === "Befehl abgelehnt" ? "Das Funkgerät hat den Befehl abgelehnt." : text);
      }
    } finally {
      loading = false;
      sync();
    }
  }

  BPF.forEach((label, index) => {
    const option = document.createElement("option");
    option.value = String(index);
    option.textContent = label;
    $("eq-bpf").appendChild(option);
  });
  sync();

  return { load, sync, flush };
}
