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

// ---- More-projects carousel -------------------------------------------------------
// Native horizontal scroll with snap; the buttons just scroll by one card.
const track = document.querySelector<HTMLElement>('[data-carousel]');
const nav = document.querySelector<HTMLElement>('[data-carousel-nav]');
if (track && nav) {
  const [prev, next] = nav.querySelectorAll<HTMLButtonElement>('button');
  const update = () => {
    const max = track.scrollWidth - track.clientWidth;
    nav.hidden = max <= 1;
    prev.disabled = track.scrollLeft <= 1;
    next.disabled = track.scrollLeft >= max - 1;
  };
  for (const btn of [prev, next]) {
    btn.addEventListener('click', () => {
      const card = track.querySelector('li');
      const step = card ? card.getBoundingClientRect().width + 16 : track.clientWidth * 0.8;
      track.scrollBy({ left: Number(btn.dataset.dir) * step, behavior: reduceMotion.matches ? 'auto' : 'smooth' });
    });
  }
  track.addEventListener('scroll', update, { passive: true });
  new ResizeObserver(update).observe(track);
  update();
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
