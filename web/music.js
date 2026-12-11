const PC = {
  C: 0, "C#": 1, DB: 1, D: 2, "D#": 3, EB: 3, E: 4, F: 5,
  "F#": 6, GB: 6, G: 7, "G#": 8, AB: 8, A: 9, "A#": 10, BB: 10, B: 11,
};

const QUALITY = {
  maj7: "maj7", ma7: "maj7", min7: "min7", m7: "min7", min: "minor",
  m: "minor", maj: "major", 7: "dom7", dim: "dim", sus4: "sus4", sus2: "sus2",
};

const STEPS = {
  maj7: [0, 4, 7, 11], min7: [0, 3, 7, 10], dom7: [0, 4, 7, 10],
  major: [0, 4, 7], minor: [0, 3, 7], dim: [0, 3, 6],
  sus4: [0, 5, 7], sus2: [0, 2, 7],
};

const TIPS = [[8, 6], [12, 10], [16, 14], [20, 18]];

export function midiToHz(midi) {
  return 440 * (2 ** ((midi - 69) / 12));
}

export function parseOne(token) {
  const raw = String(token).trim().replaceAll("♯", "#").replaceAll("♭", "b");
  if (!raw) return null;
  const text = raw[0].toUpperCase() + raw.slice(1);
  const sharp = text.length > 1 && (text[1] === "#" || text[1] === "b");
  const root = sharp ? text.slice(0, 2) : text[0];
  const rest = sharp ? text.slice(2) : text.slice(1);
  const accidental = root.length === 2 ? (root[1] === "b" ? "B" : "#") : "";
  const pc = PC[root[0].toUpperCase() + accidental];
  if (pc === undefined) return null;
  const qualityKey = rest.trim().toLowerCase();
  let quality = "major";
  if (qualityKey) {
    if (!(qualityKey in QUALITY)) return null;
    quality = QUALITY[qualityKey];
  }
  let midi = 48 + pc;
  if (midi < 54) midi += 12;
  if (midi > 70) midi -= 12;
  return { name: text, midi, quality };
}

export function slotValid(text) {
  return !String(text).trim() || parseOne(text) !== null;
}

function fingerFlags(pts, hand) {
  const fingers = TIPS.map(([tip, pip]) => pts[tip].y < pts[pip].y - 0.02);
  const thumb = hand === "Left"
    ? pts[4].x > pts[2].x + 0.025
    : pts[4].x < pts[2].x - 0.025;
  return [thumb, ...fingers];
}

function clamp(n, lo, hi) {
  return Math.min(hi, Math.max(lo, n));
}

export function music(left, right, slots, shown) {
  const silent = { note: "", index: 0, freqs: [], volume: 0, cutoff: 0.4, playing: false };
  if (!left || !shown.length) return silent;
  const pinch = Math.hypot(left[4].x - left[8].x, left[4].y - left[8].y) < 0.055;
  let slot;
  if (pinch && shown.length >= 6) {
    slot = shown[5];
  } else {
    const n = Math.min(fingerFlags(left, "Left").filter(Boolean).length, 5, shown.length);
    if (n <= 0) return silent;
    slot = shown[n - 1];
  }
  const parsed = parseOne(slots[slot]);
  if (!parsed) return silent;
  let octave = 0;
  let volume = 0.55;
  let cutoff = 0.4;
  if (right) {
    const [thumbOut] = fingerFlags(right, "Right");
    octave = thumbOut ? 12 : 0;
    volume = clamp(1.15 - right[0].y, 0.12, 1);
    cutoff = clamp(0.55 - (right[8].x - right[0].x), 0.12, 0.85);
  }
  return {
    note: parsed.name,
    index: slot + 1,
    freqs: STEPS[parsed.quality].map((step) => midiToHz(parsed.midi + octave + step)),
    volume,
    cutoff,
    playing: true,
  };
}

export function chordLine(k, n, name) {
  const left = n >= 6 && k === n - 1 ? "pinch" : (k === 0 ? "1 finger" : `${k + 1} fingers`);
  return `${left} = ${name}`;
}

export function createBoard() {
  const slots = ["Amaj7", "F#m7", "C#m7", "B", "", ""];
  let selected = 0;
  let editing = false;
  let locked = false;
  const extra = [];

  function visible() {
    if (!locked) return [0, 1, 2, 3, 4, 5];
    const filled = slots.flatMap((text, i) => (text.trim() ? [i] : []));
    const shown = [...new Set([...filled, ...extra.filter((i) => !filled.includes(i))])].sort((a, b) => a - b);
    return shown.length ? shown : [0, 1, 2, 3, 4, 5];
  }

  function openNext() {
    const shown = new Set(visible());
    for (let i = 0; i < 6; i += 1) {
      if (!shown.has(i)) {
        extra.push(i);
        return i;
      }
    }
    return null;
  }

  function next() {
    const vis = visible();
    if (vis.includes(selected)) {
      const i = vis.indexOf(selected);
      if (i + 1 < vis.length) selected = vis[i + 1];
      else {
        const added = openNext();
        selected = added === null ? vis[0] : added;
      }
    } else {
      selected = vis[0];
    }
    editing = true;
  }

  return {
    slots,
    get selected() { return selected; },
    get editing() { return editing; },
    visible,
    clickTitle() {
      locked = false;
      editing = true;
      extra.length = 0;
    },
    clickCircle(i) {
      selected = i;
      editing = true;
    },
    handleKey(event) {
      const key = event.key;
      if (key === "q" || key === "Q") return "quit";
      if (key === "Escape") {
        if (editing) {
          editing = false;
          return "edit";
        }
        return "quit";
      }
      if (key === " " || key === "Tab" || key === "ArrowRight") {
        next();
        return "edit";
      }
      if (key === "Enter") {
        editing = false;
        locked = true;
        extra.length = 0;
        const vis = visible();
        if (vis.length && !vis.includes(selected)) selected = vis[0];
        return "edit";
      }
      if (event.metaKey || event.ctrlKey || event.altKey) return "";
      if (key === "Backspace" || key === "Delete") {
        editing = true;
        slots[selected] = slots[selected].slice(0, -1);
        return "edit";
      }
      if (key.length === 1 && key.charCodeAt(0) > 32 && key.charCodeAt(0) < 127) {
        editing = true;
        slots[selected] += key;
        return "edit";
      }
      return "";
    },
  };
}
