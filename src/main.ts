import { initNav } from './nav';

const root = document.documentElement;
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');

initNav();

const year = document.querySelector('[data-year]');
if (year) year.textContent = String(new Date().getFullYear());

// ---- Copy email --------------------------------------------------------------
// For visitors without a mail client set up. Hidden unless the Clipboard API exists.
const status = document.querySelector<HTMLElement>('[data-copy-status]');
for (const btn of document.querySelectorAll<HTMLButtonElement>('[data-copy]')) {
  if (!navigator.clipboard) continue;
  btn.hidden = false;
  btn.addEventListener('click', async () => {
    let msg = 'Copied';
    try {
      await navigator.clipboard.writeText(btn.dataset.copy ?? '');
    } catch {
      msg = 'Copy failed';
    }
    btn.textContent = msg;
    if (status) status.textContent = msg === 'Copied' ? 'Email address copied' : msg;
    setTimeout(() => (btn.textContent = 'Copy'), 2000);
  });
}

// ---- Project demo videos -----------------------------------------------------------
// Muted loops that play only while on screen, and load nothing until then. With reduced
// motion they stay on the poster frame and get controls instead.
const demos = [...document.querySelectorAll<HTMLVideoElement>('.feature-media video')];
const onScreen = new Set<HTMLVideoElement>();
function syncDemos() {
  for (const v of demos) {
    v.controls = reduceMotion.matches;
    if (!reduceMotion.matches && onScreen.has(v)) v.play().catch(() => (v.controls = true));
    else v.pause();
  }
}
if (demos.length) {
  const io = new IntersectionObserver(
    (entries) => {
      for (const e of entries) {
        const v = e.target as HTMLVideoElement;
        if (e.isIntersecting) onScreen.add(v);
        else onScreen.delete(v);
      }
      syncDemos();
    },
    { threshold: 0.25 },
  );
  demos.forEach((v) => io.observe(v));
  reduceMotion.addEventListener('change', syncDemos);
}

// ---- Carousels ---------------------------------------------------------------------
// Native horizontal scroll with snap. Arrow buttons scroll by one item; an optional counter
// and set of notes (data-notes) follow whichever item is in view.
for (const track of document.querySelectorAll<HTMLElement>('[data-carousel]')) {
  const prev = document.querySelector<HTMLButtonElement>(`[aria-controls="${track.id}"][data-dir="-1"]`);
  const next = document.querySelector<HTMLButtonElement>(`[aria-controls="${track.id}"][data-dir="1"]`);
  const nav = prev?.closest<HTMLElement>('[data-carousel-nav]');
  const count = nav?.querySelector<HTMLElement>('[data-carousel-count]');
  const notesBox = track.dataset.notes ? document.getElementById(track.dataset.notes) : null;
  const notes = notesBox ? [...notesBox.querySelectorAll<HTMLElement>('[data-note]')] : [];
  const items = track.children.length;
  track.dataset.ready = '';
  if (notesBox) notesBox.dataset.synced = '';

  const step = () => {
    const first = track.firstElementChild as HTMLElement | null;
    const gap = parseFloat(getComputedStyle(track).columnGap) || 0;
    return first ? first.getBoundingClientRect().width + gap : track.clientWidth;
  };
  let active = -1;
  const update = () => {
    const max = track.scrollWidth - track.clientWidth;
    if (nav) nav.hidden = max <= 1;
    if (prev) prev.disabled = track.scrollLeft <= 1;
    if (next) next.disabled = track.scrollLeft >= max - 1;
    const i = Math.min(items - 1, Math.round(track.scrollLeft / step()));
    if (i === active) return;
    active = i;
    if (count) count.textContent = `${i + 1} / ${items}`;
    notes.forEach((n, j) => n.toggleAttribute('data-active', j === i));
  };
  for (const btn of [prev, next]) {
    btn?.addEventListener('click', () =>
      track.scrollBy({ left: Number(btn.dataset.dir) * step(), behavior: reduceMotion.matches ? 'auto' : 'smooth' }),
    );
  }
  track.addEventListener('scroll', update, { passive: true });
  new ResizeObserver(update).observe(track);
  update();
}

// ---- Scroll-driven image carousel ----------------------------------------------------
// Scrolling the page steps the carousel through its images. On large screens the card is
// pinned (see .scrolly.is-pinned); on phones the images advance as the picture moves up the
// screen. Off with reduced motion: the arrows still work.
for (const wrap of document.querySelectorAll<HTMLElement>('[data-scrolly]')) {
  const track = document.getElementById(wrap.dataset.scrolly ?? '');
  const card = wrap.firstElementChild as HTMLElement | null;
  if (!track || !card) continue;
  const items = track.children.length;
  const pinQuery = matchMedia('(min-width: 900px) and (min-height: 640px)');
  let last = -1;
  let queued = false;

  const measure = () => wrap.style.setProperty('--card-h', `${card.offsetHeight}px`);
  const progress = () => {
    if (wrap.classList.contains('is-pinned')) {
      // Spread the steps evenly over the stretch where the card is pinned.
      const r = wrap.getBoundingClientRect();
      const stickyTop = parseFloat(getComputedStyle(card).top) || 0;
      return (stickyTop - r.top) / Math.max(1, r.height - card.offsetHeight);
    }
    // From when the picture's top is 90% down the screen until it reaches the top.
    const top = track.getBoundingClientRect().top;
    return (innerHeight * 0.9 - top) / (innerHeight * 0.9);
  };
  const tick = () => {
    queued = false;
    if (reduceMotion.matches) return;
    const p = Math.min(1, Math.max(0, progress()));
    const i = Math.min(items - 1, Math.floor(p * items));
    if (i === last) return;
    last = i;
    track.scrollTo({ left: i * track.clientWidth, behavior: 'smooth' });
  };
  const setMode = () => {
    wrap.classList.toggle('is-pinned', pinQuery.matches && !reduceMotion.matches);
    measure();
    last = -1;
    tick();
  };
  addEventListener(
    'scroll',
    () => {
      if (!queued) {
        queued = true;
        requestAnimationFrame(tick);
      }
    },
    { passive: true },
  );
  new ResizeObserver(measure).observe(card);
  pinQuery.addEventListener('change', setMode);
  reduceMotion.addEventListener('change', setMode);
  setMode();
}

// ---- Hero signal field ----------------------------------------------------------
// The hero is plain HTML/CSS over a static image of the field, so it paints
// immediately. Three.js and the shaders are a separate chunk, fetched once the
// page has loaded and the main thread is idle, and only when the visitor wants
// motion and the device can afford it.

type NavigatorHints = Navigator & { deviceMemory?: number; connection?: { saveData?: boolean } };

function isLowPower(): boolean {
  const n = navigator as NavigatorHints;
  return !!n.connection?.saveData || (n.deviceMemory ?? 8) <= 2 || (n.hardwareConcurrency || 8) <= 2;
}

function hasWebGL2(): boolean {
  try {
    const gl = document.createElement('canvas').getContext('webgl2');
    gl?.getExtension('WEBGL_lose_context')?.loseContext();
    return !!gl;
  } catch {
    return false;
  }
}

let requested = false;
function loadScene() {
  if (requested) return;
  if (reduceMotion.matches) {
    root.dataset.scene = 'static';
    return;
  }
  const canvas = document.getElementById('scene') as HTMLCanvasElement | null;
  const heroEl = document.getElementById('intro');
  if (!canvas || !heroEl || isLowPower() || !hasWebGL2()) {
    root.dataset.scene = 'fallback';
    return;
  }
  requested = true;
  import('./scene')
    .then(({ startScene }) =>
      startScene({
        canvas,
        heroEl,
        nameEl: document.getElementById('hero-name'),
        reduceMotion,
        debug: new URLSearchParams(location.search).has('debug'),
      }),
    )
    .catch(() => (root.dataset.scene = 'fallback'));
}

const whenIdle = (cb: () => void) =>
  'requestIdleCallback' in window ? requestIdleCallback(cb, { timeout: 1200 }) : setTimeout(cb, 150);

if (document.readyState === 'complete') whenIdle(loadScene);
else addEventListener('load', () => whenIdle(loadScene), { once: true });

// Turned reduced motion off mid-visit: load the field then.
reduceMotion.addEventListener('change', (e) => !e.matches && whenIdle(loadScene));
