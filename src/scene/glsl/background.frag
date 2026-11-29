// Hero "signal field": domain-warped fbm (q -> r -> f) read as a field
// strength, coloured through the weak -> strong ramp, with faint iso-contours
// like a coverage map. Rendered at reduced resolution into a float target,
// then upscaled + dithered by composite.frag.

#ifndef OCTAVES
#define OCTAVES 5
#endif

varying vec2 vUv;

uniform float uTime;
uniform float uAspect;
uniform float uScroll;    // scroll offset in viewport heights
uniform float uIntensity; // veil brightness
uniform float uWarp;      // domain-warp strength
uniform vec4 uScrim;      // dark halo behind the hero text: centre xy, radii zw (same space as p)
uniform vec3 uBase;
uniform vec3 uNight;
uniform vec3 uA;
uniform vec3 uB;
uniform vec3 uC;

float fbm(vec3 p) {
  float a = 0.5;
  float s = 0.0;
  for (int i = 0; i < OCTAVES; i++) {
    s += a * snoise(p);
    p = p * 2.03 + vec3(1.7, -1.3, 0.37);
    a *= 0.5;
  }
  return s;
}

void main() {
  vec2 p = (vUv - 0.5) * vec2(uAspect, 1.0);
  vec2 sp = p * 1.25 + vec2(0.0, uScroll * 0.32);
  float t = uTime * 0.045;
  float w = uWarp * 0.25;

  vec2 q = vec2(fbm(vec3(sp, t)), fbm(vec3(sp + vec2(5.2, 1.3), t + 3.1)));
  vec2 r = vec2(
    fbm(vec3(sp + w * q + vec2(1.7, 9.2), t * 1.4)),
    fbm(vec3(sp + w * q + vec2(8.3, 2.8), t * 1.4))
  );
  float f = fbm(vec3(sp + w * r, t * 0.8));

  // Night base with a faint lifted haze.
  vec3 col = mix(uBase, uNight, smoothstep(-0.7, 0.9, q.y + 0.3 * f));

  // Field strength -> colour. Mostly dark; strong signal only where the warp piles up.
  float level = 0.48 + 0.55 * f + 0.22 * r.x + 0.03 * p.x;
  float veil = smoothstep(-0.1, 0.95, f + 0.5 * length(q) - 0.1);
  veil = veil * veil * (3.0 - 2.0 * veil);
  col += ramp(level, uA, uB, uC) * veil * 0.34 * uIntensity;

  // Iso-contours of the field, faded out where they would bunch up.
  float bands = level * 7.0;
  float fw = fwidth(bands);
  float line = 1.0 - smoothstep(0.0, 1.4, abs(fract(bands) - 0.5) / max(fw, 1e-4));
  line *= 1.0 - smoothstep(0.12, 0.35, fw);
  col += ramp(level + 0.12, uA, uB, uC) * line * (0.04 + 0.12 * veil) * uIntensity;

  // Darken behind the hero text so it stays AA-readable over bright veils.
  float scrim = 1.0 - smoothstep(0.15, 1.0, length((p - uScrim.xy) / uScrim.zw));
  col *= 1.0 - 0.62 * scrim;

  // Vignette.
  float vig = smoothstep(1.3, 0.3, length(p * vec2(0.85, 1.15)));
  col *= mix(0.5, 1.0, vig);

  gl_FragColor = vec4(col, 1.0);
}
