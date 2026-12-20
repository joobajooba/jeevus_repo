/**
 * Holo Card — the shaders. All written for this tool (the visual references
 * are studied, none of their code or textures are used).
 *
 * The foil's colour is physical rather than a hue cycle:
 *   - a diffraction grating: for a groove direction `g` and pitch `d` (nm), the
 *     wavelength seen is `d·|H·g| / m` for orders m = 1…3, with `H` the half
 *     vector in the card's tangent frame. A visible-spectrum response turns
 *     that into RGB, so tilting sweeps true bands of colour;
 *   - thin-film interference for the soft foils (pearl, cosmos, silk).
 * Every foil is a function of the reflection, returning HDR radiance; the
 * brightest glints go past 1 and feed the bloom.
 *
 * Passes: the card's silhouette, small and blurred down a pyramid → stage +
 * card into a multisampled RGBA16F target → resolve → bright pass and a small
 * down/up blur chain → composite (tone map, sRGB, dither).
 */

export const CARD_VERTEX = /* glsl */ `#version 300 es
precision highp float;
layout(location = 0) in vec3 aPos;
layout(location = 1) in vec3 aNormal;
layout(location = 2) in vec2 aUv;
uniform mat3 uRot;
uniform vec3 uOffset;
uniform float uScale;
uniform vec2 uFocal;
uniform float uCam;
out vec3 vP;
out vec3 vN;
out vec2 vUv;
out vec3 vLocal;
void main() {
  vec3 world = uRot * (aPos * uScale) + uOffset;
  vP = world;
  vN = uRot * aNormal;
  vUv = aUv;
  vLocal = aPos;
  float vz = world.z - uCam;
  const float n = 0.5;
  float f = uCam + 3.0;
  gl_Position = vec4(world.x * uFocal.x, world.y * uFocal.y,
    -(f + n) / (f - n) * vz - 2.0 * f * n / (f - n), -vz);
}`;

const NOISE = /* glsl */ `
uvec3 pcg3(uvec3 v) {
  v = v * 1664525u + 1013904223u;
  v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y;
  v ^= v >> 16u;
  v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y;
  return v;
}
vec3 hash3(vec2 p) {
  ivec2 i = ivec2(floor(p));
  return vec3(pcg3(uvec3(uint(i.x + 40000), uint(i.y + 40000), 7u))) / 4294967295.0;
}
float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = p - i;
  vec2 u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  float a = hash3(i).x;
  float b = hash3(i + vec2(1.0, 0.0)).x;
  float c = hash3(i + vec2(0.0, 1.0)).x;
  float d = hash3(i + vec2(1.0, 1.0)).x;
  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
}
float fbm(vec2 p) {
  float s = 0.0;
  float a = 0.5;
  for (int i = 0; i < 4; i++) {
    s += a * noise(p);
    p = mat2(1.62, 1.18, -1.18, 1.62) * p + 11.3;
    a *= 0.5;
  }
  return s;
}
`;

export const CARD_FRAGMENT = /* glsl */ `#version 300 es
precision highp float;
precision highp int;
in vec3 vP;
in vec3 vN;
in vec2 vUv;
in vec3 vLocal;
out vec4 outColor;

uniform sampler2D uAlbA, uMapA, uAlbB, uMapB;
uniform float uSheetMix;   // 0 = A, 1 = B
uniform int uFoilA, uFoilB;
uniform float uFoilMix;
uniform int uPart;         // 0 front, 1 back, 2 edge
uniform mat3 uRot;
uniform float uCam;
uniform vec2 uCardSize;    // width, height (long edge = 1)
uniform vec2 uTexel;       // one map texel in uv
uniform vec2 uKey;         // the key light on the plane z = 1
uniform vec3 uKeyColor;
uniform vec3 uFoilTint;
uniform vec3 uEdgeColor;
uniform float uFoilGain, uFoilScale, uHue, uChroma, uSparkle, uArtFoil, uFrameFoil;
uniform float uGlare, uSoft, uAmbient, uRelief, uMotion;
${NOISE}
const float TAU = 6.2831853;
const float BOW = 0.3;

// ── Light ──────────────────────────────────────────────────────────────

float softbox(vec2 q, vec2 c, vec2 hs, float s) {
  // A rounded box: its soft edge has no corners to read as a diamond.
  vec2 d = abs(q - c) - hs;
  float sd = length(max(d, 0.0)) + min(max(d.x, d.y), 0.0);
  return smoothstep(s, -s * 0.6, sd);
}

/** The studio, as seen in a reflection: a dim room and four softboxes. */
vec3 studio(vec3 r, float rough) {
  float up = r.y * 0.5 + 0.5;
  vec3 c = mix(vec3(0.012, 0.013, 0.022), vec3(0.11, 0.12, 0.155), smoothstep(0.1, 1.0, up));
  if (r.z > 0.02) {
    vec2 q = r.xy / r.z;
    float s = 0.012 + rough * 0.42;
    // The key is a wide, soft pool rather than a box: a hot softbox read as
    // a white rectangle mirrored in the middle of the card (owner,
    // 2026-11-15). About the same light, with no shape to it. The strips
    // only come round at a real tilt, as long streaks.
    vec2 kd = (q - uKey) / (0.3 + rough * 0.35);
    c += uKeyColor * 0.55 * exp(-dot(kd, kd));
    c += vec3(1.0, 0.9, 0.8) * 0.9 * softbox(q, vec2(-0.82, 0.25), vec2(0.07, 0.8), s);
    c += vec3(0.68, 0.8, 1.0) * 0.8 * softbox(q, vec2(0.86, -0.1), vec2(0.09, 0.75), s);
    c += vec3(0.9) * 0.4 * softbox(q, vec2(0.0, 1.05), vec2(1.1, 0.07), s);
  }
  return c;
}

// ── Colour from physics ────────────────────────────────────────────────

float bump(float x, float c, float w) {
  float t = (x - c) / w;
  return exp(-t * t);
}
/** A wavelength in nm → linear RGB (zero outside the visible range). */
vec3 spectral(float nm) {
  return vec3(
    bump(nm, 608.0, 52.0) + 0.3 * bump(nm, 442.0, 22.0),
    bump(nm, 536.0, 44.0),
    bump(nm, 456.0, 34.0)
  );
}
/** One grating lit by one light. hv: half vector in the tangent frame. */
vec3 grating(vec2 hv, vec2 dir, float pitch, float sharp) {
  float u = abs(dot(hv, dir)) * pitch;
  float across = dot(hv, vec2(-dir.y, dir.x));
  float lobe = exp(-across * across * sharp);
  return (spectral(u) + 0.55 * spectral(u * 0.5) + 0.3 * spectral(u / 3.0)) * lobe;
}
/** Thin-film interference for a film nm thick: soft, pastel, angle-led. */
vec3 film(float nm) {
  vec3 phase = TAU * 2.0 * nm / vec3(640.0, 535.0, 455.0);
  return 0.5 - 0.5 * cos(phase);
}

// ── Shared per-fragment state ──────────────────────────────────────────

vec2 gP;      // card plane, long edge = 1, scaled by uFoilScale
vec2 gTl;     // reflection in the card's tangent frame
vec3 gR;      // world reflection
vec3 gT, gB;  // tangent frame
float gNoV;
vec2 gKeyT;   // the key light's direction in the tangent frame
vec2 gFill1, gFill2;

vec2 toTangent(vec3 d) { return vec2(dot(d, gT), dot(d, gB)); }

/** A grating under the whole rig. */
vec3 rig(vec2 tl, vec2 dir, float pitch, float sharp) {
  vec3 c = grating((tl - gKeyT) * 0.5, dir, pitch, sharp)
    + grating((tl - gFill1) * 0.5, dir, pitch, sharp) * 0.34
    + grating((tl - gFill2) * 0.5, dir, pitch, sharp) * 0.3;
  // Overlapping orders wash to white; real foil stays a clean saturated band.
  return max(c - vec3(min(c.r, min(c.g, c.b))) * 0.72, vec3(0.0));
}

/** The flake bed at one scale. */
vec3 flakeLayer(vec2 p, float scale, float spread, float sharp, float keep) {
  vec2 q = p * scale;
  float aa = max(fwidth(q.x), 0.001);
  vec2 cell = floor(q);
  vec3 r = hash3(cell);
  if (r.x > keep) return vec3(0.0);
  vec3 r2 = hash3(cell + 91.7);
  vec2 f = fract(q) - 0.5 - (r2.xy - 0.5) * 0.55;
  float size = mix(0.2, 0.42, r2.z);
  float core = smoothstep(size + aa, size - aa, length(f));
  if (core <= 0.0) return vec3(0.0);
  vec2 n = (vec2(r.y, r.z) - 0.5) * spread;
  vec2 a = gTl - n * 2.0;
  float lit = exp(-dot(a - gKeyT, a - gKeyT) * sharp)
    + 0.45 * exp(-dot(a - gFill1, a - gFill1) * sharp)
    + 0.4 * exp(-dot(a - gFill2, a - gFill2) * sharp);
  vec3 tint = mix(vec3(1.0), spectral(410.0 + 280.0 * r2.x) * 1.6, 0.72);
  return tint * core * lit;
}

vec3 flakes(float density) {
  vec2 p = gP * uFoilScale;
  return flakeLayer(p, 150.0, 1.5, 34.0, density) * 2.6
    + flakeLayer(p + 3.7, 330.0, 1.7, 26.0, density) * 1.7;
}

// ── The foils ──────────────────────────────────────────────────────────

vec3 foilSpectrum() {
  float w = noise(gP * vec2(1.5, 2.2) + 7.0) * 0.7 + noise(gP * vec2(3.1, 4.4) + 3.0) * 0.3;
  vec2 dir = normalize(vec2(1.0, 0.2));
  vec2 t = gTl + (w - 0.5) * vec2(0.32, 0.12);
  float along = dot(gP, dir);
  float ribs = sin(along * 330.0);
  t += dir * ribs * 0.012;
  vec3 c = rig(t, dir, 3000.0, 2.4);
  float pillars = 0.2 + 0.8 * pow(0.5 + 0.5 * cos(TAU * (along * 3.2 + t.x * 1.15)), 2.2);
  return c * pillars * (0.82 + 0.18 * ribs) * 1.9 + studio(gR, 0.3) * 0.06;
}

float stars(vec2 p, float scale, float keep) {
  vec2 q = p * scale;
  float aa = max(fwidth(q.x), 0.001);
  vec3 r = hash3(floor(q));
  if (r.x > keep) return 0.0;
  vec3 r2 = hash3(floor(q) + 13.1);
  vec2 f = fract(q) - 0.5 - (r2.xy - 0.5) * 0.7;
  float d = length(f);
  float core = smoothstep(0.1 + aa, 0.02, d) * (0.3 + r.y * 0.9);
  float glint = exp(-dot(gTl - (r2.yz - 0.5) * 1.5, gTl - (r2.yz - 0.5) * 1.5) * 9.0);
  return core * (0.25 + 3.2 * glint);
}

vec3 foilCosmos() {
  vec2 q = gP * 1.8 + gTl * 0.09;
  float warp = fbm(q * 1.5 + 3.0);
  float n = fbm(q + warp * 1.45);
  float n2 = fbm(q * 2.4 + 21.0 + warp);
  float cloud = smoothstep(0.32, 0.78, n);
  float angle = dot(gTl - gKeyT * 0.5, vec2(0.75, 0.55));
  vec3 neb = film(300.0 + 720.0 * n + 560.0 * angle);
  vec3 deep = vec3(0.012, 0.012, 0.04);
  vec3 c = deep + neb * neb * cloud * (0.3 + 1.5 * n2) * 1.35;
  c += rig(gTl + (n - 0.5) * 0.5, normalize(vec2(0.6, 0.8)), 2500.0, 1.5) * cloud * 0.42;
  c += vec3(0.9, 0.95, 1.0) * stars(gP + gTl * 0.022, 42.0, 0.3);
  c += vec3(1.0, 0.93, 0.85) * stars(gP + gTl * 0.05 + 4.0, 76.0, 0.26) * 0.8;
  c += vec3(0.82, 0.9, 1.0) * stars(gP + gTl * 0.1 + 9.0, 130.0, 0.2) * 0.5;
  return c;
}

vec3 foilRadiant() {
  const float C = 0.7071068;
  vec2 q = mat2(C, C, -C, C) * gP * 34.0;
  vec2 id = floor(q);
  vec2 f = fract(q) - 0.5;
  float odd = mod(id.x + id.y, 2.0);
  vec2 dir = odd < 0.5 ? vec2(C, C) : vec2(-C, C);
  // Each diamond is a shallow pyramid: four facets.
  vec2 facet = (abs(f.x) > abs(f.y) ? vec2(sign(f.x), 0.0) : vec2(0.0, sign(f.y))) * 0.09;
  facet = mat2(C, -C, C, C) * facet;
  float w = fbm(gP * 1.6 + 3.0);
  vec2 t = gTl - facet + (w - 0.5) * 0.28;
  vec3 c = rig(t, dir, 2600.0, 3.2) * 1.9;
  float web = smoothstep(0.5, 0.44, max(abs(f.x), abs(f.y)));
  float streak = pow(max(0.0, 1.0 - abs(dot(t - gKeyT, dir)) * 2.2), 5.0);
  c += vec3(1.0, 0.97, 0.92) * streak * 0.55 * web;
  return c * (0.42 + 0.58 * web) + studio(gR, 0.5) * 0.16;
}

void voronoi(vec2 p, out vec2 cell, out float edge) {
  vec2 n = floor(p);
  vec2 f = p - n;
  float best = 9.0;
  vec2 bestV = vec2(0.0);
  vec2 bestCell = vec2(0.0);
  for (int j = -1; j <= 1; j++) {
    for (int i = -1; i <= 1; i++) {
      vec2 g = vec2(float(i), float(j));
      vec2 v = g + hash3(n + g).xy - f;
      float d = dot(v, v);
      if (d < best) {
        best = d;
        bestV = v;
        bestCell = n + g;
      }
    }
  }
  float e = 9.0;
  for (int j = -2; j <= 2; j++) {
    for (int i = -2; i <= 2; i++) {
      vec2 g = vec2(float(i), float(j));
      vec2 v = g + hash3(n + g).xy - f;
      vec2 diff = v - bestV;
      if (dot(diff, diff) > 1e-5) e = min(e, dot(0.5 * (bestV + v), normalize(diff)));
    }
  }
  cell = bestCell;
  edge = e;
}

vec3 foilIce() {
  vec2 warp = (vec2(noise(gP * 5.0), noise(gP * 5.0 + 17.0)) - 0.5) * 0.09;
  vec2 cell;
  float edge;
  voronoi((gP + warp) * 13.0, cell, edge);
  vec3 r = hash3(cell + 4.0);
  float a = r.x * TAU;
  vec2 dir = vec2(cos(a), sin(a));
  vec2 n = (r.yz - 0.5) * 1.1;
  // Inside a shard the angle drifts a little, as a broken plane would.
  float grain = fbm(gP * 26.0 + r.xy * 40.0);
  vec2 t = gTl - n + (grain - 0.5) * 0.16;
  vec3 c = rig(t, dir, 2300.0, 7.0) * 1.2;
  c = mix(c, vec3(dot(c, vec3(0.33))) * vec3(0.8, 0.92, 1.0), 0.4);
  float flash = exp(-dot(t - gKeyT, t - gKeyT) * 34.0) * (0.45 + 1.1 * grain);
  c += mix(vec3(0.86, 0.94, 1.0), film(320.0 + 900.0 * r.x), 0.55) * flash * 1.9;
  float crack = smoothstep(0.03, 0.0, edge);
  return c * (1.0 - crack * 0.6) + studio(gR, 0.3) * (0.05 + 0.7 * crack);
}

vec3 foilChrome() {
  vec2 p = gP * 2.2;
  const float e = 0.02;
  float h0 = fbm(p);
  vec2 g = vec2(fbm(p + vec2(e, 0.0)) - h0, fbm(p + vec2(0.0, e)) - h0) / e;
  float brush = noise(gP * vec2(5.0, 620.0)) - 0.5;
  vec3 n = normalize(cross(gT, gB) + (gT * g.x + gB * g.y) * 0.05 + gT * brush * 0.012);
  vec3 v = normalize(vec3(0.0, 0.0, uCam) - vP);
  vec3 r = reflect(-v, n);
  float soft = uSoft * 0.42;
  vec3 s = vec3(0.012, 0.0, -0.012);
  vec3 c = vec3(
    studio(normalize(r + vec3(s.x, s.x, 0.0)), soft).r,
    studio(r, soft).g,
    studio(normalize(r + vec3(s.z, s.z, 0.0)), soft).b
  );
  vec3 horizon = vec3(0.1, 0.11, 0.16) * smoothstep(0.018, 0.0, abs(r.y + 0.08));
  // Mirror metal sees the key at full power: hold it just past white.
  c = c / (1.0 + c * 0.32);
  return (c + horizon) * vec3(0.96, 0.97, 1.0) * 1.3 + film(280.0 + 420.0 * dot(r.xy, vec2(0.7, 0.7))) * 0.07;
}

vec3 foilGold() {
  vec2 p = gP * 11.0;
  const float e = 0.03;
  float h = abs(fbm(p) - 0.5);
  vec2 g = vec2(abs(fbm(p + vec2(e, 0.0)) - 0.5) - h, abs(fbm(p + vec2(0.0, e)) - 0.5) - h) / e;
  float seam = smoothstep(0.04, 0.0, h);
  vec3 n = normalize(cross(gT, gB) + (gT * g.x + gB * g.y) * 0.1);
  vec3 v = normalize(vec3(0.0, 0.0, uCam) - vP);
  vec3 r = reflect(-v, n);
  vec3 env = studio(r, 0.1 + uSoft * 0.42);
  float micro = 0.72 + 0.56 * noise(gP * 170.0);
  // Leaf catches the key hard, but must not burn out into plain white.
  env = env / (1.0 + env * 0.45);
  vec3 c = env * micro * 1.5 + vec3(0.13, 0.115, 0.095);
  c *= 1.0 - seam * 0.3;
  c += rig(toTangent(r), normalize(vec2(1.0, 0.45)), 2500.0, 3.0) * 0.14;
  return c;
}

vec3 foilPrism() {
  // Equilateral triangles.
  const float K = 0.8660254;
  vec2 q = gP * 12.0;
  vec2 s = vec2(q.x - q.y / (2.0 * K), q.y / K);
  vec2 id = floor(s);
  vec2 f = s - id;
  float up = step(f.x + f.y, 1.0);
  vec3 r = hash3(id * 2.0 + up);
  float a = r.x * TAU;
  vec2 dir = vec2(cos(a), sin(a));
  vec2 n = (r.yz - 0.5) * 0.72;
  vec2 t = gTl - n;
  // Dispersion: each channel leaves the facet at a slightly different angle.
  vec3 c = vec3(
    rig(t + dir * 0.03, dir, 1900.0, 1.2).r,
    rig(t, dir, 1900.0, 1.2).g,
    rig(t - dir * 0.03, dir, 1900.0, 1.2).b
  ) * 2.3;
  float flash = exp(-dot(t - gKeyT, t - gKeyT) * 8.0);
  vec3 tl = vec3(f.x, f.y, 1.0 - f.x - f.y);
  float e = min(abs(tl.x), min(abs(tl.y), abs(tl.z)));
  float line = smoothstep(0.0, 0.035, e);
  c += vec3(1.0) * flash * 1.5;
  return c * (0.55 + 0.45 * line) + studio(gR, 0.35) * 0.14 + vec3(0.8, 0.86, 1.0) * (1.0 - line) * 0.1;
}

vec3 foilPearl() {
  float w = fbm(gP * 2.1 + 5.0);
  float graze = 1.0 - gNoV;
  float thick = 330.0 + 240.0 * w + 620.0 * graze + 300.0 * dot(gTl, vec2(0.6, 0.4));
  vec3 f = film(thick);
  vec3 soft = mix(vec3(dot(f, vec3(0.33))), f, 0.72);
  float mica = noise(gP * 300.0);
  float sheen = exp(-dot(gTl - gKeyT, gTl - gKeyT) * 1.3);
  return soft * (0.42 + 0.95 * sheen) * (0.9 + 0.2 * mica) + vec3(1.0, 0.98, 0.96) * sheen * 0.32;
}

vec3 foilGlitter() {
  vec2 p = gP;
  vec3 c = flakeLayer(p, 110.0, 2.2, 17.0, 0.95) * 4.2
    + flakeLayer(p + 2.3, 190.0, 2.4, 15.0, 0.95) * 3.4
    + flakeLayer(p + 5.1, 340.0, 2.6, 13.0, 0.95) * 2.6;
  float w = fbm(gP * 2.0);
  c += rig(gTl + (w - 0.5) * 0.45, normalize(vec2(0.5, 0.86)), 2400.0, 1.1) * 0.26;
  return c + studio(gR, 0.7) * 0.2;
}

vec3 foilDisc() {
  vec2 d = gP;
  float len = length(d) + 1e-4;
  vec2 dir = d / len;
  float rings = sin(len * 760.0);
  vec2 t = gTl + dir * rings * 0.006;
  vec3 c = rig(t, dir, 3600.0, 16.0) * 2.5;
  // The bow-tie: the white streak through the centre.
  float streak = exp(-pow(dot(t - gKeyT, vec2(-dir.y, dir.x)), 2.0) * 70.0)
    * exp(-dot(t - gKeyT, t - gKeyT) * 0.9);
  c += vec3(1.0, 0.98, 0.95) * streak * 1.3;
  float track = 0.86 + 0.14 * sin(len * 62.0);
  return c * track + studio(gR, 0.55) * 0.2;
}

vec3 foilSilk() {
  vec2 q = gP * 2.3;
  float wa = fbm(q + 3.0);
  float wb = fbm(q * 1.2 + 11.0);
  vec2 warp = q + vec2(wa, wb) * 2.1;
  float fold = sin(warp.x * 3.1 + warp.y * 1.8);
  float fold2 = cos(warp.x * 1.4 - warp.y * 2.7);
  vec2 tilt = vec2(fold, fold2) * 0.34;
  vec2 t = gTl + tilt;
  float along = dot(t, vec2(0.8, 0.6));
  vec3 f = film(360.0 + 520.0 * along + 200.0 * wa);
  float lit = exp(-dot(t - gKeyT, t - gKeyT) * 0.9);
  vec3 c = f * f * (0.3 + 1.7 * lit) * 1.3;
  c += vec3(1.0, 0.96, 1.0) * pow(lit, 8.0) * 1.0;
  return c + studio(gR, 0.6) * 0.14;
}

vec3 foilGuilloche() {
  vec2 d = gP;
  float r = length(d);
  float th = atan(d.y, d.x);
  float a = sin(r * 92.0 + 4.0 * sin(th * 12.0 + r * 8.0));
  float b = sin(r * 92.0 - 4.0 * sin(th * 12.0 - r * 8.0));
  float aa = max(fwidth(r) * 92.0, 0.01);
  float line = max(smoothstep(0.14 + aa, 0.0, abs(a)), smoothstep(0.14 + aa, 0.0, abs(b)));
  vec2 dir = normalize(vec2(cos(th * 3.0), sin(th * 3.0)) + vec2(0.001));
  vec3 c = rig(gTl + dir * 0.05 * a, dir, 2800.0, 1.0) * 2.5;
  return c * (0.14 + 0.86 * line) + studio(gR, 0.45) * (0.08 + 0.24 * line);
}

vec3 foilById(int id) {
  if (id == 0) return foilSpectrum();
  if (id == 1) return foilCosmos();
  if (id == 2) return foilRadiant();
  if (id == 3) return foilIce();
  if (id == 4) return foilChrome();
  if (id == 5) return foilGold();
  if (id == 6) return foilPrism();
  if (id == 7) return foilPearl();
  if (id == 8) return foilGlitter();
  if (id == 9) return foilDisc();
  if (id == 10) return foilSilk();
  return foilGuilloche();
}

vec3 hueChroma(vec3 c) {
  float lum = dot(c, vec3(0.2126, 0.7152, 0.0722));
  if (uHue != 0.0) {
    // Rotate around the grey axis.
    float a = uHue;
    vec3 k = vec3(0.57735);
    c = c * cos(a) + cross(k, c) * sin(a) + k * dot(k, c) * (1.0 - cos(a));
    c = max(c, vec3(0.0));
  }
  return max(mix(vec3(lum), c, uChroma), vec3(0.0));
}

// ── Materials ──────────────────────────────────────────────────────────

/** Height of the embossing at uv: the drawn map, plus a little from the art. */
float heightAt(sampler2D maps, sampler2D alb, vec2 uv) {
  float drawn = textureLod(maps, uv, 1.1).g;
  vec3 art = textureLod(alb, uv, 3.2).rgb;
  return drawn + dot(art, vec3(0.33)) * 0.22;
}

vec3 shadeFace(sampler2D alb, sampler2D maps, vec3 n0, vec3 v, vec3 foilColor, out vec3 nOut) {
  vec3 albedo = texture(alb, vUv).rgb;
  vec4 m = texture(maps, vUv);
  float h0 = heightAt(maps, alb, vUv);
  float hx = heightAt(maps, alb, vUv + vec2(uTexel.x * 2.0, 0.0));
  float hy = heightAt(maps, alb, vUv + vec2(0.0, uTexel.y * 2.0));
  float side = uPart == 1 ? -1.0 : 1.0;
  vec2 grad = vec2(hx - h0, hy - h0) * uRelief * 0.8;
  vec3 n = normalize(n0 - gT * grad.x - gB * grad.y);
  nOut = n;

  float bare = m.r * uFrameFoil;
  float through = m.b * uArtFoil;

  vec3 r = reflect(-v, n);
  float noV = max(dot(n, v), 0.0);
  float keyLit = max(dot(n, normalize(vec3(uKey, 1.0))), 0.0);
  float hemi = 0.5 + 0.5 * n.y;

  // The print: lit paper, dimmed where metal replaces it.
  float metal = clamp(bare * 0.88 + through * 0.26, 0.0, 0.92);
  vec3 diffuse = albedo * (uAmbient * (0.82 + 0.18 * hemi) + 0.22 * keyLit * uKeyColor);
  vec3 c = diffuse * (1.0 - metal);

  // Bare foil takes the hue of what's painted there, never its darkness.
  float top = max(albedo.r, max(albedo.g, albedo.b));
  vec3 hueOf = albedo / max(top, 0.05);
  vec3 stamped = mix(vec3(1.0), hueOf, smoothstep(0.08, 0.5, top) * 0.82);
  // Metal never goes fully dark: a silver floor under the colour.
  c += (foilColor + vec3(0.075) + studio(r, 0.8) * 0.07) * stamped * bare;
  // Through ink: dark ink stops the foil, light ink lets it past, and the
  // art's own colour survives at the highlights (the classic dodge look).
  float lum = dot(albedo, vec3(0.2126, 0.7152, 0.0722));
  vec3 ink = pow(albedo, vec3(0.8)) * 1.25;
  c += foilColor * ink * through;
  c += albedo * dot(foilColor, vec3(0.33)) * through * (0.2 + lum * 0.6);

  // Clear coat.
  float fres = 0.96 * pow(1.0 - noV, 5.0);
  vec3 coat = studio(r, 0.02 + uSoft * 0.25);
  // Over black ink a wide coat reads as grey fog: there it stays a small,
  // defined reflection, and leans on the lit print everywhere else.
  float coatGain = uGlare * (fres + 0.075 * mix(0.2, 1.0, smoothstep(0.0, 0.5, lum + bare)));
  c += coat * coatGain;
  return c;
}

void main() {
  vec3 v = normalize(vec3(0.0, 0.0, uCam) - vP);
  // No card is dead flat: a slight bow spreads the reflection across the face,
  // so a glare and a rainbow fit on it instead of filling or missing it.
  vec3 n0 = normalize(vN);
  gT = uRot * vec3(uPart == 1 ? -1.0 : 1.0, 0.0, 0.0);
  gB = uRot * vec3(0.0, 1.0, 0.0);

  if (uPart == 2) {
    // The side wall: a laminate — sheet, core, sheet.
    vec3 r = reflect(-v, n0);
    float band = abs(vUv.y - 0.5) * 2.0;
    float sheet = smoothstep(0.42, 0.56, band);
    vec3 paper = mix(uEdgeColor, vec3(1.0), 0.28);
    vec3 base = mix(uEdgeColor, paper, sheet);
    float noV = max(dot(n0, v), 0.0);
    vec3 c = base * (0.32 * uAmbient + 0.3 * max(dot(n0, normalize(vec3(uKey, 1.0))), 0.0));
    c += studio(r, 0.3) * (0.35 + 0.65 * pow(1.0 - noV, 3.0));
    c += film(380.0 + 500.0 * noV) * 0.09;
    outColor = vec4(c, 1.0);
    return;
  }

  vec2 local = vLocal.xy;
  n0 = normalize(n0 + (gT * (uPart == 1 ? -local.x : local.x) + gB * local.y) * BOW);
  gP = (uPart == 1 ? vec2(-local.x, local.y) : local) / uFoilScale;

  // Everything the foils read is derived from the (embossed) normal.
  vec3 keyDir = normalize(vec3(uKey, 1.0));
  gKeyT = toTangent(keyDir);
  gFill1 = toTangent(normalize(vec3(-0.62, 0.42, 1.0)));
  gFill2 = toTangent(normalize(vec3(0.68, -0.34, 1.0)));

  // First the emboss for the foil too — from the sheet shown most.
  float hA = textureLod(uMapB, vUv, 1.1).g;
  float hxB = textureLod(uMapB, vUv + vec2(uTexel.x * 2.0, 0.0), 1.1).g;
  float hyB = textureLod(uMapB, vUv + vec2(0.0, uTexel.y * 2.0), 1.1).g;
  vec3 nFoil = normalize(n0 - (gT * (hxB - hA) + gB * (hyB - hA)) * uRelief * 0.8);
  gR = reflect(-v, nFoil);
  gNoV = max(dot(nFoil, v), 0.0);
  gTl = toTangent(gR);

  vec3 foilC = foilById(uFoilB);
  if (uFoilMix < 0.999) foilC = mix(foilById(uFoilA), foilC, uFoilMix);
  // Flakes live on the flat face: on the bevel the normal sweeps through
  // every angle and they would read as a string of beads.
  float face = smoothstep(0.86, 0.995, dot(normalize(vN), cross(gT, gB)) * (uPart == 1 ? -1.0 : 1.0));
  foilC += flakes(0.62) * uSparkle * (0.7 + uMotion * 1.1) * face;
  // The bevel keeps the coat's clean rim light, with only a trace of the foil.
  foilC *= mix(0.2, 1.0, face);
  foilC = hueChroma(foilC) * uFoilGain * uFoilTint;
  foilC *= 0.9 + uMotion * 0.45;

  vec3 n;
  vec3 c = shadeFace(uAlbB, uMapB, n0, v, foilC, n);
  if (uSheetMix < 0.999) {
    vec3 prev = shadeFace(uAlbA, uMapA, n0, v, foilC, n);
    c = mix(prev, c, smoothstep(0.0, 1.0, uSheetMix));
  }
  outColor = vec4(c, 1.0);
}`;

export const FULLSCREEN_VERTEX = /* glsl */ `#version 300 es
precision highp float;
out vec2 vUv;
void main() {
  vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2);
  vUv = p;
  gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);
}`;

/**
 * The card's silhouette, for the stage: drawn small with the card's own mesh
 * and pose, then blurred down a pyramid. The glow and the contact shadow are
 * read from it, so they follow the real outline — the tilt, the ticket's
 * bites, the badge's slot — and never a box around the card (owner,
 * 2026-11-21). It carries the print's broad colour too (premultiplied by the
 * coverage), so the light the card spills onto the stage is its own.
 */
export const MASK_FRAGMENT = /* glsl */ `#version 300 es
precision highp float;
in vec2 vUv;
out vec4 outColor;
uniform sampler2D uAlb;
uniform float uWeight;    // 1 / the pyramid's levels: the sum stays under 1
void main() {
  vec3 art = textureLod(uAlb, vUv, 6.0).rgb;
  outColor = vec4(art, 1.0) * uWeight;
}`;

/** The stage: a vignetted backdrop, the card's light spilling onto it, and its shadow. */
export const STAGE_FRAGMENT = /* glsl */ `#version 300 es
precision highp float;
in vec2 vUv;
out vec4 outColor;
uniform vec3 uStage;
uniform vec3 uGlowColor;
uniform float uGlow;
uniform float uTransparent;
uniform sampler2D uMask;  // the blurred silhouette: rgb the print's colour, a about 1 inside
uniform vec2 uDrop;       // how far below the card its shadow falls, in uv
void main() {
  vec4 near = texture(uMask, vUv);
  vec4 low = texture(uMask, vUv + uDrop);
  float cover = clamp(near.a, 0.0, 1.0);
  // The print's hue at full brightness, leaning to the glow colour where the
  // art is dark or grey (no hue worth spilling there).
  vec3 art = near.rgb / max(near.a, 1e-4);
  float top = max(art.r, max(art.g, art.b));
  vec3 hue = art / max(top, 1e-4);
  float sat = top > 1e-3 ? 1.0 - min(art.r, min(art.g, art.b)) / top : 0.0;
  float glowLum = max(uGlowColor.r, max(uGlowColor.g, uGlowColor.b));
  vec3 tint = mix(uGlowColor, hue * glowLum, smoothstep(0.1, 0.5, sat) * smoothstep(0.004, 0.04, top) * 0.7);
  // A thin light hugging the outline, and a wide, faint spill around it.
  float hug = pow(cover, 2.2);
  float spill = cover * (1.0 - cover * 0.35);
  vec3 glow = tint * (hug * 0.14 + spill * 0.11) * uGlow;
  // Light from above throws the shadow a little down: soft, never a band.
  float shadow = pow(clamp(low.a, 0.0, 1.0), 1.4) * 0.55;
  float vig = 1.0 - 0.42 * smoothstep(0.35, 1.6, length(vUv * 2.0 - 1.0));
  vec3 stage = uStage * vig * (1.0 - shadow);
  if (uTransparent > 0.5) {
    float a = clamp(max(glow.r, max(glow.g, glow.b)), 0.0, 1.0);
    outColor = vec4(glow, a);
    return;
  }
  outColor = vec4(stage + glow, 1.0);
}`;

export const BRIGHT_FRAGMENT = /* glsl */ `#version 300 es
precision highp float;
in vec2 vUv;
out vec4 outColor;
uniform sampler2D uTex;
uniform float uThreshold;
void main() {
  vec3 c = texture(uTex, vUv).rgb;
  float b = max(c.r, max(c.g, c.b));
  float knee = uThreshold * 0.5;
  float soft = clamp(b - uThreshold + knee, 0.0, 2.0 * knee);
  soft = soft * soft / (4.0 * knee + 1e-4);
  float w = max(soft, b - uThreshold) / max(b, 1e-4);
  outColor = vec4(min(c * w, vec3(12.0)), 1.0);
}`;

/**
 * A 13-tap downsample and a 9-tap tent upsample (soft, no box shimmer). They
 * carry alpha too: the silhouette pyramid keeps its coverage there.
 */
export const DOWN_FRAGMENT = /* glsl */ `#version 300 es
precision highp float;
in vec2 vUv;
out vec4 outColor;
uniform sampler2D uTex;
uniform vec2 uStep;
void main() {
  vec4 c = texture(uTex, vUv) * 0.25;
  c += texture(uTex, vUv + uStep * vec2(-1.0, -1.0)) * 0.1875;
  c += texture(uTex, vUv + uStep * vec2(1.0, -1.0)) * 0.1875;
  c += texture(uTex, vUv + uStep * vec2(-1.0, 1.0)) * 0.1875;
  c += texture(uTex, vUv + uStep * vec2(1.0, 1.0)) * 0.1875;
  outColor = c;
}`;

export const UP_FRAGMENT = /* glsl */ `#version 300 es
precision highp float;
in vec2 vUv;
out vec4 outColor;
uniform sampler2D uTex;
uniform vec2 uStep;
void main() {
  vec4 c = texture(uTex, vUv) * 4.0;
  c += texture(uTex, vUv + uStep * vec2(-1.0, 0.0)) * 2.0;
  c += texture(uTex, vUv + uStep * vec2(1.0, 0.0)) * 2.0;
  c += texture(uTex, vUv + uStep * vec2(0.0, -1.0)) * 2.0;
  c += texture(uTex, vUv + uStep * vec2(0.0, 1.0)) * 2.0;
  c += texture(uTex, vUv + uStep * vec2(-1.0, -1.0));
  c += texture(uTex, vUv + uStep * vec2(1.0, -1.0));
  c += texture(uTex, vUv + uStep * vec2(-1.0, 1.0));
  c += texture(uTex, vUv + uStep * vec2(1.0, 1.0));
  outColor = c / 16.0;
}`;

/** Tone map only the highlights, so the printed art keeps its colours. */
export const COMPOSITE_FRAGMENT = /* glsl */ `#version 300 es
precision highp float;
in vec2 vUv;
out vec4 outColor;
uniform sampler2D uTex;
uniform sampler2D uBloom;
uniform float uBloomGain;
vec3 neutral(vec3 c) {
  const float start = 0.76;
  const float desat = 0.16;
  float x = min(c.r, min(c.g, c.b));
  float off = x < 0.08 ? x - 6.25 * x * x : 0.04;
  c -= off;
  float peak = max(c.r, max(c.g, c.b));
  if (peak < start) return c;
  float d = 1.0 - start;
  float np = 1.0 - d * d / (peak + d - start);
  c *= np / peak;
  float g = 1.0 - 1.0 / (desat * (peak - np) + 1.0);
  return mix(c, vec3(np), g);
}
vec3 toSrgb(vec3 c) {
  c = clamp(c, 0.0, 1.0);
  return mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c));
}
float ign(vec2 p) {
  return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715))));
}
void main() {
  vec4 src = texture(uTex, vUv);
  vec3 bloom = texture(uBloom, vUv).rgb * uBloomGain;
  vec3 c = neutral(src.rgb + bloom);
  float a = clamp(max(src.a, max(bloom.r, max(bloom.g, bloom.b))), 0.0, 1.0);
  // Premultiplied: colour stays as rendered, alpha only where stage is off.
  vec3 s = toSrgb(c) + (ign(gl_FragCoord.xy) - 0.5) / 255.0;
  outColor = vec4(s, a);
}`;

