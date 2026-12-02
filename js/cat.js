/** CAT-Helfer für den Yaesu FT-991 / FT-991A. */

export const MIN_HZ = 30_000;
export const MAX_HZ = 470_000_000;

export const BAUD_RATES = [4800, 9600, 19200, 38400];

export const RADIO_IDS = {
  "0570": "FT-991",
  "0670": "FT-991A",
};

export const MODES = [
  { code: "1", label: "LSB" },
  { code: "2", label: "USB" },
  { code: "3", label: "CW" },
  { code: "7", label: "CW-R" },
  { code: "4", label: "FM" },
  { code: "B", label: "FM-N" },
  { code: "5", label: "AM" },
  { code: "D", label: "AM-N" },
  { code: "C", label: "DATA-U" },
  { code: "8", label: "DATA-L" },
  { code: "6", label: "RTTY-L" },
  { code: "9", label: "RTTY-U" },
  { code: "A", label: "D-FM" },
  { code: "E", label: "C4FM" },
];

export const MODE_LABEL = Object.fromEntries(MODES.map((m) => [m.code, m.label]));

export const BANDS = [
  { code: "00", label: "160 m" },
  { code: "01", label: "80 m" },
  { code: "02", label: "60 m" },
  { code: "03", label: "40 m" },
  { code: "04", label: "30 m" },
  { code: "05", label: "20 m" },
  { code: "06", label: "17 m" },
  { code: "07", label: "15 m" },
  { code: "08", label: "12 m" },
  { code: "09", label: "10 m" },
  { code: "10", label: "6 m" },
  { code: "15", label: "2 m" },
  { code: "16", label: "70 cm" },
];

export const JUMPS = [
  { hz: 100_000, label: "100 kHz" },
  { hz: 10_000, label: "10 kHz" },
  { hz: 1_000, label: "1 kHz" },
  { hz: 500, label: "0,5 kHz" },
];

export const STEPS = [10, 100, 500, 1000, 2500, 5000, 6250, 10000, 12500, 25000];

export const VFO_STATUS = ["VFO", "Speicher", "Memory Tune", "QMB", "QMB-MT", "PMS", "Home"];

export const S_STOPS = [
  [0, "S0"],
  [13, "S1"],
  [26, "S2"],
  [39, "S3"],
  [52, "S4"],
  [65, "S5"],
  [90, "S6"],
  [115, "S7"],
  [140, "S8"],
  [170, "S9"],
  [195, "S9+10"],
  [215, "S9+20"],
  [235, "S9+40"],
  [255, "S9+60"],
];

export function formatFrequency(hz) {
  if (hz == null || !Number.isFinite(hz)) return "–.–––.–––";
  const n = Math.round(hz);
  const mhz = Math.floor(n / 1_000_000);
  const khz = Math.floor((n % 1_000_000) / 1000);
  const rest = n % 1000;
  return `${mhz}.${String(khz).padStart(3, "0")}.${String(rest).padStart(3, "0")}`;
}

export function formatStep(hz) {
  if (hz >= 1000 && hz % 1000 === 0) return `${hz / 1000} kHz`;
  return `${hz} Hz`;
}

/**
 * Akzeptiert MHz mit Punkt oder Komma (14.074 / 14,074),
 * das Anzeigeformat 14.074.000, sowie ganze Zahlen:
 * ab 1_000_000 Hertz, von 1_800 bis 999_999 Kilohertz, darunter Megahertz.
 */
export function parseFrequencyInput(raw) {
  let s = String(raw ?? "").trim().replace(/\s+/g, "");
  if (!s) return { error: "Frequenz fehlt" };

  let unit = "auto";
  if (/mhz$/i.test(s)) {
    unit = "mhz";
    s = s.slice(0, -3);
  } else if (/khz$/i.test(s)) {
    unit = "khz";
    s = s.slice(0, -3);
  } else if (/hz$/i.test(s)) {
    unit = "hz";
    s = s.slice(0, -2);
  }

  let hz;
  const grouped = s.match(/^(\d{1,3})\.(\d{3})\.(\d{1,3})$/);
  if (unit === "auto" && grouped) {
    hz = Number(grouped[1]) * 1_000_000 + Number(grouped[2]) * 1000 + Number(grouped[3].padEnd(3, "0"));
  } else if (unit !== "hz" && s.includes(",")) {
    s = s.replace(/\./g, "").replace(",", ".");
    hz = Number(s) * (unit === "khz" ? 1_000 : 1_000_000);
  } else if (s.includes(".")) {
    hz = Number(s) * (unit === "khz" ? 1_000 : unit === "hz" ? 1 : 1_000_000);
  } else if (/^\d+$/.test(s)) {
    const n = Number(s);
    if (unit === "mhz") hz = n * 1_000_000;
    else if (unit === "khz") hz = n * 1_000;
    else if (unit === "hz") hz = n;
    else if (n >= 1_000_000) hz = n;
    else if (n >= 1_800) hz = n * 1_000;
    else hz = n * 1_000_000;
  } else {
    return { error: "Frequenz nicht erkannt" };
  }

  if (!Number.isFinite(hz)) return { error: "Frequenz nicht erkannt" };
  hz = Math.round(hz);
  if (hz < MIN_HZ || hz > MAX_HZ) return { error: "Nur 30 kHz bis 470 MHz" };
  return { hz };
}

export function frequencyCommand(vfo, hz) {
  const n = Math.round(hz);
  if (n < MIN_HZ || n > MAX_HZ) throw new Error("Frequenz außerhalb 30 kHz … 470 MHz");
  return `${vfo}${String(n).padStart(9, "0")};`;
}

export function memoryChannel(value) {
  const n = Number(String(value ?? "").trim());
  if (!Number.isInteger(n) || n < 1 || n > 117) return null;
  return String(n).padStart(3, "0");
}

/** MW schreibt den Kanal. P7 ist eine einzelne 0; die Anleitung schreibt dort fälschlich 00. */
export function memoryWriteCommand(channel, hz, mode) {
  const n = Math.round(hz);
  if (n < MIN_HZ || n > MAX_HZ) throw new Error("Frequenz außerhalb 30 kHz … 470 MHz");
  const code = String(mode || "").toUpperCase();
  if (!MODE_LABEL[code]) throw new Error("Betriebsart fehlt");
  return `MW${channel}${String(n).padStart(9, "0")}+000000${code}00000;`;
}

export function parseMemoryRead(frame) {
  const m = String(frame)
    .toUpperCase()
    .match(/^MR(\d{3})(\d{9})([+-])(\d{4})(\d)(\d)([0-9A-E])(\d)(\d)(\d{2})(\d);$/);
  if (!m) return null;
  return {
    channel: m[1],
    hz: Number(m[2]),
    clarSign: m[3],
    clarHz: Number(m[4]),
    rxClar: m[5] === "1",
    txClar: m[6] === "1",
    mode: m[7],
    shift: Number(m[11]),
  };
}

export function describeSignal(value) {
  const v = Math.max(0, Math.min(255, Number(value) || 0));
  let label = "S0";
  for (const [stop, name] of S_STOPS) {
    if (v >= stop) label = name;
  }
  return { label, fraction: v / 255, value: v };
}

export function parseInformation(frame) {
  const m = String(frame)
    .toUpperCase()
    .match(/^(IF|OI)(\d{3})(\d{9})([+-])(\d{4})(\d)(\d)([0-9A-E])(\d)(\d)(\d{2})(\d);$/);
  if (!m) return null;
  return {
    kind: m[1],
    memory: Number(m[2]),
    hz: Number(m[3]),
    clarSign: m[4],
    clarHz: Number(m[5]),
    rxClar: m[6] === "1",
    txClar: m[7] === "1",
    mode: m[8],
    vfoStatus: Number(m[9]),
    ctcss: Number(m[10]),
    shift: Number(m[12]),
  };
}

export function parseDigits(frame, op, digits) {
  const m = String(frame)
    .toUpperCase()
    .match(new RegExp(`^${op}(\\d{${digits}});$`));
  return m ? Number(m[1]) : null;
}

export function clampPower(watts) {
  return Math.max(5, Math.min(100, Math.round(Number(watts) || 5)));
}

function delay(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Eine CAT-Sitzung über einen Web-Serial-Port.
 * Befehle laufen nacheinander. Lese-Befehle warten auf die Antwort,
 * Schreib-Befehle gelten nach kurzer Pause als erledigt.
 */
export class CatLink {
  constructor() {
    this.port = null;
    this.reader = null;
    this.writer = null;
    this.buffer = "";
    this.queue = [];
    this.current = null;
    this.pumping = false;
    this.closed = true;
    this.kind = "serial";
    this.stopBits = 2;
    this.lastWriteAt = 0;
    this.encoder = new TextEncoder();
    this.decoder = new TextDecoder();
    this.handlers = { sent: [], frame: [], disconnect: [] };
    this.onPortGone = null;
  }

  get connected() {
    return !this.closed && this.port != null;
  }

  on(name, fn) {
    this.handlers[name].push(fn);
  }

  emit(name, ...args) {
    for (const fn of this.handlers[name]) fn(...args);
  }

  async open(port, baudRate, opts = {}) {
    if (this.shutting) await this.shutting;
    if (!this.closed) await this.release({ silent: true });
    const stopBits = opts.stopBits === 1 ? 1 : 2;
    await port.open({
      baudRate: Number(baudRate),
      dataBits: 8,
      parity: "none",
      flowControl: "none",
      stopBits,
    });
    this.stopBits = stopBits;
    this.port = port;
    this.closed = false;
    this.buffer = "";
    this.decoder = new TextDecoder();
    this.writer = port.writable.getWriter();
    this.onPortGone = () => {
      if (!this.closed) this.fail(new Error("USB getrennt"));
    };
    port.addEventListener("disconnect", this.onPortGone);
    this.readDone = this.readLoop();
    await this.setLines({ rts: true, dtr: false });
    await delay(80);
    this.buffer = "";
  }

  /** Menü 033 CAT RTS steht ab Werk auf ENABLE: ohne RTS sendet der FT-991 keine Antwort. */
  async setLines({ rts = false, dtr = false } = {}) {
    if (!this.port?.setSignals) return;
    try {
      await this.port.setSignals({ requestToSend: !!rts, dataTerminalReady: !!dtr });
    } catch {
      /* Der Treiber kennt die Leitungen nicht. */
    }
  }

  /** Halbes Kommando im Funkgerät verwerfen, damit der nächste Befehl nicht an einem Rest klebt. */
  async nudge() {
    if (!this.writer || this.closed) return;
    this.buffer = "";
    try {
      await this.writer.write(this.encoder.encode(";"));
      this.lastWriteAt = performance.now();
      this.emit("sent", ";", { silent: true });
    } catch {
      return;
    }
    await delay(90);
    this.buffer = "";
  }

  async ask(cmd, timeout = 550) {
    try {
      return await this.command(cmd, { expectReply: true, timeout, silent: true });
    } catch {
      return null;
    }
  }

  release(opts) {
    return this.shutdown(null, { silent: true, ...opts });
  }

  async readLoop() {
    let reader;
    try {
      reader = this.port.readable.getReader();
      this.reader = reader;
      while (!this.closed) {
        const { value, done } = await reader.read();
        if (done) break;
        if (!value) continue;
        this.buffer += this.decoder.decode(value, { stream: true });
        this.dispatch();
      }
    } catch (err) {
      if (!this.closed && !this.shutting) this.fail(err instanceof Error ? err : new Error(String(err)));
    } finally {
      try {
        reader?.releaseLock();
      } catch {
        /* bereits frei */
      }
      if (this.reader === reader) this.reader = null;
    }
  }

  command(cmd, opts = {}) {
    const text = String(cmd).trim().toUpperCase();
    const normalized = text.endsWith(";") ? text : `${text};`;
    return new Promise((resolve, reject) => {
      if (this.closed) {
        reject(new Error("Nicht verbunden"));
        return;
      }
      const job = {
        cmd: normalized,
        expectReply: !!opts.expectReply,
        timeout: opts.timeout,
        silent: !!opts.silent,
        resolve,
        reject,
      };
      if (opts.urgent) this.queue.unshift(job);
      else this.queue.push(job);
      this.pump();
    });
  }

  async pump() {
    if (this.pumping) return;
    this.pumping = true;
    try {
      while (this.queue.length && !this.closed) {
        const job = this.queue.shift();
        try {
          job.resolve(await this.execute(job));
        } catch (err) {
          job.reject(err);
        }
      }
    } finally {
      this.pumping = false;
      if (this.queue.length && !this.closed) this.pump();
    }
  }

  async execute(job) {
    const gap = 25 - (performance.now() - this.lastWriteAt);
    if (gap > 0) await delay(gap);
    if (this.closed) throw new Error("Nicht verbunden");

    const result = new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        if (this.current?.job !== job) return;
        this.current = null;
        if (job.expectReply) reject(new Error("Keine Antwort"));
        else resolve(null);
      }, job.timeout ?? (job.expectReply ? 900 : 80));
      this.current = { job, resolve, reject, timer };
    });
    result.catch(() => {});

    try {
      this.emit("sent", job.cmd, { silent: job.silent });
      await this.writer.write(this.encoder.encode(job.cmd));
      this.lastWriteAt = performance.now();
    } catch (err) {
      this.settle(job, null, err instanceof Error ? err : new Error(String(err)));
      this.fail(new Error("Schreiben zum Funkgerät fehlgeschlagen"));
      throw err;
    }
    this.dispatch();
    return result;
  }

  dispatch() {
    if (this.buffer.length > 512 && !this.buffer.includes(";")) this.buffer = this.buffer.slice(-256);
    let index;
    while ((index = this.buffer.indexOf(";")) !== -1) {
      const frame = this.buffer.slice(0, index + 1);
      this.buffer = this.buffer.slice(index + 1);
      this.handleFrame(frame);
    }
  }

  handleFrame(frame) {
    const job = this.current?.job;
    const upper = frame.toUpperCase();
    if (upper === "?;") {
      this.emit("frame", "?;", { silent: false, error: true });
      if (job) this.settle(job, null, new Error("Befehl abgelehnt"));
      return;
    }
    const matches = !!(job && upper.startsWith(job.cmd.slice(0, 2)));
    this.emit("frame", upper, { silent: !!(job && job.silent && matches) });
    if (matches) this.settle(job, upper, null);
  }

  settle(job, value, err) {
    if (this.current?.job !== job) return;
    const pending = this.current;
    clearTimeout(pending.timer);
    this.current = null;
    if (err) pending.reject(err);
    else pending.resolve(value);
  }

  async close() {
    if (this.closed) return;
    try {
      await this.command("TX0;", { expectReply: false, timeout: 150 });
    } catch {
      /* Trennen auch ohne Quittung. */
    }
    await this.shutdown(null);
  }

  fail(err) {
    this.shutdown(err instanceof Error ? err : new Error(String(err)));
  }

  shutdown(err, opts = {}) {
    if (this.shutting) return this.shutting;
    if (this.closed && !this.port) {
      if (!opts.silent && err) this.emit("disconnect", err);
      return Promise.resolve();
    }
    this.shutting = this.finishShutdown(err, opts).finally(() => {
      this.shutting = null;
    });
    return this.shutting;
  }

  async finishShutdown(err, { silent = false } = {}) {
    this.closed = true;
    const reason = err || new Error("getrennt");
    for (const job of this.queue.splice(0)) job.reject(reason);
    if (this.current) {
      clearTimeout(this.current.timer);
      const pending = this.current;
      this.current = null;
      pending.reject(reason);
    }
    const done = this.readDone;
    try {
      await this.reader?.cancel();
    } catch {
      /* bereits zu */
    }
    if (done) await Promise.race([done, delay(400)]);
    try {
      this.writer?.releaseLock();
    } catch {
      /* bereits frei */
    }
    this.writer = null;
    if (this.port && this.onPortGone) this.port.removeEventListener("disconnect", this.onPortGone);
    try {
      await this.port?.close();
    } catch {
      /* bereits zu */
    }
    this.port = null;
    this.readDone = null;
    if (!silent) this.emit("disconnect", err || null);
  }
}

const HAMLIB_HTTP = "http://127.0.0.1:4533";

/**
 * Dieselbe CAT-Sitzung über die lokale Hamlib-Schnittstelle.
 * Der COM-Port gehört dem lokalen Dienst, die Seite und WSJT-X teilen ihn.
 */
export class LocalHamlibLink {
  constructor() {
    this.closed = true;
    this.kind = "hamlib";
    this.stopBits = 2;
    this.com = "";
    this.chain = Promise.resolve();
    this.handlers = { sent: [], frame: [], disconnect: [] };
  }

  get connected() {
    return !this.closed;
  }

  on(name, fn) {
    this.handlers[name].push(fn);
  }

  emit(name, ...args) {
    for (const fn of this.handlers[name]) fn(...args);
  }

  async open(com, baud) {
    const res = await fetch(`${HAMLIB_HTTP}/open`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ port: com, baud: Number(baud) }),
    });
    const text = await res.text();
    if (!res.ok) throw new Error(text || "Hamlib hat den Port nicht geöffnet");
    const data = JSON.parse(text);
    this.com = data.port || com;
    this.closed = false;
  }

  attach(com) {
    this.com = com || "";
    this.closed = false;
  }

  command(cmd, opts = {}) {
    const text = String(cmd).trim().toUpperCase();
    const normalized = text.endsWith(";") ? text : `${text};`;
    const run = this.chain.then(() => this.execute(normalized, opts));
    this.chain = run.catch(() => {});
    return run;
  }

  async execute(cmd, opts) {
    if (this.closed) throw new Error("Nicht verbunden");
    this.emit("sent", cmd, { silent: !!opts.silent });
    const res = await fetch(`${HAMLIB_HTTP}/cat`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ cmd, expectReply: !!opts.expectReply }),
    });
    const text = await res.text();
    if (!res.ok) throw new Error(text || "Hamlib nicht erreichbar");
    const data = JSON.parse(text);
    if (data.error) {
      this.emit("frame", "?;", { silent: false, error: true });
      throw new Error("Befehl abgelehnt");
    }
    if (data.frame) {
      const upper = String(data.frame).toUpperCase();
      this.emit("frame", upper, { silent: !!opts.silent });
      return upper;
    }
    if (opts.expectReply) throw new Error("Keine Antwort");
    return null;
  }

  async close() {
    if (this.closed) return;
    try {
      await this.command("TX0;", { expectReply: false });
    } catch {
      /* Trennen auch ohne Quittung. */
    }
    this.closed = true;
    try {
      await fetch(`${HAMLIB_HTTP}/close`, { method: "POST" });
    } catch {
      /* Dienst schon weg. */
    }
    this.emit("disconnect", null);
  }
}
