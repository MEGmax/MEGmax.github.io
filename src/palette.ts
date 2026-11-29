/**
 * Single source of truth for colour.
 *
 * - `vite.config.ts` injects these values into index.html as CSS custom
 *   properties (`--c-ink`, `--c-ink-rgb`, ...) at build time, so the first
 *   paint is styled before any JavaScript runs.
 * - The WebGL scene imports the same values as shader uniforms.
 *
 * The UI is deliberately near-monochrome (ink on a blue-slate night). Colour
 * lives in the hero's signal field, whose ramp is a viridis-style
 * low → mid → high scale, the same family as the path-loss maps from the
 * capstone project.
 */
export const palette = {
  bg: '#0b1120', // blue-slate night: page background
  night: '#111b34', // lifted haze inside the field
  surface: '#141d31', // nav, image frames
  border: '#2a3550', // quiet dividers only (decorative, not a component edge)
  ink: '#e8edf5', // primary text (16:1 on bg)
  muted: '#a2adc0', // secondary text (8.3:1 on bg, 7.4:1 on surface)
  accent: '#6fd6b8', // focus rings, link underlines, "now" marker (10.7:1 on bg)
  fieldLow: '#1e3170', // signal ramp: weak
  fieldMid: '#1f9e8a', // signal ramp: medium
  fieldHigh: '#d4df5c', // signal ramp: strong
} as const;

export function hexToRgb(hex: string): [number, number, number] {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

export function hexToVec3(hex: string): [number, number, number] {
  const [r, g, b] = hexToRgb(hex);
  return [r / 255, g / 255, b / 255];
}

const kebab = (s: string) => s.replace(/[A-Z]/g, (m) => `-${m.toLowerCase()}`);

/** `:root { --c-*: #hex; --c-*-rgb: r g b; ... }` for index.html. */
export function cssVariables(): string {
  const vars = Object.entries(palette).map(([key, hex]) => {
    const [r, g, b] = hexToRgb(hex);
    return `--c-${kebab(key)}:${hex};--c-${kebab(key)}-rgb:${r} ${g} ${b};`;
  });
  return `:root{${vars.join('')}}`;
}
