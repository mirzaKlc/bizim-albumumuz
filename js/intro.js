// Şifreden sonra oynayan açılış: noktalardan oluşan, ışıldayan çiçekler (çizimler js/flowers.js'te).
// Sahne küçük bir tuvale çizilir (1 piksel = 1 nokta), sonra nokta maskesi ve ışıma ile büyütülür.
import { SCENES, clamp, smooth } from "./flowers.js";

const DURATION = 9;   // saniye
const FADE_MS = 1100; // css/style.css içindeki #intro geçişiyle aynı
const VW = 728, VH = 806; // çizim koordinatları

function drawSmoke(img, t, amount, aspect, [cr, cg, cb]) {
  const { width: w, height: h, data } = img;
  let o = 0;
  for (let j = 0; j < h; j++) {
    const y = (j / h) * 4.2 + t * 0.2;
    for (let i = 0; i < w; i++, o += 4) {
      const x = (i / w) * 7 * aspect;
      const a = x + 0.9 * Math.sin(y * 1.3 + t * 0.21) + 0.4 * Math.sin(y * 3.1 - x * 1.2);
      const b = y + 0.8 * Math.sin(x * 1.5 - t * 0.17) + 0.35 * Math.sin(x * 3.7 + y * 1.4);
      const d = Math.sin(a * 1.9 + Math.sin(b * 1.6)) * Math.sin(b * 1.4 + 0.7 * Math.sin(a * 2.3));
      // içi soluk, kıvrım çizgileri belirgin ince duman
      const body = clamp((d - 0.2) * 1.6);
      const v = body * (0.12 + 0.5 * Math.sin(d * 10 + a) ** 4) * amount;
      data[o] = cr * v; data[o + 1] = cg * v; data[o + 2] = cb * v; data[o + 3] = 255;
    }
  }
}

const canvas = (w, h) => Object.assign(document.createElement("canvas"), { width: w, height: h });

function createScene(view, art) {
  const ctx = view.getContext("2d");
  const sparks = Array.from({ length: 34 }, () => ({ x: Math.random(), y: Math.random(), p: Math.random() * 6.3, v: 0.8 + Math.random() * 1.4 }));
  const petals = Array.from({ length: art.fall ? 22 : 0 }, () => ({ x: Math.random(), y: Math.random(), p: Math.random() * 6.3, v: 0.03 + Math.random() * 0.04 }));
  let cell, cols, rows, s, ox, oy, scene, g, smoke, sg, smokeImg, glow, gg, mask;

  function resize() {
    const dpr = Math.min(devicePixelRatio || 1, 2);
    const W = innerWidth * dpr, H = innerHeight * dpr;
    const scale = Math.min(W / 690, H / (art.fit || 850));
    cell = Math.max(3, Math.round(scale * art.dot));
    cols = Math.ceil(W / cell);
    rows = Math.ceil(H / cell);
    view.width = cols * cell;
    view.height = rows * cell;
    view.style.width = `${view.width / dpr}px`;
    view.style.height = `${view.height / dpr}px`;
    s = scale / cell; // çizim birimi -> nokta
    ox = (cols - VW * s) / 2 + art.dx * s;
    oy = (rows - VH * s) * 0.55;
    scene = canvas(cols, rows); g = scene.getContext("2d");
    smoke = canvas(Math.ceil(cols / 2), Math.ceil(rows / 2)); sg = smoke.getContext("2d");
    smokeImg = sg.createImageData(smoke.width, smoke.height);
    glow = canvas(Math.ceil(cols / 5), Math.ceil(rows / 5)); gg = glow.getContext("2d");
    // nokta maskesi: her noktanın parlaklığı biraz farklı
    const n = 48, m = canvas(n * cell, n * cell), mg = m.getContext("2d");
    const gap = Math.max(1, Math.round(cell * 0.22));
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      mg.fillStyle = `rgba(0,0,0,${0.62 + Math.random() * 0.38})`;
      mg.fillRect(i * cell, j * cell, cell - Math.max(1, gap >> 1), cell - gap);
    }
    mask = ctx.createPattern(m, "repeat");
  }

  function draw(t) {
    g.setTransform(1, 0, 0, 1, 0, 0);
    drawSmoke(smokeImg, t, smooth(1.4, 4.5, t), cols / rows, art.smoke);
    sg.putImageData(smokeImg, 0, 0);
    g.drawImage(smoke, 0, 0, cols, rows);
    g.setTransform(s, 0, 0, s, ox, oy);
    art.draw(g, t, (rows - oy) / s + 10);
    g.setTransform(1, 0, 0, 1, 0, 0);
    const on = smooth(2.6, 4.6, t);
    for (const p of sparks) {
      const a = Math.max(0, Math.sin(t * p.v + p.p)) ** 3 * on;
      if (a < 0.05) continue;
      const x = Math.floor(p.x * cols), y = Math.floor(p.y * rows);
      g.fillStyle = `rgba(${art.spark},${a})`;
      g.fillRect(x, y, 1, 1);
      g.fillStyle = `rgba(${art.spark},${a * 0.5})`;
      g.fillRect(x - 2, y, 5, 1);
      g.fillRect(x, y - 2, 1, 5);
    }
    // düşen yapraklar
    g.fillStyle = art.fall || "#000";
    for (const p of petals) {
      const y = (p.y + t * p.v) % 1, x = p.x + Math.sin(t * 0.7 + p.p) * 0.02;
      g.globalAlpha = on * 0.85 * Math.sin(Math.PI * y);
      g.beginPath();
      g.ellipse(x * cols, y * rows, 2.6, 0.6 + 1.1 * Math.abs(Math.sin(t * 1.4 + p.p)), p.p + t * 0.6, 0, Math.PI * 2);
      g.fill();
    }
    g.globalAlpha = 1;
    gg.drawImage(scene, 0, 0, glow.width, glow.height);

    ctx.globalCompositeOperation = "copy";
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(scene, 0, 0, view.width, view.height);
    ctx.globalCompositeOperation = "destination-in";
    ctx.fillStyle = mask;
    ctx.fillRect(0, 0, view.width, view.height);
    ctx.globalCompositeOperation = "lighter";
    ctx.imageSmoothingEnabled = true;
    ctx.globalAlpha = 0.42;
    ctx.drawImage(glow, 0, 0, view.width, view.height);
    ctx.globalAlpha = 1;
    if (art.text) {
      ctx.save();
      ctx.globalCompositeOperation = "source-over";
      ctx.setTransform(s * cell, 0, 0, s * cell, ox * cell, oy * cell);
      art.text(ctx, t);
      ctx.restore();
    }
  }

  // tuval yazısı, yazı tipi yüklenmemişse yedeğe düşer; önceden iste
  if (art.text) for (const w of [400, 700]) document.fonts.load(`${w} 20px "Courier Prime"`).catch(() => {});
  resize();
  return { resize, draw };
}

// Her girişte rastgele bir çiçek; üst üste aynısı gelmez. Denemek için adrese ?cicek=lale ekle.
function pickScene() {
  const names = Object.keys(SCENES);
  const wanted = new URLSearchParams(location.search).get("cicek");
  if (names.includes(wanted)) return SCENES[wanted];
  const last = localStorage.getItem("album-intro");
  const pool = names.filter((n) => n !== last);
  const name = pool[Math.floor(Math.random() * pool.length)];
  localStorage.setItem("album-intro", name);
  return SCENES[name];
}

// onCovered: ekran tamamen karardığında bir kez çağrılır (albüm arkada hazırlanır).
// Dönen söz, albüm görünmeye başlayınca çözülür. Dokunmak ya da bir tuşa basmak animasyonu geçer.
export function playIntro(onCovered) {
  const root = document.createElement("div");
  root.id = "intro";
  root.innerHTML = '<canvas aria-hidden="true"></canvas><p>geçmek için dokun</p>';
  const scene = createScene(root.firstChild, pickScene());
  document.body.append(root);
  void root.offsetWidth;
  root.classList.add("in");

  return new Promise((resolve) => {
    let t = 0, last = 0, raf = 0, done = false;
    const finish = () => {
      if (done) return;
      done = true;
      root.classList.remove("in");
      removeEventListener("keydown", finish);
      setTimeout(() => {
        cancelAnimationFrame(raf);
        removeEventListener("resize", scene.resize);
        root.remove();
      }, FADE_MS);
      resolve();
    };
    const frame = (now) => {
      raf = requestAnimationFrame(frame);
      t += Math.min(0.1, last ? (now - last) / 1000 : 0); // sekme arkada kalırsa atlama
      last = now;
      scene.draw(t);
      if (t >= DURATION) finish();
    };
    setTimeout(() => {
      onCovered();
      addEventListener("resize", scene.resize);
      addEventListener("keydown", finish);
      root.addEventListener("click", finish);
      raf = requestAnimationFrame(frame);
    }, FADE_MS);
  });
}
