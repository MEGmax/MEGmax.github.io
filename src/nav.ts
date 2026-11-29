/**
 * Marks the nav link for the section crossing the middle of the viewport
 * (aria-current), so the bottom bar on phones shows where you are.
 * Scrolling itself is native: CSS scroll-behavior + scroll-padding.
 */
export function initNav(): void {
  const links = [...document.querySelectorAll<HTMLAnchorElement>('[data-nav] a[href^="#"]')];
  const ids = ['intro', ...links.map((a) => a.hash.slice(1))];
  const sections = ids.map((id) => document.getElementById(id)).filter((el): el is HTMLElement => !!el);

  const setActive = (id: string) => {
    for (const a of links) {
      if (a.hash === `#${id}`) a.setAttribute('aria-current', 'location');
      else a.removeAttribute('aria-current');
    }
  };

  // A zero-height band across the middle of the viewport: whichever section crosses it is active.
  const io = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) if (entry.isIntersecting) setActive(entry.target.id);
    },
    { rootMargin: '-50% 0px -50% 0px', threshold: 0 },
  );
  sections.forEach((s) => io.observe(s));
}
