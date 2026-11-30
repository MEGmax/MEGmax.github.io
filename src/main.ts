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

// ---- Scroll-driven cards --------------------------------------------------------------
// Scrolling the page drives a card: either steps a carousel through its images
// (data-scrolly="<carousel id>") or plays a demo as a sequence of frames (data-scrolly="scrub").
// On large screens the card is pinned (.scrolly.is-pinned); on phones it follows the picture
// moving up the screen. Off with reduced motion: carousels keep their arrows, demos show a still.
const pinQuery = matchMedia('(min-width: 900px) and (min-height: 640px)');

for (const wrap of document.querySelectorAll<HTMLElement>('[data-scrolly]')) {
  const card = wrap.firstElementChild as HTMLElement | null;
  const mode = wrap.dataset.scrolly ?? '';
  const media = mode === 'scrub' ? card?.querySelector<HTMLElement>('[data-frames]') : document.getElementById(mode);
  if (!card || !media) continue;

  let show: (p: number) => void;
  let reset = () => {};
  if (mode === 'scrub') {
    const img = media.querySelector('img')!;
    const base = media.dataset.frames!;
    const count = Number(media.dataset.count);
    const still = Number(media.dataset.still ?? 0);
    const url = (i: number) => `${base}${String(i).padStart(3, '0')}.webp`;
    const frames: HTMLImageElement[] = [];
    let current = still;
    // Fetch the frames once the card is about a screen away.
    const io = new IntersectionObserver(
      ([e]) => {
        if (!e.isIntersecting || frames.length || reduceMotion.matches) return;
        io.disconnect();
        for (let i = 0; i < count; i++) {
          const f = new Image();
          f.decoding = 'async';
          f.src = url(i);
          frames.push(f);
        }
      },
      { rootMargin: '100% 0px' },
    );
    io.observe(wrap);
    show = (p) => {
      const i = Math.round(p * (count - 1));
      if (i === current || !frames[i]?.complete) return;
      current = i;
      img.src = frames[i].src;
    };
    reset = () => {
      if (reduceMotion.matches) {
        current = still;
        img.src = url(still);
      }
    };
  } else {
    const items = media.children.length;
    let last = -1;
    show = (p) => {
      const i = Math.min(items - 1, Math.floor(p * items));
      if (i === last) return;
      last = i;
      media.scrollTo({ left: i * media.clientWidth, behavior: 'smooth' });
    };
    reset = () => (last = -1);
  }

  const progress = () => {
    if (wrap.classList.contains('is-pinned')) {
      // Spread over the stretch where the card is pinned.
      const r = wrap.getBoundingClientRect();
      const stickyTop = parseFloat(getComputedStyle(card).top) || 0;
      return (stickyTop - r.top) / Math.max(1, r.height - card.offsetHeight);
    }
    // From when the picture's top is 90% down the screen until it reaches the top.
    return (innerHeight * 0.9 - media.getBoundingClientRect().top) / (innerHeight * 0.9);
  };
  let queued = false;
  const tick = () => {
    queued = false;
    if (!reduceMotion.matches) show(Math.min(1, Math.max(0, progress())));
  };
  const setMode = () => {
    wrap.classList.toggle('is-pinned', pinQuery.matches && !reduceMotion.matches);
    wrap.style.setProperty('--card-h', `${card.offsetHeight}px`);
    reset();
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
  new ResizeObserver(() => wrap.style.setProperty('--card-h', `${card.offsetHeight}px`)).observe(card);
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
