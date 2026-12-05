import { initViewer } from "./viewer.js";
import { features } from "./features.js";
import { initHero } from "./hero.js";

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
