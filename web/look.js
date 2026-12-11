const MAHI = new Set(" !\"%&'+,-.0123456789:=?@ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz");

const SWIRLS = [
  [0.05, 0.86, 34, "#ae8625", true], [0.94, 0.84, 42, "#926f34", false],
  [0.96, 0.14, 34, "#ae8625", false], [0.97, 0.40, 32, "#ae8625", true],
  [0.95, 0.62, 28, "#926f34", false], [0.88, 0.28, 26, "#ae8625", true],
  [0.91, 0.52, 24, "#926f34", false], [0.04, 0.08, 22, "#926f34", true],
];

const STARS = [
  [0.08, 0.78, 12, "#f7ef8a"], [0.03, 0.92, 9, "#d2ac47"], [0.90, 0.80, 15, "#f7ef8a"],
  [0.96, 0.92, 10, "#d2ac47"], [0.93, 0.06, 14, "#f7ef8a"], [0.97, 0.24, 9, "#d2ac47"],
  [0.78, 0.035, 10, "#f7ef8a"], [0.96, 0.50, 13, "#f7ef8a"], [0.98, 0.70, 9, "#d2ac47"],
  [0.86, 0.92, 9, "#d2ac47"], [0.70, 0.03, 8, "#f7ef8a"], [0.84, 0.12, 11, "#f7ef8a"],
  [0.89, 0.36, 8, "#d2ac47"], [0.99, 0.58, 10, "#f7ef8a"], [0.82, 0.88, 12, "#f7ef8a"],
  [0.74, 0.94, 7, "#d2ac47"], [0.18, 0.04, 9, "#f7ef8a"], [0.02, 0.18, 8, "#d2ac47"],
  [0.87, 0.68, 10, "#f7ef8a"], [0.93, 0.76, 7, "#d2ac47"], [0.66, 0.06, 7, "#d2ac47"],
  [0.02, 0.52, 8, "#f7ef8a"],
];

let decorCanvas = null;
let decorKey = "";

export function loadLookFont() {
  return document.fonts.load("32px Mahifont").catch(() => {});
}

function family(mahi) {
  return mahi ? "Mahifont, Palatino, Georgia, serif" : "Palatino, Georgia, serif";
}

function runs(text) {
  const parts = [];
  let buf = "";
  let mahi = false;
  for (const ch of String(text)) {
    const ok = MAHI.has(ch);
    if (!buf) {
      buf = ch;
      mahi = ok;
    } else if (ok === mahi) {
      buf += ch;
    } else {
      parts.push([buf, mahi]);
      buf = ch;
      mahi = ok;
    }
  }
  if (buf) parts.push([buf, mahi]);
  return parts;
}

export function measure(ctx, text, size, weight = 500) {
  let width = 0;
  for (const [chunk, mahi] of runs(text)) {
    ctx.font = `${weight} ${size}px ${family(mahi)}`;
    width += ctx.measureText(chunk).width;
  }
  return width;
}

export function fitSize(ctx, text, maxW, size, weight = 600) {
  let use = size;
  while (use > 10 && measure(ctx, text, use, weight) > maxW) use *= 0.9;
  return use;
}

export function drawText(ctx, text, x, y, size, color, opts = {}) {
  const weight = opts.weight || 500;
  const width = measure(ctx, text, size, weight);
  let cx = x;
  if (opts.align === "center") cx = x - width / 2;
  else if (opts.align === "right") cx = x - width;
  ctx.save();
  ctx.textAlign = "left";
  ctx.textBaseline = opts.baseline || "alphabetic";
  for (const [chunk, mahi] of runs(text)) {
    ctx.font = `${weight} ${size}px ${family(mahi)}`;
    const chunkW = ctx.measureText(chunk).width;
    if (opts.shadow !== false) {
      ctx.fillStyle = "rgba(22, 12, 22, 0.9)";
      ctx.fillText(chunk, cx + 1, y + 1);
    }
    ctx.fillStyle = color;
    ctx.fillText(chunk, cx, y);
    if (weight >= 600) ctx.fillText(chunk, cx + 1, y);
    cx += chunkW;
  }
  ctx.restore();
  return width;
}

function free(x, y, r, blocked) {
  return blocked.every(([a, b, c, d]) => !(x + r >= a && x - r <= c && y + r >= b && y - r <= d));
}

export function star(ctx, cx, cy, r, color) {
  ctx.beginPath();
  for (let i = 0; i < 10; i += 1) {
    const ang = -Math.PI / 2 + i * Math.PI / 5;
    const rad = i % 2 === 0 ? r : r * 0.38;
    const x = cx + rad * Math.cos(ang);
    const y = cy + rad * Math.sin(ang);
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
  ctx.fillStyle = color;
  ctx.fill();
}

function swirl(ctx, cx, cy, r, color, thick, flip) {
  ctx.beginPath();
  const sign = flip ? -1 : 1;
  for (let i = 0; i < 90; i += 1) {
    const t = i / 89;
    const ang = sign * t * 2.25 * Math.PI * 2;
    const rad = r * (0.06 + 0.94 * t);
    const x = cx + rad * Math.cos(ang);
    const y = cy + rad * Math.sin(ang);
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.strokeStyle = color;
  ctx.lineWidth = thick;
  ctx.lineCap = "round";
  ctx.stroke();
}

function rng(seed) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function paintDecor(ctx, W, H, blocked) {
  const s = Math.min(W / 1280, H / 860);
  ctx.fillStyle = "#2d1c2c";
  ctx.fillRect(0, 0, W, H);
  for (const [xf, yf, radius, color, flip] of SWIRLS) {
    const x = xf * W;
    const y = yf * H;
    const rad = Math.max(12, radius * s);
    if (free(x, y, rad + 20, blocked)) swirl(ctx, x, y, rad, color, Math.max(2, 2.4 * s), flip);
  }
  for (const [xf, yf, radius, color] of STARS) {
    const x = xf * W;
    const y = yf * H;
    const rad = Math.max(6, radius * s);
    if (free(x, y, rad + 22, blocked)) star(ctx, x, y, rad, color);
  }
  const random = rng(11);
  for (let i = 0; i < 420; i += 1) {
    const x = random() * W;
    const y = random() * H;
    if (!free(x, y, 8, blocked)) continue;
    ctx.fillStyle = random() > 0.42 ? "#f7ef8a" : "#d2ac47";
    ctx.beginPath();
    ctx.arc(x, y, random() > 0.28 ? 1 : Math.max(1, 1.6 * s), 0, Math.PI * 2);
    ctx.fill();
  }
  for (let i = 0; i < 28; i += 1) {
    const x = random() * W;
    const y = random() * H;
    const rad = Math.max(3, (3.5 + random() * 2.5) * s);
    if (free(x, y, rad + 8, blocked)) star(ctx, x, y, rad, random() > 0.35 ? "#f7ef8a" : "#d2ac47");
  }
}

export function drawDecor(ctx, W, H, blocked) {
  const key = `${W}x${H}|${blocked.map((box) => box.map((n) => Math.round(n)).join(",")).join(";")}`;
  if (!decorCanvas || decorKey !== key) {
    decorCanvas = document.createElement("canvas");
    decorCanvas.width = Math.max(1, W);
    decorCanvas.height = Math.max(1, H);
    paintDecor(decorCanvas.getContext("2d"), decorCanvas.width, decorCanvas.height, blocked);
    decorKey = key;
  }
  ctx.drawImage(decorCanvas, 0, 0);
}

export function goldRing(ctx, cx, cy, radius, thick, live) {
  ctx.beginPath();
  ctx.arc(cx, cy, Math.max(1, radius - thick / 2), 0, Math.PI * 2);
  const gradient = ctx.createConicGradient(-Math.PI / 2, cx, cy);
  if (live) {
    gradient.addColorStop(0, "#ae8625");
    gradient.addColorStop(0.28, "#f7ef8a");
    gradient.addColorStop(0.55, "#d2ac47");
    gradient.addColorStop(0.8, "#edc967");
    gradient.addColorStop(1, "#ae8625");
  } else {
    gradient.addColorStop(0, "#dfbd69");
    gradient.addColorStop(0.5, "#926f34");
    gradient.addColorStop(1, "#dfbd69");
  }
  ctx.strokeStyle = gradient;
  ctx.lineWidth = thick;
  ctx.stroke();
}
