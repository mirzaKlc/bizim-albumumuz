// Açılış animasyonunun çiçekleri. Hepsi 728x806 birimlik alana çizilir; t saniye.
// Yeni çiçek eklemek için: bir çizim fonksiyonu yaz, en alttaki SCENES listesine ekle.

export const clamp = (x) => Math.min(1, Math.max(0, x));
export const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const easeOut = (a, b, x) => 1 - (1 - clamp((x - a) / (b - a))) ** 3;
const mix = (a, b, t) => a + (b - a) * t;

// Yapraklar: [uç x, uç y, yarı genişlik, kıvrım] (çiçek merkezine göre). Arkadakiler önce çizilir.
const FLOWERS = [
  {
    x: 372, y: 268, axis: -1.5, start: 2.5, phase: 0,
    petals: [[-52, -232, 60, 16], [150, -178, 46, 26], [-222, -84, 50, 44], [226, -26, 56, 52], [-136, 78, 52, -34], [100, 128, 50, -30]],
    stamens: [[-34, -128], [4, -146], [38, -124], [62, -92], [-58, -92]],
  },
  {
    x: 236, y: 512, axis: -2.1, start: 2.0, phase: 2,
    petals: [[46, -186, 44, -14], [-178, -82, 60, 40], [164, -112, 46, 34], [-172, 108, 48, -36], [146, 84, 52, -34], [-46, 176, 54, 22]],
    stamens: [[-76, -92], [-46, -116], [-96, -58], [-12, -112], [-88, -22]],
  },
];
const LEAVES = [ // [x0, y0, x1, y1, yarı genişlik, kıvrım, başlangıç]
  [398, 400, 572, 268, 17, 14, 1.7],
  [372, 716, 226, 606, 20, -16, 1.2],
  [432, 690, 592, 474, 17, 20, 1.4],
  [402, 640, 470, 566, 12, 8, 1.6],
  [436, 742, 566, 628, 14, 14, 1.1],
];

function bezier(p, n = 36) {
  const out = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n, u = 1 - t;
    const a = u * u * u, b = 3 * u * u * t, c = 3 * u * t * t, d = t * t * t;
    out.push([a * p[0] + b * p[2] + c * p[4] + d * p[6], a * p[1] + b * p[3] + c * p[5] + d * p[7]]);
  }
  return out;
}

function strokePart(g, pts, k, color, width) {
  if (k <= 0) return;
  const end = k * (pts.length - 1);
  g.beginPath();
  g.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i <= Math.floor(end); i++) g.lineTo(pts[i][0], pts[i][1]);
  const i = Math.floor(end), f = end - i;
  if (f > 0 && pts[i + 1]) g.lineTo(mix(pts[i][0], pts[i + 1][0], f), mix(pts[i][1], pts[i + 1][1], f));
  g.strokeStyle = color;
  g.lineWidth = width;
  g.stroke();
}

// Tabandan uca yaprak: orta çizgi boyunca genişleyip sivrilen şekil
function blade(g, x0, y0, x1, y1, w, bend, paint) {
  const dx = x1 - x0, dy = y1 - y0, len = Math.hypot(dx, dy);
  if (len < 2) return;
  const nx = -dy / len, ny = dx / len;
  const N = 22;
  const at = (s, v) => {
    const off = bend * 4 * s * (1 - s) + v * w * Math.sin(Math.PI * s ** 0.85) ** 0.8;
    return [x0 + dx * s + nx * off, y0 + dy * s + ny * off];
  };
  const line = (v, a = 0, b = 1) => {
    g.beginPath();
    for (let i = 0; i <= N; i++) g[i ? "lineTo" : "moveTo"](...at(mix(a, b, i / N), v));
    g.stroke();
  };
  g.beginPath();
  for (let i = 0; i <= N; i++) g[i ? "lineTo" : "moveTo"](...at(i / N, 1));
  for (let i = N; i >= 0; i--) g.lineTo(...at(i / N, -1));
  g.closePath();
  const grad = g.createLinearGradient(x0, y0, x1, y1);
  for (const [s, c] of paint.fill) grad.addColorStop(s, c);
  g.fillStyle = grad;
  g.fill();
  g.lineWidth = 3;
  g.strokeStyle = paint.vein;
  for (const v of paint.veins) line(v, 0.12, 0.86);
  g.lineWidth = 5;
  g.strokeStyle = paint.mid;
  line(0, 0, 0.8);
  g.lineWidth = paint.rimW;
  g.strokeStyle = paint.rim;
  line(1, 0.1);
  line(-1, 0.1);
}

const PETAL = {
  fill: [[0, "rgba(255,240,226,.98)"], [0.18, "rgba(238,168,198,.94)"], [0.42, "rgba(170,54,110,.88)"], [0.8, "rgba(118,28,74,.84)"], [1, "rgba(180,76,134,.9)"]],
  vein: "rgba(255,160,212,.3)", veins: [-0.72, -0.45, -0.22, 0.22, 0.45, 0.72],
  mid: "rgba(255,196,226,.45)", rim: "rgba(250,224,250,.95)", rimW: 5,
};
const LEAF = {
  fill: [[0, "rgba(150,170,100,.9)"], [0.5, "rgba(58,122,62,.85)"], [1, "rgba(96,170,92,.9)"]],
  vein: "rgba(170,220,140,.25)", veins: [-0.5, 0.5],
  mid: "rgba(196,232,160,.5)", rim: "rgba(150,205,130,.7)", rimW: 3,
};

function drawFlower(g, f, t) {
  const grow = smooth(f.start - 0.4, f.start + 0.5, t);
  if (grow <= 0) return;
  const sway = Math.sin(t * 0.9 + f.phase) * 0.02;
  f.petals.forEach(([px, py, w, bend], i) => {
    const s = f.start + i * 0.13;
    const open = easeOut(s, s + 2.2, t);
    const target = Math.atan2(py, px);
    let diff = target - f.axis;
    diff = Math.atan2(Math.sin(diff), Math.cos(diff));
    const ang = f.axis + diff * open + sway + Math.sin(t * 1.3 + i * 1.7 + f.phase) * 0.012 * open;
    const len = mix(130 * grow, Math.hypot(px, py), open);
    blade(g, f.x, f.y, f.x + Math.cos(ang) * len, f.y + Math.sin(ang) * len, mix(18 * grow, w, open), bend * open, PETAL);
  });
  const glow = easeOut(f.start + 0.8, f.start + 2.4, t);
  if (glow <= 0) return;
  const r = 62 * glow;
  const throat = g.createRadialGradient(f.x, f.y, 0, f.x, f.y, r);
  throat.addColorStop(0, "rgba(255,240,222,.75)");
  throat.addColorStop(1, "rgba(255,214,224,0)");
  g.fillStyle = throat;
  g.fillRect(f.x - r, f.y - r, r * 2, r * 2);
  f.stamens.forEach(([sx, sy], i) => {
    const x = f.x + (sx + Math.sin(t * 1.1 + i) * 3) * glow, y = f.y + sy * glow;
    g.beginPath();
    g.moveTo(f.x, f.y);
    g.quadraticCurveTo(f.x + sx * 0.3, f.y + sy * 0.7, x, y);
    g.strokeStyle = "rgba(224,240,200,.9)";
    g.lineWidth = 5;
    g.stroke();
    g.beginPath();
    g.ellipse(x, y, 13 * glow, 5.5 * glow, Math.atan2(sy, sx) + 1.1, 0, Math.PI * 2);
    g.fillStyle = "#d9772e";
    g.fill();
  });
}

function drawLilies(g, t, bottom) {
  g.lineCap = g.lineJoin = "round";
  // ince otlar
  for (let i = 0; i < 16; i++) {
    const side = i % 2 ? 1 : -1, k = (i + 1) / 16;
    const pts = bezier([412 + side * 8, bottom, 410 + side * 14, 740, 410 + side * (40 + 90 * k), 690 - 60 * k, 410 + side * (60 + 170 * k) + Math.sin(t + i) * 5, 640 - ((i * 73) % 210)], 24);
    strokePart(g, pts, easeOut(0.5 + k * 0.8, 2.8 + k, t), "rgba(196,150,120,.26)", 3);
  }
  // saplar aşağıdan yukarı yanar
  const stems = [
    [[414, bottom, 412, 700, 398, 520, FLOWERS[0].x, FLOWERS[0].y], 0.1, 2.1, 22],
    [[408, bottom, 400, 700, 320, 640, FLOWERS[1].x, FLOWERS[1].y], 0.2, 1.7, 18],
    [[422, bottom, 430, 760, 452, 690, 462, 588], 0.3, 1.9, 17],
  ];
  for (const [p, a, b, w] of stems) {
    const pts = bezier(p), k = smooth(a, b, t);
    const grad = g.createLinearGradient(0, 820, 0, 300);
    grad.addColorStop(0, "#d3cf9a");
    grad.addColorStop(0.35, "#8fae69");
    grad.addColorStop(1, "#4f8f4c");
    strokePart(g, pts, k, grad, w);
    strokePart(g, pts, k, "rgba(236,246,200,.5)", 5);
    if (k > 0 && k < 1) { // büyüyen ucun ışığı
      const [x, y] = pts[Math.round(k * (pts.length - 1))];
      g.fillStyle = "rgba(255,252,220,.9)";
      g.beginPath();
      g.arc(x, y, w * 0.6, 0, Math.PI * 2);
      g.fill();
    }
  }
  for (const [x0, y0, x1, y1, w, bend, s] of LEAVES) {
    const k = easeOut(s, s + 1.8, t);
    if (k > 0) blade(g, x0, y0, mix(x0, x1, k), mix(y0, y1, k) + Math.sin(t + x0) * 3 * k, w * k, bend * k, LEAF);
  }
  // tomurcuk
  const b = easeOut(1.9, 4.4, t);
  if (b > 0) {
    const tx = 462 + 76 * b + Math.sin(t * 0.8) * 4, ty = 592 - 226 * b;
    blade(g, 462, 592, tx - 18 * b, ty + 16, 40 * b, -14 * b, PETAL);
    blade(g, 462, 592, tx + 14 * b, ty + 20, 40 * b, 16 * b, PETAL);
    blade(g, 462, 592, tx, ty, 30 * b, 2, PETAL);
  }
  drawFlower(g, FLOWERS[0], t);
  drawFlower(g, FLOWERS[1], t);
}


// ---------------- buketler ----------------
const KX = 364, KY = 612; // kurdele düğümü
const TAU = Math.PI * 2;

function poly(g, pts) {
  g.beginPath();
  pts.forEach(([x, y], i) => g[i ? "lineTo" : "moveTo"](x, y));
  g.closePath();
}

// Düğümden açılan kâğıt; k: 0 kapalı, 1 açık
function paper(g, pts, k, [inner, outer, line], folds) {
  if (k <= 0) return;
  const p = pts.map(([x, y]) => [mix(KX, x, k), mix(KY, y, k)]);
  poly(g, p);
  const grad = g.createRadialGradient(KX, KY, 10, KX, KY, 480);
  grad.addColorStop(0, inner);
  grad.addColorStop(1, outer);
  g.fillStyle = grad;
  g.fill();
  g.strokeStyle = line;
  g.lineWidth = 4;
  g.stroke();
  g.globalAlpha *= 0.45;
  g.lineWidth = 3;
  for (const [i, f] of folds) {
    const a = p[i], b = p[i + 1];
    g.beginPath();
    g.moveTo(KX, KY);
    g.lineTo(mix(a[0], b[0], f), mix(a[1], b[1], f));
    g.stroke();
  }
  g.globalAlpha /= 0.45;
}
const BACK = [[KX, KY], [116, 316], [124, 208], [226, 232], [296, 142], [388, 190], [490, 132], [526, 222], [616, 206], [614, 304]];
const BACK_FOLDS = [2, 3, 4, 5, 6, 7, 8].map((i) => [i, 0]);
const LEFT = [[KX - 8, KY + 6], [100, 326], [226, 366], [392, 530]];
const RIGHT = [[KX + 8, KY + 6], [342, 524], [496, 360], [630, 312]];
const SKIRT = [[KX, KY - 8], [268, 768], [318, 750], [362, 778], [410, 752], [464, 764]];

function ribbon(g, t, [dark, light, wide = 19], start = 3.4) {
  const k = easeOut(start, start + 1.2, t);
  if (k <= 0) return;
  const w = Math.sin(t * 1.1) * 5;
  const tails = [
    [KX, KY, KX - 20, KY + 60, KX - 80, KY + 80, KX - 62 + w, KY + 176],
    [KX, KY, KX + 24, KY + 50, KX + 40, KY + 110, KX + 88 + w, KY + 164],
  ];
  for (const p of tails) {
    const pts = bezier(p, 20);
    strokePart(g, pts, k, dark, wide);
    strokePart(g, pts, k, light, 6);
  }
  for (const d of [-1, 1]) {
    g.beginPath();
    g.moveTo(KX, KY);
    g.bezierCurveTo(KX + d * 40 * k, KY - 70 * k, KX + d * 122 * k, KY - 62 * k, KX + d * 108 * k, KY - 8 * k);
    g.bezierCurveTo(KX + d * 100 * k, KY + 40 * k, KX + d * 40 * k, KY + 26 * k, KX, KY);
    g.fillStyle = dark;
    g.fill();
    g.strokeStyle = light;
    g.lineWidth = 5;
    g.stroke();
    g.beginPath();
    g.moveTo(KX, KY);
    g.quadraticCurveTo(KX + d * 40 * k, KY - 26 * k, KX + d * 78 * k, KY - 20 * k);
    g.stroke();
  }
  g.fillStyle = light;
  g.beginPath();
  g.ellipse(KX, KY, 15 * k, 17 * k, 0, 0, TAU);
  g.fill();
}

const STEM = ["#5f8f4a", "rgba(200,226,150,.5)"];
function bouquetStems(g, heads, t) {
  heads.forEach(([x, y], i) => {
    const end = KX - (x - KX) * 0.22;
    const pts = bezier([end, 772 - ((i * 37) % 30), KX, KY + 40, KX + (x - KX) * 0.3, KY - 90, x, y], 24);
    const k = smooth(0.1 + i * 0.05, 1.9 + i * 0.05, t);
    strokePart(g, pts, k, STEM[0], 11);
    strokePart(g, pts, k, STEM[1], 4);
  });
}

function fillers(g, t, list) {
  for (const [x, y, x1, y1, w] of list) {
    const k = easeOut(1.6, 3.4, t);
    if (k > 0) blade(g, x, y, mix(x, x1, k), mix(y, y1, k) + Math.sin(t + x) * 3, w * k, 10 * k, LEAF);
  }
}
const GREENS = [[250, 330, 112, 236, 20], [300, 250, 208, 120, 18], [420, 240, 520, 112, 18], [480, 330, 622, 232, 20], [364, 240, 366, 84, 17]];

// Buket: arka kâğıt, saplar, başlar, ön kâğıt, kurdele
function bouquet(g, t, { heads, head, wrap, bow, greens = GREENS, start = 1.9 }) {
  g.lineCap = g.lineJoin = "round";
  const open = easeOut(1, 2.8, t);
  if (wrap) paper(g, BACK, open, wrap.back, BACK_FOLDS);
  bouquetStems(g, heads, t);
  fillers(g, t, greens);
  heads.forEach(([x, y, r], i) => {
    const s = start + i * 0.17;
    const k = easeOut(s, s + 2, t);
    if (k <= 0) return;
    g.save();
    g.translate(x + Math.sin(t * 0.9 + i) * 2.5, y + Math.cos(t * 0.8 + i * 2) * 2);
    g.rotate((x - KX) * 0.0016 + Math.sin(t * 0.8 + i * 1.3) * 0.025);
    // alttaki çiçeklerden ayıran gölge
    const shade = g.createRadialGradient(0, 0, r * 0.5, 0, 0, r * 1.25);
    shade.addColorStop(0, `rgba(10,4,4,${0.75 * k})`);
    shade.addColorStop(1, "rgba(10,4,4,0)");
    g.fillStyle = shade;
    g.fillRect(-r * 1.25, -r * 1.25, r * 2.5, r * 2.5);
    head(g, r, k, i, t);
    g.restore();
  });
  if (wrap) {
    paper(g, SKIRT, open, wrap.front, [[1, 0.5], [2, 0.5], [3, 0.5], [4, 0.5]]);
    paper(g, RIGHT, open, wrap.front, [[2, 0.25], [2, 0.6], [1, 0.6]]);
    paper(g, LEFT, open, wrap.front, [[1, 0.35], [1, 0.75], [2, 0.4]]);
  }
  ribbon(g, t, bow);
}

// ---- lale ----
const tulip = (a, b, c) => ({
  fill: [[0, "#f6e2b4"], [0.22, a], [0.65, b], [1, c]],
  vein: "rgba(255,214,206,.28)", veins: [-0.5, 0.5], mid: "rgba(255,222,212,.35)", rim: "rgba(255,212,202,.7)", rimW: 3,
});
const TULIPS = [tulip("#ee8f86", "#cf4a55", "#f0a39a"), tulip("#f3a9a0", "#dc6a72", "#f8c4b8")];
function tulipHead(g, r, k, i) {
  const p = TULIPS[i % 2], h = r * (0.45 + 0.55 * k), o = 0.35 + 0.65 * k;
  blade(g, 0, h, -0.3 * r * o, -h, 0.4 * r * o, 0, p);
  blade(g, 0, h, 0.3 * r * o, -h, 0.4 * r * o, 0, p);
  blade(g, 0, h, -0.62 * r * o, -0.8 * h, 0.4 * r * o, 0.2 * r * o, p);
  blade(g, 0, h, 0.62 * r * o, -0.8 * h, 0.4 * r * o, -0.2 * r * o, p);
  blade(g, 0, h * 1.04, 0, -0.78 * h, 0.52 * r * o, 0, p);
}

// ---- ayçiçeği ----
function rays(g, n, len, w, fill, rim, off) {
  for (let j = 0; j < n; j++) {
    const a = (j / n) * TAU + off, l = len * (0.94 + 0.08 * Math.sin(j * 5 + off));
    const c = Math.cos(a), s = Math.sin(a), b = l * 0.6;
    g.beginPath();
    g.moveTo(0, 0);
    g.quadraticCurveTo(c * b - s * w, s * b + c * w, c * l, s * l);
    g.quadraticCurveTo(c * b + s * w, s * b - c * w, 0, 0);
    g.fillStyle = fill;
    g.fill();
    g.strokeStyle = rim;
    g.lineWidth = 2.5;
    g.stroke();
  }
}
function sunflowerHead(g, r, k, i, t) {
  g.scale(1, 0.9);
  const len = r * (0.4 + 0.6 * k);
  rays(g, 15, len, r * 0.24, "#8f4c0a", "#c67c1c", i);
  rays(g, 15, len * 0.86, r * 0.22, "#e29a14", "#ffd45e", i + 0.21);
  const d = r * 0.43 * (0.5 + 0.5 * k);
  const grad = g.createRadialGradient(0, 0, 0, 0, 0, d);
  grad.addColorStop(0, "#5a3a16");
  grad.addColorStop(0.45, "#24110a");
  grad.addColorStop(1, "#6b3b14");
  g.fillStyle = grad;
  g.beginPath();
  g.arc(0, 0, d, 0, TAU);
  g.fill();
  for (let j = 2; j < 60; j++) {
    const q = Math.sqrt(j / 60), a = j * 2.39996;
    g.fillStyle = q > 0.72 ? "#c98a34" : "#7d4c1e";
    g.globalAlpha = 0.6 + 0.4 * Math.sin(t * 1.5 + j);
    g.fillRect(Math.cos(a) * q * d - 2, Math.sin(a) * q * d - 2, 4, 4);
  }
  g.globalAlpha = 1;
}

// ---- gül ----
const ROSES = [
  [["#7d0f1c", "#a3182a", "#b92033", "#92131f", "#6a0a15"], "rgba(255,138,130,.85)"],
  [["#a87c54", "#c29a6e", "#d2ae80", "#b98a5a", "#935f38"], "rgba(255,236,204,.85)"],
];
function roseHead(g, r, k, i, t, [shades, rim] = ROSES[[0, 1, 1, 0, 0, 0, 1][i % 7]]) {
  const size = r * (0.4 + 0.6 * k);
  g.strokeStyle = rim;
  shades.forEach((c, ring) => {
    const q = [1, 0.8, 0.6, 0.42, 0.26][ring], n = ring < 3 ? 5 : 3;
    // iç halkalar önce, dış yapraklar açıldıkça yerine oturur
    const spread = ring < 2 ? k : 1;
    for (let j = 0; j < n; j++) {
      const a = (j / n) * TAU + ring * 0.7 + i + (1 - k) * 1.2;
      g.beginPath();
      g.ellipse(Math.cos(a) * size * q * 0.46 * spread, Math.sin(a) * size * q * 0.42 * spread, size * q * 0.5, size * q * 0.58, a, 0, TAU);
      g.fillStyle = c;
      g.fill();
      g.lineWidth = ring < 2 ? 4 : 3;
      g.beginPath();
      g.ellipse(Math.cos(a) * size * q * 0.46 * spread, Math.sin(a) * size * q * 0.42 * spread, size * q * 0.5, size * q * 0.58, a, -1.25, 1.25);
      g.stroke();
    }
  });
  g.beginPath();
  for (let j = 0; j <= 26; j++) {
    const a = j * 0.42 + i, q = (j / 26) * size * 0.2;
    g[j ? "lineTo" : "moveTo"](Math.cos(a) * q, Math.sin(a) * q);
  }
  g.lineWidth = 3;
  g.stroke();
}

// ---- lavanta ----
const SPIKES = Array.from({ length: 31 }, (_, i) => {
  const n = (i * 11) % 31; // sırayla değil, karışık dizilsin
  const u = n / 30 - 0.5, j = Math.sin(i * 12.9) * 0.5;
  return { a: -Math.PI / 2 + u * 1.32 + j * 0.05, len: 472 - Math.abs(u) * 90 - (i % 3) * 42 + j * 24, s: 0.2 + (i % 7) * 0.12, c: i % 3 };
});
const VIOLET = [["#4a3fc4", "#8d83ff"], ["#5a48d6", "#a79bff"], ["#6f55d8", "#c3b2ff"]];
function drawLavender(g, t) {
  g.lineCap = g.lineJoin = "round";
  const open = easeOut(1, 2.8, t);
  paper(g, BACK, open, ["rgba(60,66,170,.5)", "rgba(70,78,190,.22)", "rgba(150,160,255,.6)"], BACK_FOLDS);
  SPIKES.forEach((p, i) => {
    const k = smooth(p.s, p.s + 2.2, t);
    if (k <= 0) return;
    const a = p.a + Math.sin(t * 0.8 + i * 0.6) * 0.012, c = Math.cos(a), s = Math.sin(a), L = p.len;
    strokePart(g, [[KX - c * 160, KY - s * 160], [KX, KY], [KX + c * L, KY + s * L]], k, "rgba(92,124,150,.85)", 5);
    const bloom = easeOut(1.8 + p.s, 4.6 + p.s, t);
    const [dark, light] = VIOLET[p.c];
    for (const [color, shift, size] of [[dark, 0, 9], [light, -2.5, 4.5]]) {
      g.beginPath();
      for (let j = 0; j < 15 * bloom; j++) {
        const q = j / 14, d = L * 0.62 + q * L * 0.38, w = (1 - q * 0.65) * 10;
        for (const side of [-1, 1]) {
          const x = KX + c * d - s * w * side + shift, y = KY + s * d + c * w * side + shift;
          g.moveTo(x + size, y);
          g.arc(x, y, size * (1 - q * 0.4), 0, TAU);
        }
      }
      g.fillStyle = color;
      g.fill();
    }
  });
  const front = ["rgba(84,92,214,.92)", "rgba(66,74,190,.62)", "rgba(176,184,255,.9)"];
  paper(g, RIGHT, open, front, [[2, 0.25], [2, 0.6], [1, 0.6]]);
  paper(g, LEFT, open, front, [[1, 0.35], [1, 0.75], [2, 0.4]]);
  ribbon(g, t, ["#5058d8", "#c2c8ff"]);
}

// ---- papatya ----
function daisyHead(g, r, k, i) {
  g.scale(1, 0.84 + 0.1 * Math.sin(i * 2.3));
  const len = r * (0.3 + 0.7 * k);
  rays(g, 11, len, r * 0.36, "#8a8475", "#4a453b", i);
  rays(g, 11, len * 0.95, r * 0.34, "#e2ddcf", "#6f695b", i + 0.285);
  const d = r * 0.27 * (0.5 + 0.5 * k);
  const grad = g.createRadialGradient(-d * 0.3, -d * 0.3, 0, 0, 0, d);
  grad.addColorStop(0, "#ffc83a");
  grad.addColorStop(0.6, "#e08a14");
  grad.addColorStop(1, "#8a4708");
  g.fillStyle = grad;
  g.beginPath();
  g.arc(0, 0, d, 0, TAU);
  g.fill();
}
const DAISIES = [[284, 150], [440, 122], [192, 252], [538, 236], [366, 226], [276, 330], [464, 326], [202, 404], [540, 400], [370, 408]].map((p, i) => [...p, i === 9 ? 100 : 88]);
const DAISY_GREENS = [[340, 560, 230, 486, 17], [390, 560, 500, 480, 17], [350, 520, 300, 440, 15], [380, 700, 440, 660, 11]];

// ---- şakayık: katmerli çiçekler ve çevresinde dolanan ışıklı teller ----
const PEONY = ["#6e2349", "#a04372", "#cf7a9f", "#b34a7a", "#8c2a55", "#661a38"];
const PEONIES = [
  { x: 424, y: 176, r: 122, s: 2.6 }, { x: 222, y: 320, r: 128, s: 1.9 }, { x: 486, y: 424, r: 138, s: 2.2 },
];
function peonyHead(g, r, k, i) {
  const size = r * (0.35 + 0.65 * k);
  PEONY.forEach((c, ring) => {
    const q = 1 - ring * 0.155, n = 9 - ring;
    for (let j = 0; j < n; j++) {
      const a = (j / n) * TAU + ring * 0.9 + i + (1 - k) * 1.5;
      const wob = 1 + 0.12 * Math.sin(j * 4.1 + ring * 2 + i);
      const x = Math.cos(a) * size * q * 0.64 * wob * mix(0.5, 1, k), y = Math.sin(a) * size * q * 0.56 * wob * mix(0.5, 1, k);
      const rx = size * q * 0.33, ry = size * q * 0.42;
      g.beginPath();
      g.ellipse(x, y, rx, ry, a, 0, TAU);
      g.fillStyle = c;
      g.fill();
      g.beginPath();
      g.ellipse(x, y, rx, ry, a, -1.3, 1.3);
      g.strokeStyle = ring < 4 ? "rgba(255,216,232,.75)" : "rgba(255,186,150,.8)";
      g.lineWidth = ring < 2 ? 4 : 3;
      g.stroke();
    }
  });
  g.fillStyle = "#f0b060";
  for (let j = 0; j < 12; j++) {
    const a = j * 2.4, q = Math.sqrt(j / 12) * size * 0.13;
    g.fillRect(Math.cos(a) * q - 2.5, Math.sin(a) * q - 2.5, 5, 5);
  }
}
function drawPeonies(g, t, bottom) {
  g.lineCap = g.lineJoin = "round";
  PEONIES.forEach(({ x, y }, i) => {
    const pts = bezier([350 + i * 5, bottom, 352, 760, 372, 610, x, y]);
    const k = smooth(0.1 + i * 0.15, 2.1 + i * 0.15, t);
    strokePart(g, pts, k, "#5c7a4a", 17);
    strokePart(g, pts, k, "rgba(226,170,170,.5)", 5);
  });
  const l = easeOut(1.3, 3.3, t);
  if (l > 0) {
    for (const [x, y, x1, y1, w, b] of [[356, 720, 196, 566, 28, 22], [360, 690, 536, 612, 26, -20], [356, 640, 262, 500, 20, 14]]) {
      blade(g, x, y, mix(x, x1, l), mix(y, y1, l) + Math.sin(t + x) * 3, w * l, b * l, LEAF);
    }
  }
  PEONIES.forEach(({ x, y, r, s }, i) => {
    const k = easeOut(s, s + 2.6, t);
    if (k <= 0) return;
    g.save();
    g.translate(x, y + Math.sin(t * 0.9 + i) * 3);
    g.rotate(Math.sin(t * 0.7 + i * 2) * 0.03);
    peonyHead(g, r, k, i);
    g.restore();
    for (let j = 0; j < 11; j++) {
      const a0 = j * 2.39996 + i, dir = j % 2 ? 1 : -1, pts = [];
      for (let n = 0; n <= 34; n++) {
        const u = n / 34, a = a0 + dir * (u * 1.5 + 0.55 * Math.sin(u * 5)) + t * 0.06;
        // uçları içe kıvrılan tel
        const R = r * (0.75 + (0.62 + 0.3 * Math.sin(j * 3)) * Math.sin(u * 3) + 0.16 * Math.sin(u * 9 + j * 2 + t * 0.8));
        pts.push([x + Math.cos(a) * R, y + Math.sin(a) * R * 0.92]);
      }
      const w = easeOut(s + 0.5 + j * 0.09, s + 3 + j * 0.09, t);
      strokePart(g, pts, w, j % 3 ? "rgba(244,150,192,.5)" : "rgba(255,226,240,.7)", j % 3 ? 4 : 3);
    }
  });
}

// ---- kalp: iç içe akan ışık şeritleri ----
const HX = 364, HY = 384;
function heartPoint(u, size, out) {
  const a = u * Math.PI; // 0: üst girinti, 1: alt uç
  const x = 16 * Math.sin(a) ** 3;
  const y = 13 * Math.cos(a) - 5 * Math.cos(2 * a) - 2 * Math.cos(3 * a) - Math.cos(4 * a);
  const f = size + out / 16;
  return [x * f, -y * f];
}
const STRANDS = [
  ["rgba(140,16,74,.55)", 34], ["rgba(190,30,104,.5)", 24], ["rgba(226,52,132,.6)", 14], ["rgba(240,96,164,.7)", 9],
  ["rgba(255,150,200,.8)", 6], ["rgba(255,206,230,.85)", 4], ["rgba(255,236,246,.95)", 3], ["rgba(236,70,146,.75)", 7],
];
function drawHeart(g, t) {
  g.lineCap = g.lineJoin = "round";
  const p = (t * 1.05) % 1, on = smooth(3.6, 4.4, t); // çift vuruşlu kalp atışı
  const beat = 1 + on * (0.045 * Math.exp(-(((p - 0.12) / 0.07) ** 2)) + 0.03 * Math.exp(-(((p - 0.34) / 0.08) ** 2)));
  g.save();
  g.translate(HX, HY);
  g.scale(beat, beat);
  const aura = g.createRadialGradient(0, 0, 20, 0, 0, 340);
  aura.addColorStop(0, `rgba(170,16,84,${0.42 * smooth(1.5, 4, t)})`);
  aura.addColorStop(1, "rgba(120,8,60,0)");
  g.fillStyle = aura;
  g.fillRect(-340, -340, 680, 680);
  for (const side of [-1, 1]) {
    STRANDS.forEach(([color, w], i) => {
      const pts = [];
      for (let n = 0; n <= 60; n++) {
        const u = n / 60;
        const wave = 40 * Math.sin(u * 6.5 + i * 1.35 + side * 0.5 + t * 0.7) * Math.sin(Math.PI * u) ** 0.6;
        const [x, y] = heartPoint(u, 18, wave);
        pts.push([side * x, y]);
      }
      strokePart(g, pts, smooth(0.1 + i * 0.12, 2.5 + i * 0.12, t), color, w);
    });
    // üst girintiden içeri kıvrılan sarmallar
    for (let i = 0; i < 4; i++) {
      const pts = [];
      for (let n = 0; n <= 44; n++) {
        const u = n / 44, a = Math.PI * (1.02 - u * (2.5 + i * 0.12)) + Math.sin(t * 0.6 + i) * 0.05;
        const R = (112 - i * 9) * (1 - u * 0.78);
        pts.push([side * (118 + i * 3 - Math.cos(a + Math.PI) * -R), -118 - Math.sin(a) * R]);
      }
      const k = smooth(1.5 + i * 0.16, 3.6 + i * 0.16, t);
      strokePart(g, pts, k, ["rgba(196,32,108,.6)", "rgba(240,90,160,.75)", "rgba(255,170,212,.85)", "rgba(255,232,244,.9)"][i], [18, 9, 5, 3][i]);
    }
    // şeritte dolaşan ışık
    const u = (t * 0.22 + (side > 0 ? 0.5 : 0)) % 1, [lx, ly] = heartPoint(u, 18, 0);
    g.fillStyle = `rgba(255,244,250,${0.9 * on * Math.sin(Math.PI * u)})`;
    g.beginPath();
    g.arc(side * lx, ly, 9, 0, TAU);
    g.fill();
  }
  g.restore();
}

// ---- pembe gül buketi: tül, okaliptüs, etiket ve mesaj ----
export const TAG_TEXT = "senin için";
export const MESSAGE = "Sonsuza dek seninim ♥";
const PINK = [["#a63c6e", "#c44a84", "#d23a7a", "#cf2062", "#b00d44"], "rgba(255,196,222,.8)"];
const PINKS = [[364, 142, 84], [236, 196, 92], [494, 192, 92], [172, 318, 90], [556, 318, 90], [366, 268, 122], [276, 408, 84], [460, 408, 84]];
const TAG = { x: 540, y: 700, w: 118, h: 50, a: 0.36 };
function tagSwing(t) { return TAG.a + Math.sin(t * 1.3) * 0.05; }
function drawPinkBouquet(g, t) {
  g.lineCap = g.lineJoin = "round";
  const open = easeOut(0.8, 2.8, t);
  bouquetStems(g, PINKS, t);
  for (let i = 0; i < 46; i++) { // okaliptüs yaprakları
    const k = easeOut(1 + (i % 9) * 0.14, 2.6 + (i % 9) * 0.14, t);
    if (k <= 0) continue;
    const a = (i / 46) * TAU, R = 226 + ((i * 47) % 40);
    const x = mix(KX, KX + Math.cos(a) * R, k), y = mix(KY, 296 + Math.sin(a) * R * 0.86, k) + Math.sin(t + i) * 2;
    g.beginPath();
    g.ellipse(x, y, 17 * k, 14 * k, a, 0, TAU);
    g.fillStyle = i % 2 ? "#17553c" : "#22704f";
    g.fill();
    g.strokeStyle = "rgba(96,190,146,.6)";
    g.lineWidth = 3;
    g.stroke();
  }
  PINKS.forEach(([x, y, r], i) => {
    const s = 1.8 + ((i * 3) % 8) * 0.24, k = easeOut(s, s + 2.2, t);
    if (k <= 0) return;
    g.save();
    g.translate(x + Math.sin(t * 0.9 + i) * 2.5, y);
    g.rotate((x - KX) * 0.0014);
    g.scale(1, 0.78);
    roseHead(g, r, k, i, t, PINK);
    g.restore();
  });
  if (open > 0) { // tül
    const veil = g.createRadialGradient(KX, KY, 0, KX, KY, 280);
    veil.addColorStop(0, "rgba(240,228,230,.95)");
    veil.addColorStop(0.55, "rgba(196,180,186,.55)");
    veil.addColorStop(1, "rgba(180,160,170,0)");
    for (let i = -13; i <= 13; i++) {
      const x = KX + i * 16.5 * open, y = KY - (150 + Math.abs(i) * 7.5) * open;
      strokePart(g, bezier([KX + i, KY, KX + i * 4, KY - 60, x - i * 4, y + 60, x, y], 14), 1, veil, Math.abs(i) > 11 ? 9 : 4);
      strokePart(g, [[KX + i, KY], [KX + i * 5.6 * open, KY + 158 * open]], 1, i % 2 ? "rgba(150,128,136,.8)" : "rgba(206,190,196,.75)", 6);
    }
  }
  ribbon(g, t, ["#a39a9e", "#fbf4f4", 22], 3.2);
  const k = smooth(4, 4.8, t);
  if (k > 0) {
    g.save();
    g.globalAlpha = k;
    strokePart(g, [[KX + 8, KY + 6], [TAG.x - 52, TAG.y - 20]], 1, "rgba(236,214,222,.8)", 3);
    g.translate(TAG.x, TAG.y);
    g.rotate(tagSwing(t));
    g.fillStyle = "#24101a";
    g.strokeStyle = "#f3dbe5";
    g.lineWidth = 4;
    g.fillRect(-TAG.w / 2, -TAG.h / 2, TAG.w, TAG.h);
    g.strokeRect(-TAG.w / 2, -TAG.h / 2, TAG.w, TAG.h);
    g.restore();
  }
}
// Yazılar noktalara bölünmesin diye büyük tuvale, aynı koordinatlarla ayrıca yazılır
function pinkText(c, t) {
  c.textAlign = "center";
  c.textBaseline = "middle";
  c.fillStyle = "#ffe3ee";
  c.save();
  c.globalAlpha = smooth(4.3, 5.1, t);
  c.translate(TAG.x, TAG.y);
  c.rotate(tagSwing(t));
  c.font = '700 17px "Courier Prime", "Courier New", monospace';
  c.fillText(TAG_TEXT, 0, 1);
  c.restore();
  c.globalAlpha = 1;
  c.font = '400 25px "Courier Prime", "Courier New", monospace';
  c.fillText([...MESSAGE].slice(0, Math.floor(MESSAGE.length * clamp((t - 5) / 1.6))).join(""), KX, 836);
}

const TEN = [[250, 212], [364, 172], [478, 208], [186, 300], [306, 284], [424, 280], [540, 294], [256, 380], [366, 372], [470, 376]].map((p) => [...p, 66]);
const SEVEN = [[272, 200], [440, 186], [178, 306], [548, 296], [360, 286], [274, 392], [452, 388]];

// smoke: duman rengi, spark: pırıltı rengi, fall: düşen yaprak rengi (yoksa düşmez), dot: nokta boyu, dx: ortalama payı,
// fit: ekrana sığacak yükseklik, text: noktasız yazılar
export const SCENES = {
  zambak: { smoke: [156, 74, 98], spark: "255,226,242", dot: 4.2, dx: 24, draw: drawLilies },
  lale: {
    smoke: [120, 78, 52], spark: "255,232,214", fall: "#e07a78", dot: 3.4, dx: 0,
    draw: (g, t) => bouquet(g, t, {
      heads: TEN, head: tulipHead, bow: ["#c9606c", "#ffc2c0"],
      wrap: { back: ["#6b4a30", "#a47a52", "rgba(236,204,160,.8)"], front: ["#8a6242", "#c99c6e", "rgba(255,230,190,.9)"] },
    }),
  },
  aycicegi: {
    smoke: [140, 96, 30], spark: "255,236,180", fall: "#eba51c", dot: 3.4, dx: 0,
    draw: (g, t) => bouquet(g, t, {
      heads: SEVEN.map((p) => [...p, 96]), head: sunflowerHead, bow: ["#a8783a", "#ffe2a4"],
      wrap: { back: ["#5c4a2c", "#8d7446", "rgba(226,200,146,.8)"], front: ["#8c7347", "#cdb07a", "rgba(255,240,200,.9)"] },
    }),
  },
  gul: {
    smoke: [140, 40, 34], spark: "255,214,190", fall: "#b92033", dot: 3.4, dx: 0,
    draw: (g, t) => bouquet(g, t, {
      heads: SEVEN.map((p) => [...p, 80]), head: roseHead, bow: ["#b01c28", "#ff8d84"],
      wrap: { back: ["#4a1410", "#7a2a1e", "rgba(214,104,80,.8)"], front: ["#6e2017", "#a8432f", "rgba(246,150,120,.9)"] },
    }),
  },
  lavanta: { smoke: [70, 66, 170], spark: "214,214,255", fall: "#7d72f0", dot: 3.4, dx: 0, draw: drawLavender },
  papatya: {
    smoke: [110, 84, 44], spark: "255,244,214", fall: "#e4dfd0", dot: 3.4, dx: 0,
    draw: (g, t) => bouquet(g, t, { heads: DAISIES, head: daisyHead, greens: DAISY_GREENS, bow: ["#c08a4e", "#ffdca6", 30] }),
  },
  sakayik: { smoke: [150, 62, 100], spark: "255,226,240", fall: "#d583a6", dot: 3.4, dx: 0, draw: drawPeonies },
  kalp: { smoke: [130, 20, 74], spark: "255,214,234", fall: "#e23484", dot: 3.4, dx: 0, draw: drawHeart },
  pembe: { smoke: [120, 16, 62], spark: "255,220,234", fall: "#e0508c", dot: 3.2, dx: 0, fit: 930, draw: drawPinkBouquet, text: pinkText },
};
