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

// ---- Demo loops ------------------------------------------------------------------------
// A demo is a sequence of frames (data-frames) that loops on its own while it is on screen
// and pauses when it isn't. With reduced motion it stays on a still frame.
for (const media of document.querySelectorAll<HTMLElement>('[data-frames]')) {
  const img = media.querySelector('img')!;
  const base = media.dataset.frames!;
  const count = Number(media.dataset.count);
  const still = Number(media.dataset.still ?? 0);
  const fps = Number(media.dataset.fps ?? 12);
  const url = (i: number) => `${base}${String(i).padStart(3, '0')}.webp`;
  const frames: HTMLImageElement[] = [];
  let current = still;
  let visible = false;
  let timer = 0;

  const step = () => {
    const next = (current + 1) % count;
    if (!frames[next]?.complete) return; // wait for it to load rather than skip ahead
    current = next;
    img.src = frames[next].src;
  };
  const sync = () => {
    clearInterval(timer);
    timer = 0;
    if (reduceMotion.matches) {
      current = still;
      img.src = url(still);
      return;
    }
    if (!visible) return;
    if (!frames.length) {
      for (let i = 0; i < count; i++) {
        const f = new Image();
        f.decoding = 'async';
        f.src = url(i);
        frames.push(f);
      }
    }
    timer = window.setInterval(step, 1000 / fps);
  };
  new IntersectionObserver(([e]) => {
    visible = e.isIntersecting;
    sync();
  }).observe(media);
  reduceMotion.addEventListener('change', sync);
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
