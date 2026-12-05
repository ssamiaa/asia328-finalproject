/**
 * Hero: paints the golden-hour clouds and stars, and drives the parallax.
 *
 * Clouds are soft, rounded puffs (to match the low-poly model), painted once
 * onto a canvas that tiles sideways so it can drift forever, then used as a CSS
 * background. Nothing here runs per frame except the parallax, which only
 * updates a few CSS variables while the hero is on screen.
 */

const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;

function seeded(seed) {
  let s = seed;
  return () => ((s = (s * 16807) % 2147483647) / 2147483647);
}
const rgb = (c, a = 1) => `rgba(${c[0]},${c[1]},${c[2]},${a})`;

/**
 * Paint a strip of cloud banks. Each row is a line of overlapping puffs,
 * lit from above (light top, shadowed underside). Rows further down the list
 * are painted on top, so list them back to front.
 *
 * Puffs are soft-edged and slightly flattened, with smaller lumps on top, so
 * the banks read as clouds rather than bubbles.
 */
export function paintClouds({ w, h, seed, rows, base, fillFrom = null, blur = h / 240, feather = 0.28, puffy = 0 }) {
  const rand = seeded(seed);
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const ctx = c.getContext("2d");
  if ("filter" in ctx) ctx.filter = `blur(${blur}px)`;

  // a soft, flattened puff: solid in the middle, feathered at the edge
  const softPuff = (o, x, y, r, squash) => {
    for (const dx of [-w, 0, w]) {
      // drawn three times so the strip tiles seamlessly
      const cx = x + dx;
      if (cx + r * squash < 0 || cx - r * squash > w) continue;
      o.save();
      o.translate(cx, y);
      o.scale(squash, 1);
      const g = o.createRadialGradient(0, 0, 0, 0, 0, r);
      g.addColorStop(0, "rgba(0,0,0,1)");
      g.addColorStop(1 - feather, "rgba(0,0,0,0.98)");
      g.addColorStop(1 - feather * 0.36, "rgba(0,0,0,0.45)");
      g.addColorStop(1, "rgba(0,0,0,0)");
      o.fillStyle = g;
      o.fillRect(-r, -r, r * 2, r * 2);
      o.restore();
    }
  };

  for (const row of rows) {
    const cy = row.y * h;
    const rMax = row.r[1] * h;
    // 1. silhouette of the whole bank
    const off = document.createElement("canvas");
    off.width = w;
    off.height = h;
    const o = off.getContext("2d");
    // solid body underneath, fading in so it never shows a hard top line
    const body = o.createLinearGradient(0, cy - rMax * 0.1, 0, cy + rMax * 0.7);
    body.addColorStop(0, "rgba(0,0,0,0)");
    body.addColorStop(1, "rgba(0,0,0,1)");
    o.fillStyle = body;
    o.fillRect(0, cy - rMax * 0.1, w, h);
    const puffs = [];
    for (let i = 0; i < row.count; i++) {
      const r = (row.r[0] + rand() * (row.r[1] - row.r[0])) * h * 1.25;
      const x = ((i + rand() * 0.9) / row.count) * w;
      const y = cy + (rand() - 0.5) * row.jitter * h;
      // puffy (0..1) makes the puffs a little rounder, with bigger lumps on top
      const squash = 1.25 + rand() * 0.5 - puffy * 0.2;
      puffs.push({ x, y, r, squash });
      softPuff(o, x, y, r, squash);
      // smaller lumps along the upper edge break up the round outline
      const lumps = 2 + Math.floor(rand() * 3);
      for (let k = 0; k < lumps; k++) {
        const a = Math.PI * (1.1 + rand() * 0.8); // upper half
        const lr = r * (0.3 + puffy * 0.06 + rand() * 0.3);
        softPuff(o, x + Math.cos(a) * r * squash * 0.75, y + Math.sin(a) * r * 0.6, lr, 1.1 + rand() * 0.4);
      }
    }
    // 2. one light-to-shadow gradient across the bank, so puffs merge into a mass
    o.globalCompositeOperation = "source-in";
    const g = o.createLinearGradient(0, cy - rMax * 1.2, 0, cy + rMax * 1.6);
    g.addColorStop(0, rgb(row.light));
    g.addColorStop(0.45, rgb(row.mid));
    g.addColorStop(1, rgb(row.shadow));
    o.fillStyle = g;
    o.fillRect(0, 0, w, h);
    // 3. a faint sunlit glow on the bigger puffs for a little volume
    o.globalCompositeOperation = "source-atop";
    for (const p of puffs) {
      if (p.r < rMax) continue;
      for (const dx of [-w, 0, w]) {
        const hx = p.x + dx, hy = p.y - p.r * 0.4;
        const rg = o.createRadialGradient(hx, hy, 0, hx, hy, p.r * 1.2);
        rg.addColorStop(0, rgb(row.light, 0.3));
        rg.addColorStop(1, rgb(row.light, 0));
        o.fillStyle = rg;
        o.fillRect(hx - p.r * 1.2, hy - p.r * 1.2, p.r * 2.4, p.r * 2.4);
      }
    }
    ctx.globalAlpha = row.alpha;
    ctx.drawImage(off, 0, 0);
    ctx.globalAlpha = 1;
  }
  if (fillFrom !== null) {
    // melt the bottom of the strip into the page colour
    ctx.filter = "none";
    const g = ctx.createLinearGradient(0, fillFrom * h, 0, h);
    g.addColorStop(0, rgb(base, 0));
    g.addColorStop(0.6, rgb(base, 0.9));
    g.addColorStop(1, rgb(base, 1));
    ctx.fillStyle = g;
    ctx.fillRect(0, fillFrom * h, w, h);
  }
  return c;
}

export function applyStrip(el, canvas) {
  el.style.backgroundImage = `url(${canvas.toDataURL("image/webp", 0.92)})`;
  const setTile = () => {
    const tile = el.clientHeight * (canvas.width / canvas.height);
    el.style.setProperty("--tile", `${Math.round(tile)}px`);
  };
  setTile();
  return setTile;
}

export function paintStars(canvas) {
  const r = canvas.getBoundingClientRect();
  const dpr = Math.min(devicePixelRatio, 2);
  canvas.width = r.width * dpr;
  canvas.height = r.height * dpr;
  const ctx = canvas.getContext("2d");
  const rand = seeded(7);
  const count = Math.round((r.width * r.height) / 9000);
  for (let i = 0; i < count; i++) {
    const x = rand() * canvas.width;
    const y = Math.pow(rand(), 1.6) * canvas.height; // denser near the top
    ctx.globalAlpha = (0.25 + rand() * 0.75) * (1 - y / canvas.height);
    ctx.fillStyle = rand() > 0.85 ? "#ffe2b0" : "#fff6ea";
    ctx.beginPath();
    ctx.arc(x, y, (rand() * 0.9 + 0.3) * dpr, 0, Math.PI * 2);
    ctx.fill();
  }
}

export function initHero(hero) {
  if (!hero) return;
  const PLUM = [38, 19, 21];

  // Paint after first paint so the page appears instantly.
  requestAnimationFrame(() =>
    setTimeout(() => {
      // Far clouds along the horizon, soft and pink, behind the mosque.
      const back = paintClouds({
        w: 2400,
        h: 300,
        seed: 11,
        base: [150, 74, 92],
        blur: 0.8,
        feather: 0.16,
        puffy: 1,
        rows: [
          { y: 0.55, r: [0.06, 0.16], count: 46, jitter: 0.14, light: [255, 214, 170], mid: [236, 160, 140], shadow: [190, 104, 112], alpha: 0.5 },
          { y: 0.72, r: [0.07, 0.17], count: 40, jitter: 0.12, light: [250, 196, 160], mid: [214, 128, 124], shadow: [160, 80, 98], alpha: 0.7 },
        ],
      });
      // Near clouds the mosque rises out of, melting into the page below.
      const front = paintClouds({
        w: 2600,
        h: 420,
        seed: 5,
        base: PLUM,
        blur: 0.8,
        feather: 0.16,
        puffy: 1,
        fillFrom: 0.62,
        rows: [
          { y: 0.45, r: [0.06, 0.14], count: 44, jitter: 0.12, light: [255, 226, 186], mid: [236, 160, 132], shadow: [150, 74, 88], alpha: 1 },
          { y: 0.6, r: [0.07, 0.15], count: 38, jitter: 0.1, light: [216, 152, 132], mid: [150, 80, 92], shadow: [86, 40, 56], alpha: 1 },
        ],
      });
      const tiles = [applyStrip(hero.querySelector("#clouds-back"), back), applyStrip(hero.querySelector("#clouds-front"), front)];
      hero.classList.add("clouds-ready");
      const stars = hero.querySelector("#hero-stars");
      paintStars(stars);
      let t;
      addEventListener("resize", () => {
        clearTimeout(t);
        t = setTimeout(() => {
          tiles.forEach((f) => f());
          paintStars(stars);
        }, 150);
      });
    }, 0)
  );

  if (reduceMotion) return;

  // ---------- Parallax ----------
  const target = { x: 0, y: 0 };
  const cur = { x: 0, y: 0, s: 0 };
  let visible = true;
  let raf = null;

  const tick = () => {
    raf = null;
    const s = Math.min(1, Math.max(0, scrollY / innerHeight));
    cur.x += (target.x - cur.x) * 0.06;
    cur.y += (target.y - cur.y) * 0.06;
    cur.s += (s - cur.s) * 0.25;
    hero.style.setProperty("--px", cur.x.toFixed(4));
    hero.style.setProperty("--py", cur.y.toFixed(4));
    hero.style.setProperty("--s", cur.s.toFixed(4));
    const settled = Math.abs(target.x - cur.x) < 0.001 && Math.abs(target.y - cur.y) < 0.001 && Math.abs(s - cur.s) < 0.001;
    if (visible && !settled) raf = requestAnimationFrame(tick);
  };
  const kick = () => {
    if (visible && !raf) raf = requestAnimationFrame(tick);
  };

  if (matchMedia("(hover: hover) and (pointer: fine)").matches) {
    hero.addEventListener("pointermove", (e) => {
      target.x = (e.clientX / innerWidth) * 2 - 1;
      target.y = (e.clientY / innerHeight) * 2 - 1;
      kick();
    });
    hero.addEventListener("pointerleave", () => {
      target.x = target.y = 0;
      kick();
    });
  }
  addEventListener("scroll", kick, { passive: true });
  new IntersectionObserver(([e]) => {
    visible = e.isIntersecting;
    kick();
  }).observe(hero);
}
