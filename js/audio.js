/** Sprachspeicher des FT-991: LM nimmt auf, PB spielt ab, Break-in sendet. */

import { attr, t, text } from "./i18n.js?v=jtty";

const HINT_IDLE = "";
const STORE = "ft991-audio";
const VOICE = ["1", "2", "4", "5"];

const $ = (id) => document.getElementById(id);

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function loadNames() {
  try {
    const data = JSON.parse(localStorage.getItem(STORE) || "{}");
    const names = Array.isArray(data.names) ? data.names.slice(0, 5) : [];
    while (names.length < 5) names.push("");
    return names.map((item) => String(item || "").slice(0, 40));
  } catch {
    return ["", "", "", "", ""];
  }
}

function menuValue(frame) {
  const raw = String(frame || "").toUpperCase();
  if (!raw.startsWith("EX") || !raw.endsWith(";")) return null;
  const n = Number(raw.slice(5, -1));
  return Number.isInteger(n) && n >= 0 && n <= 100 ? n : null;
}

function channelDigit(frame, op) {
  const raw = String(frame || "").toUpperCase();
  if (!raw.startsWith(op) || !raw.endsWith(";")) return null;
  const body = raw.slice(2, -1);
  return body.length ? body[body.length - 1] : null;
}

function bit(frame, op) {
  const digit = channelDigit(frame, op);
  return digit === "0" || digit === "1" ? digit : null;
}

export function mountAudio(hooks) {
  const stateEl = $("audio-state");
  const names = loadNames();
  const rows = [];
  let generation = 0;
  let locked = false;
  let phase = "idle";
  let channel = 0;
  let saved = null;
  let started = false;
  let cancelNote = "";
  let confirmed = false;
  let canReadPlayback = true;

  function cat(cmd, read = false) {
    return hooks.command(cmd, {
      expectReply: read,
      timeout: read ? 700 : 250,
      silent: true,
    });
  }

  function remember() {
    localStorage.setItem(STORE, JSON.stringify({ names }));
  }

  function showState(key, vars) {
    if (!key) {
      stateEl.hidden = true;
      text(stateEl, HINT_IDLE);
      return;
    }
    stateEl.hidden = false;
    text(stateEl, key, vars);
  }

  function setRowStatus(row, key) {
    if (!key) {
      row.status.hidden = true;
      text(row.status, HINT_IDLE);
      return;
    }
    row.status.hidden = false;
    text(row.status, key);
  }

  function voiceMode() {
    return VOICE.includes(hooks.mode());
  }

  function paint() {
    const connected = hooks.connected();
    const ok = connected && voiceMode();
    $("audio-rx").disabled = !connected || locked;
    $("audio-tx").disabled = !connected || locked;
    for (const row of rows) {
      const active = locked && channel === row.n;
      row.rec.disabled = !ok || (locked && !(active && phase === "record"));
      row.listen.disabled = !ok || (locked && !(active && phase === "listen"));
      row.send.disabled = !ok || (locked && !(active && phase === "send"));
      if (!active) {
        text(row.rec, "Aufnehmen");
        text(row.listen, "Anhören");
        text(row.send, "Senden");
        setRowStatus(row, "");
      }
    }
    if (locked) return;
    if (!connected) showState("Zuerst das Funkgerät verbinden.");
    else if (!voiceMode()) showState("Sprachspeicher nur in LSB, USB, AM und FM.");
    else showState("");
  }

  function blocked() {
    if (!hooks.connected()) {
      showState("Zuerst das Funkgerät verbinden.");
      return true;
    }
    if (!voiceMode()) {
      showState("Sprachspeicher nur in LSB, USB, AM und FM.");
      return true;
    }
    if (hooks.onAir() || hooks.txWanted()) {
      showState("Während des Sendens bleibt der Sprachspeicher stehen.");
      return true;
    }
    return false;
  }

  async function readBit(cmd) {
    try {
      return bit(await cat(cmd, true), cmd.slice(0, 2));
    } catch {
      return null;
    }
  }

  async function quiet(gen) {
    const bi = await readBit("BI;");
    if (gen !== generation) return;
    const vx = await readBit("VX;");
    if (gen !== generation) return;
    saved = { bi, vx };
    await cat("BI0;");
    if (gen !== generation) return;
    await cat("VX0;");
  }

  async function release(kind, kept, didStart) {
    if (didStart) {
      try {
        await cat(kind === "record" ? "LM00;" : "PB00;");
      } catch {
        /* Stopp ist schon durch. */
      }
    }
    if (!kept && !didStart) return;
    try { await cat("BI0;"); } catch { /* bleibt aus */ }
    try {
      if (kept?.bi === "1") await cat("BI1;");
      if (kept?.vx === "1") await cat("VX1;");
    } catch {
      /* vorheriger Zustand bleibt */
    }
  }

  async function untilIdle(gen, kind) {
    const startedAt = Date.now();
    let sawTx = false;
    let sawPlay = false;
    while (gen === generation) {
      const elapsed = Date.now() - startedAt;
      if (kind === "record") {
        const sec = Math.min(20, Math.floor(elapsed / 1000));
        showState("Speicher {n} nimmt auf, {sec} s. Ins Mikrofon des FT-991 sprechen.", { n: channel, sec });
        if (elapsed >= 20000) return "done";
        await sleep(200);
        continue;
      }
      if (elapsed > 22000) return "done";
      if (kind === "send" && hooks.onAir()) sawTx = true;
      if (kind === "send" && sawTx && !hooks.onAir() && elapsed > 700) return "done";
      if (canReadPlayback) {
        try {
          const digit = channelDigit(await cat("PB0;", true), "PB");
          if (digit && digit !== "0") sawPlay = true;
          if (digit === "0" && (sawPlay || elapsed > 1600)) return "done";
        } catch (err) {
          if (err?.message === "Befehl abgelehnt") canReadPlayback = false;
        }
      }
      if (gen !== generation) return "cancel";
      await sleep(350);
    }
    return "cancel";
  }

  async function run(kind, n) {
    if (locked || blocked()) return;
    const name = names[n - 1].trim();
    if (kind === "send" && !confirmed) {
      const key = name
        ? "Speicher {n} „{name}“ wird vom FT-991 ausgesendet. Break-in tastet das Funkgerät. Der Tuner gibt vorher einen Träger aus. Nur mit Zulassung, Antenne und freier Frequenz. Jetzt senden?"
        : "Speicher {n} wird vom FT-991 ausgesendet. Break-in tastet das Funkgerät. Der Tuner gibt vorher einen Träger aus. Nur mit Zulassung, Antenne und freier Frequenz. Jetzt senden?";
      if (!window.confirm(t(key, { n, name }))) return;
      confirmed = true;
    }
    const gen = ++generation;
    locked = true;
    phase = kind;
    channel = n;
    started = false;
    saved = null;
    const row = rows[n - 1];
    text(kind === "record" ? row.rec : kind === "listen" ? row.listen : row.send, "Stopp");
    setRowStatus(row, kind === "record" ? "Nimmt auf" : kind === "listen" ? "Hört ab" : "Sendet");
    if (kind === "listen") showState("Speicher {n} wird abgespielt, ohne zu senden.", { n });
    else if (kind === "send") showState("Speicher {n} wird vom FT-991 ausgesendet.", { n });
    paint();
    let outcome = "";
    try {
      if (kind === "send") {
        const tuned = await hooks.tuneBeforeTx();
        if (gen !== generation) return;
        if (!tuned) {
          outcome = "Tuner abgebrochen. Es wurde nicht gesendet.";
          return;
        }
      }
      await quiet(gen);
      if (gen !== generation) return;
      if (kind === "send") {
        await cat("BI1;");
        if (gen !== generation) return;
      }
      await cat(kind === "record" ? `LM0${n};` : `PB0${n};`);
      started = true;
      if (gen !== generation) return;
      await untilIdle(gen, kind);
    } catch (err) {
      if (gen === generation) outcome = err?.message || "Senden abgebrochen.";
    } finally {
      const reason = cancelNote;
      cancelNote = "";
      const kept = saved;
      const didStart = started;
      saved = null;
      started = false;
      phase = "idle";
      channel = 0;
      paint();
      await release(kind, kept, didStart);
      locked = false;
      paint();
      if (!hooks.connected()) showState("Zuerst das Funkgerät verbinden.");
      else if (reason) showState(reason);
      else if (outcome) showState(outcome);
      else if (kind === "record") showState("Speicher {n} ist gespeichert.", { n });
      else if (kind === "listen") showState("Wiedergabe beendet.");
      else showState("Speicher {n} ist ausgesendet.", { n });
    }
  }

  function abort() {
    if (!locked || phase === "idle") return;
    cancelNote = phase === "send"
      ? "Senden aus. Escape bricht ab."
      : phase === "record"
        ? "Aufnahme beendet."
        : "Wiedergabe beendet.";
    generation += 1;
  }

  function onKeyed(keyed) {
    if (keyed && phase === "listen") abort();
  }

  function sync() {
    if (locked && !voiceMode()) abort();
    paint();
  }

  function bindLevel(input, valueEl, menu) {
    let timer = 0;
    const paintValue = () => {
      valueEl.textContent = input.value;
    };
    input.addEventListener("input", () => {
      paintValue();
      clearTimeout(timer);
      timer = setTimeout(() => {
        if (!hooks.connected() || locked || hooks.onAir()) return;
        const level = String(Math.max(0, Math.min(100, Math.round(Number(input.value) || 0)))).padStart(3, "0");
        cat(`EX${menu}${level};`).catch(() => {});
      }, 160);
    });
  }

  async function load() {
    paint();
    if (!hooks.connected() || locked) return;
    const gen = generation;
    try {
      const rx = menuValue(await cat("EX010;", true));
      const tx = menuValue(await cat("EX011;", true));
      if (gen !== generation || locked) return;
      if (rx != null && document.activeElement !== $("audio-rx")) {
        $("audio-rx").value = String(rx);
        $("audio-rx-value").textContent = String(rx);
      }
      if (tx != null && document.activeElement !== $("audio-tx")) {
        $("audio-tx").value = String(tx);
        $("audio-tx-value").textContent = String(tx);
      }
    } catch {
      /* Pegel bleiben auf dem angezeigten Wert. */
    }
  }

  const list = $("audio-list");
  for (let n = 1; n <= 5; n += 1) {
    const rowEl = document.createElement("div");
    rowEl.className = "audio-row";
    const title = document.createElement("strong");
    text(title, "Speicher {n}", { n });
    const name = document.createElement("input");
    name.type = "text";
    name.maxLength = 40;
    name.autocomplete = "off";
    name.spellcheck = false;
    name.value = names[n - 1];
    attr(name, "placeholder", "Bezeichnung");
    attr(name, "aria-label", "Bezeichnung");
    name.addEventListener("input", () => {
      names[n - 1] = name.value.slice(0, 40);
      remember();
    });
    const rec = document.createElement("button");
    rec.type = "button";
    text(rec, "Aufnehmen");
    const listen = document.createElement("button");
    listen.type = "button";
    text(listen, "Anhören");
    const send = document.createElement("button");
    send.type = "button";
    send.className = "primary";
    text(send, "Senden");
    const status = document.createElement("p");
    status.className = "hint";
    status.hidden = true;
    const row = { n, rec, listen, send, status };
    rec.addEventListener("click", () => {
      if (locked && phase === "record" && channel === n) abort();
      else run("record", n);
    });
    listen.addEventListener("click", () => {
      if (locked && phase === "listen" && channel === n) abort();
      else run("listen", n);
    });
    send.addEventListener("click", () => {
      if (locked && phase === "send" && channel === n) abort();
      else run("send", n);
    });
    rowEl.append(title, name, rec, listen, send, status);
    list.append(rowEl);
    rows.push(row);
  }

  bindLevel($("audio-rx"), $("audio-rx-value"), "010");
  bindLevel($("audio-tx"), $("audio-tx-value"), "011");
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) abort();
  });
  paint();

  return { load, sync, abort, onKeyed };
}
