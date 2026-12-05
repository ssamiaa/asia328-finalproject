import { initViewer } from "./viewer.js";
import { features } from "./features.js";
import { initHero, paintClouds, applyStrip, paintStars } from "./hero.js";

initHero(document.getElementById("top"));

// ---------- Nav ----------
const nav = document.querySelector(".nav");
const onScroll = () => nav.classList.toggle("is-scrolled", window.scrollY > 40);
window.addEventListener("scroll", onScroll, { passive: true });
onScroll();

// ---------- Reveal on scroll ----------
const io = new IntersectionObserver(
  (entries) =>
    entries.forEach((e) => {
      if (e.isIntersecting) {
        e.target.classList.add("is-visible");
        io.unobserve(e.target);
      }
    }),
  { threshold: 0.12 }
);
document.querySelectorAll(".reveal").forEach((el) => io.observe(el));

// ---------- Design choices: bottom strip + floating card ----------
const $ = (id) => document.getElementById(id);
const viewerEl = $("viewer");
const list = $("choices");
const card = $("card");
let current = null;
let touring = false;

const tiles = features.map((f, i) => {
  const li = document.createElement("li");
  li.innerHTML = `<button class="tile" title="${f.title}">
      <span class="tile__num">${String(i + 1).padStart(2, "0")}</span>
      <span class="tile__title">${f.title.replace(/^The /, "")}</span>
      <span class="tile__bar"></span>
    </button>`;
  const btn = li.querySelector("button");
  btn.addEventListener("click", () => (current === i ? viewer.clearFocus() : viewer.select(i)));
  list.appendChild(li);
  return btn;
});

const panel = {
  show(i) {
    current = i;
    viewerEl.classList.toggle("has-card", i !== null);
    tiles.forEach((t, j) => {
      t.classList.toggle("is-active", j === i);
      t.classList.toggle("is-touring", touring && j === i);
    });
    card.hidden = i === null;
    if (i === null) return;
    const f = features[i];
    $("card-num").textContent = `${String(i + 1).padStart(2, "0")} of ${String(features.length).padStart(2, "0")}`;
    $("card-title").textContent = f.title;
    $("card-inspo").textContent = f.inspo;
    $("card-text").textContent = f.text;
    // Scroll only the strip (not the page) so the active tile is centered.
    const t = tiles[i].parentElement;
    list.scrollTo({ left: t.offsetLeft - list.clientWidth / 2 + t.offsetWidth / 2, behavior: "smooth" });
    // replay the slide-in animation
    card.style.animation = "none";
    void card.offsetWidth;
    card.style.animation = "";
    // restart the tour progress bar
    const bar = tiles[i].querySelector(".tile__bar");
    bar.style.animation = "none";
    void bar.offsetWidth;
    bar.style.animation = "";
  },
  setTour(on) {
    touring = on;
    $("tour-icon").textContent = on ? "❚❚" : "▶";
    if (!on) tiles.forEach((t) => t.classList.remove("is-touring"));
  },
};

$("card-close").addEventListener("click", () => viewer.clearFocus());
$("card-prev").addEventListener("click", () => viewer.select((current - 1 + features.length) % features.length));
$("card-next").addEventListener("click", () => viewer.select((current + 1) % features.length));
$("btn-tour").addEventListener("click", () => viewer.toggleTour());

const viewer = initViewer({ root: viewerEl, panel });

// ---------- "Try other lighting" hint, shown once per visitor ----------
const hint = $("light-hint");
const lightSeg = $("light-seg");
let hintSeen = false;
try { hintSeen = localStorage.getItem("muzn-light-hint") === "1"; } catch {}
function dismissHint() {
  hint.hidden = true;
  lightSeg.classList.remove("is-hinted");
  try { localStorage.setItem("muzn-light-hint", "1"); } catch {}
}
if (!hintSeen) {
  // Wait until the model has loaded and the viewer is on screen.
  const showHint = new IntersectionObserver(([e]) => {
    if (!e.isIntersecting) return;
    showHint.disconnect();
    setTimeout(() => {
      if (hint.dataset.done) return;
      hint.hidden = false;
      lightSeg.classList.add("is-hinted");
    }, 1500);
  }, { threshold: 0.5 });
  showHint.observe(viewerEl);
}
hint.addEventListener("click", () => { hint.dataset.done = "1"; dismissHint(); });
document.querySelectorAll("[data-light]").forEach((b) =>
  b.addEventListener("click", () => { hint.dataset.done = "1"; dismissHint(); })
);

// ---------- "Walk inside" buttons (nav + hero) ----------
document.querySelectorAll("[data-walk]").forEach((b) =>
  b.addEventListener("click", () => {
    $("explore").scrollIntoView({ behavior: "smooth" });
    viewer.walk();
  })
);

// ---------- Highlight the current section in the nav ----------
const navLinks = [...document.querySelectorAll(".nav__links a")];
const spy = new IntersectionObserver(
  (entries) =>
    entries.forEach((e) => {
      if (!e.isIntersecting) return;
      navLinks.forEach((a) => a.classList.toggle("is-active", a.dataset.section === e.target.id));
    }),
  { rootMargin: "-45% 0px -50% 0px" }
);
["top", "explore", "about", "team"].forEach((id) => spy.observe($(id)));

// ---------- Sketch lightbox ----------
const lightbox = $("lightbox");
document.querySelectorAll(".sketch__btn").forEach((b) =>
  b.addEventListener("click", () => {
    $("lightbox-img").src = b.dataset.full;
    $("lightbox-img").alt = b.querySelector("img").alt;
    lightbox.showModal();
  })
);
$("lightbox-close").addEventListener("click", () => lightbox.close());
lightbox.addEventListener("click", (e) => e.target === lightbox && lightbox.close());

// ---------- Clouds and stars for the lower sections (painted when near) ----------
const PLUM = [38, 19, 21];
const CREAM = [244, 236, 223];
const lazyPaint = (el, paint) => {
  const io2 = new IntersectionObserver(([e]) => {
    if (!e.isIntersecting) return;
    io2.disconnect();
    paint();
  }, { rootMargin: "400px" });
  io2.observe(el);
};
const strips = [];
lazyPaint($("about"), () => {
  const c = paintClouds({
    w: 2600,
    h: 300,
    seed: 23,
    base: CREAM,
    fillFrom: 0.62,
    rows: [
      { y: 0.4, r: [0.06, 0.15], count: 46, jitter: 0.12, light: [255, 226, 200], mid: [232, 196, 182], shadow: [196, 150, 150], alpha: 0.9 },
      { y: 0.56, r: [0.07, 0.16], count: 42, jitter: 0.12, light: [255, 249, 238], mid: [246, 236, 222], shadow: [224, 206, 190], alpha: 1 },
      { y: 0.72, r: [0.07, 0.15], count: 38, jitter: 0.1, light: [255, 251, 243], mid: CREAM, shadow: [232, 220, 204], alpha: 1 },
    ],
  });
  strips.push(applyStrip($("clouds-about"), c));
  // dusk clouds at the bottom of the section, melting into the night
  const d = paintClouds({
    w: 2600,
    h: 260,
    seed: 41,
    base: [18, 10, 21],
    fillFrom: 0.6,
    rows: [
      { y: 0.42, r: [0.06, 0.15], count: 46, jitter: 0.12, light: [236, 186, 176], mid: [178, 118, 132], shadow: [104, 62, 90], alpha: 0.95 },
      { y: 0.6, r: [0.07, 0.16], count: 40, jitter: 0.12, light: [150, 104, 134], mid: [84, 50, 80], shadow: [34, 20, 38], alpha: 1 },
    ],
  });
  strips.push(applyStrip($("clouds-dusk"), d));
});
lazyPaint(document.querySelector(".night"), () => {
  const c = paintClouds({
    w: 2400,
    h: 300,
    seed: 31,
    base: [58, 31, 48],
    fillFrom: 0.6,
    rows: [
      { y: 0.38, r: [0.06, 0.15], count: 44, jitter: 0.12, light: [140, 110, 160], mid: [96, 70, 112], shadow: [64, 40, 72], alpha: 1 },
      { y: 0.55, r: [0.07, 0.16], count: 40, jitter: 0.12, light: [116, 84, 128], mid: [80, 52, 88], shadow: [58, 31, 48], alpha: 1 },
    ],
  });
  strips.push(applyStrip($("clouds-night"), c));
  paintStars($("night-stars"));
});
let rt;
addEventListener("resize", () => {
  clearTimeout(rt);
  rt = setTimeout(() => {
    strips.forEach((f) => f());
    if (strips.length > 1) paintStars($("night-stars"));
  }, 150);
});
