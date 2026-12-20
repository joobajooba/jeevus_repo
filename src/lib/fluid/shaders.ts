/*
 * Fluid — the GLSL passes of the stable-fluids simulation: advection,
 * divergence, Jacobi pressure, curl / vorticity, splats, bloom, sunrays and
 * the display pass.
 *
 * Notes (marked "getlayers:" in place):
 *   - splat: the dye's alpha accumulates ink density (`density`), so the
 *     "paint" blend can recover the exact palette colour (rgb / a);
 *   - display: shading / bloom / sunrays are weights (0–1) instead of
 *     #defines, so a toggle fades instead of snapping, plus the "paint"
 *     blend (opaque ink over a light stage) mixed in by `paint`;
 *   - no checkerboard pass (the transparent stage shows the page);
 *   - display: a clean grade (vivid hue, an exposure curve, a toe that
 *     clears the faint film of old dye) and the dither after the gamma
 *     curve, not before it (owner, 2026-11-21: "the presets look dirty").
 *
 * GLSL ES 1.00 — WebGL2 compiles it as is.
 */

export const BASE_VERTEX = `
    precision highp float;

    attribute vec2 aPosition;
    varying vec2 vUv;
    varying vec2 vL;
    varying vec2 vR;
    varying vec2 vT;
    varying vec2 vB;
    uniform vec2 texelSize;

    void main () {
        vUv = aPosition * 0.5 + 0.5;
        vL = vUv - vec2(texelSize.x, 0.0);
        vR = vUv + vec2(texelSize.x, 0.0);
        vT = vUv + vec2(0.0, texelSize.y);
        vB = vUv - vec2(0.0, texelSize.y);
        gl_Position = vec4(aPosition, 0.0, 1.0);
    }
`;

export const BLUR_VERTEX = `
    precision highp float;

    attribute vec2 aPosition;
    varying vec2 vUv;
    varying vec2 vL;
    varying vec2 vR;
    uniform vec2 texelSize;

    void main () {
        vUv = aPosition * 0.5 + 0.5;
        float offset = 1.33333333;
        vL = vUv - texelSize * offset;
        vR = vUv + texelSize * offset;
        gl_Position = vec4(aPosition, 0.0, 1.0);
    }
`;

export const BLUR = `
    precision mediump float;
    precision mediump sampler2D;

    varying vec2 vUv;
    varying vec2 vL;
    varying vec2 vR;
    uniform sampler2D uTexture;

    void main () {
        vec4 sum = texture2D(uTexture, vUv) * 0.29411764;
        sum += texture2D(uTexture, vL) * 0.35294117;
        sum += texture2D(uTexture, vR) * 0.35294117;
        gl_FragColor = sum;
    }
`;

export const COPY = `
    precision mediump float;
    precision mediump sampler2D;

    varying highp vec2 vUv;
    uniform sampler2D uTexture;

    void main () {
        gl_FragColor = texture2D(uTexture, vUv);
    }
`;

export const CLEAR = `
    precision mediump float;
    precision mediump sampler2D;

    varying highp vec2 vUv;
    uniform sampler2D uTexture;
    uniform float value;

    void main () {
        gl_FragColor = value * texture2D(uTexture, vUv);
    }
`;

export const COLOR = `
    precision mediump float;

    uniform vec4 color;

    void main () {
        gl_FragColor = color;
    }
`;

// getlayers: weights instead of #ifdef SHADING / BLOOM / SUNRAYS, plus the
// "paint" blend. With shading = bloom = sunrays = 1 and paint = 0 this is the
// plain additive display.
export const DISPLAY = `
    precision highp float;
    precision highp sampler2D;

    varying vec2 vUv;
    varying vec2 vL;
    varying vec2 vR;
    varying vec2 vT;
    varying vec2 vB;
    uniform sampler2D uTexture;
    uniform sampler2D uBloom;
    uniform sampler2D uSunrays;
    uniform sampler2D uDithering;
    uniform vec2 ditherScale;
    uniform vec2 texelSize;
    uniform float shading;
    uniform float bloomMix;
    uniform float sunraysMix;
    uniform float paint;
    uniform float inkDensity;

    vec3 linearToGamma (vec3 color) {
        color = max(color, vec3(0));
        return max(1.055 * pow(color, vec3(0.416666667)) - 0.055, vec3(0));
    }

    // getlayers: the clean grade (owner, 2026-11-21: "the presets look
    // dirty"). Raw dye is light: where it thins out it shows as a dim copy of
    // its colour — dim yellow and orange read as olive and brown — and the
    // residue of every old splat lies over the whole stage as a murky film,
    // while overlapping hues add toward grey. So: the hue is pushed away
    // from grey (VIVID), its level runs through an exposure curve so thin
    // dye is bright colour, not dark colour (EXPOSURE), and the faint film
    // below TOE fades out to the clean stage.
    const vec3 LUMA = vec3(0.2126, 0.7152, 0.0722);
    const float VIVID = 1.35;
    const float EXPOSURE = 2.0;
    const float TOE0 = 0.025;
    const float TOE1 = 0.11;

    vec3 vivid (vec3 hue) {
        hue = max(mix(vec3(dot(hue, LUMA)), hue, VIVID), 0.0);
        return hue / max(max(hue.r, max(hue.g, hue.b)), 0.0001);
    }

    void main () {
        vec4 dye = texture2D(uTexture, vUv);
        vec3 c = dye.rgb;

        vec3 lc = texture2D(uTexture, vL).rgb;
        vec3 rc = texture2D(uTexture, vR).rgb;
        vec3 tc = texture2D(uTexture, vT).rgb;
        vec3 bc = texture2D(uTexture, vB).rgb;

        float dx = length(rc) - length(lc);
        float dy = length(tc) - length(bc);

        vec3 n = normalize(vec3(dx, dy, length(texelSize)));
        vec3 l = vec3(0.0, 0.0, 1.0);

        float diffuse = mix(1.0, clamp(dot(n, l) + 0.7, 0.7, 1.0), shading);
        c *= diffuse;

        vec3 bloom = texture2D(uBloom, vUv).rgb * bloomMix;

        float sunrays = mix(1.0, texture2D(uSunrays, vUv).r, sunraysMix);
        c *= sunrays;
        bloom *= sunrays;

        // getlayers: the clean grade (see vivid()).
        float level = max(c.r, max(c.g, c.b));
        c = vivid(c / max(level, 0.0001))
            * (1.0 - exp(-level * EXPOSURE))
            * smoothstep(TOE0, TOE1, level);

        // getlayers: the dither goes on after the gamma curve, at half a
        // step. Adding ±1/255 before linearToGamma would lift
        // it to about ±13/255: a grain over the whole dark stage.
        float noise = texture2D(uDithering, vUv * ditherScale).r;
        noise = noise * 2.0 - 1.0;
        bloom = linearToGamma(bloom) * bloomMix;
        c += bloom;

        // getlayers: a hue-preserving soft clip. Stirring hard piles dye up
        // past 1, and each channel then clipped to 1 — the colour burned out
        // to white. Above the knee the peak eases toward 1 and the whole
        // colour scales with it, so dense dye stays saturated.
        float peak = max(c.r, max(c.g, c.b));
        const float KNEE = 0.72;
        if (peak > KNEE) {
            float soft = KNEE + (1.0 - KNEE) * (1.0 - exp(-(peak - KNEE) / (1.0 - KNEE)));
            c *= soft / peak;
        }

        c = max(c + noise * (0.5 / 255.0) * bloomMix, 0.0);

        float a = max(c.r, max(c.g, c.b));
        vec4 glow = vec4(c, a);

        // getlayers: "paint" — the dye as opaque ink: its own colour
        // (rgb / accumulated density) with coverage 1 - e^(-density).
        float d = max(dye.a, 0.0);
        vec3 ink = clamp(dye.rgb / max(d, 0.0001), 0.0, 1.0);
        // getlayers: the clean grade for ink too — mixed ink keeps its
        // colour, and the faintest wash leaves the paper clean.
        float inkTop = max(ink.r, max(ink.g, ink.b));
        ink = vivid(ink / max(inkTop, 0.0001)) * inkTop * diffuse;
        float cover = 1.0 - exp(-d * inkDensity);
        cover *= smoothstep(0.02, 0.12, cover);
        vec4 painted = vec4(ink * cover, cover);

        gl_FragColor = mix(glow, painted, paint);
    }
`;

export const BLOOM_PREFILTER = `
    precision mediump float;
    precision mediump sampler2D;

    varying vec2 vUv;
    uniform sampler2D uTexture;
    uniform vec3 curve;
    uniform float threshold;

    void main () {
        vec3 c = texture2D(uTexture, vUv).rgb;
        float br = max(c.r, max(c.g, c.b));
        float rq = clamp(br - curve.x, 0.0, curve.y);
        rq = curve.z * rq * rq;
        c *= max(rq, br - threshold) / max(br, 0.0001);
        gl_FragColor = vec4(c, 0.0);
    }
`;

export const BLOOM_BLUR = `
    precision mediump float;
    precision mediump sampler2D;

    varying vec2 vL;
    varying vec2 vR;
    varying vec2 vT;
    varying vec2 vB;
    uniform sampler2D uTexture;

    void main () {
        vec4 sum = vec4(0.0);
        sum += texture2D(uTexture, vL);
        sum += texture2D(uTexture, vR);
        sum += texture2D(uTexture, vT);
        sum += texture2D(uTexture, vB);
        sum *= 0.25;
        gl_FragColor = sum;
    }
`;

export const BLOOM_FINAL = `
    precision mediump float;
    precision mediump sampler2D;

    varying vec2 vL;
    varying vec2 vR;
    varying vec2 vT;
    varying vec2 vB;
    uniform sampler2D uTexture;
    uniform float intensity;

    void main () {
        vec4 sum = vec4(0.0);
        sum += texture2D(uTexture, vL);
        sum += texture2D(uTexture, vR);
        sum += texture2D(uTexture, vT);
        sum += texture2D(uTexture, vB);
        sum *= 0.25;
        gl_FragColor = sum * intensity;
    }
`;

export const SUNRAYS_MASK = `
    precision highp float;
    precision highp sampler2D;

    varying vec2 vUv;
    uniform sampler2D uTexture;

    void main () {
        vec4 c = texture2D(uTexture, vUv);
        float br = max(c.r, max(c.g, c.b));
        c.a = 1.0 - min(max(br * 20.0, 0.0), 0.8);
        gl_FragColor = c;
    }
`;

export const SUNRAYS = `
    precision highp float;
    precision highp sampler2D;

    varying vec2 vUv;
    uniform sampler2D uTexture;
    uniform float weight;

    #define ITERATIONS 16

    void main () {
        float Density = 0.3;
        float Decay = 0.95;
        float Exposure = 0.7;

        vec2 coord = vUv;
        vec2 dir = vUv - 0.5;

        dir *= 1.0 / float(ITERATIONS) * Density;
        float illuminationDecay = 1.0;

        float color = texture2D(uTexture, vUv).a;

        for (int i = 0; i < ITERATIONS; i++)
        {
            coord -= dir;
            float col = texture2D(uTexture, coord).a;
            color += col * illuminationDecay * weight;
            illuminationDecay *= Decay;
        }

        gl_FragColor = vec4(color * Exposure, 0.0, 0.0, 1.0);
    }
`;

// getlayers: `density` accumulates in alpha (a plain splat would write 1.0).
export const SPLAT = `
    precision highp float;
    precision highp sampler2D;

    varying vec2 vUv;
    uniform sampler2D uTarget;
    uniform float aspectRatio;
    uniform vec3 color;
    uniform float density;
    uniform vec2 point;
    uniform float radius;

    void main () {
        vec2 p = vUv - point.xy;
        p.x *= aspectRatio;
        float falloff = exp(-dot(p, p) / radius);
        vec3 splat = falloff * color;
        vec4 base = texture2D(uTarget, vUv);
        gl_FragColor = vec4(base.xyz + splat, base.w + falloff * density);
    }
`;

export const ADVECTION = `
    precision highp float;
    precision highp sampler2D;

    varying vec2 vUv;
    uniform sampler2D uVelocity;
    uniform sampler2D uSource;
    uniform vec2 texelSize;
    uniform vec2 dyeTexelSize;
    uniform float dt;
    uniform float dissipation;

    vec4 bilerp (sampler2D sam, vec2 uv, vec2 tsize) {
        vec2 st = uv / tsize - 0.5;

        vec2 iuv = floor(st);
        vec2 fuv = fract(st);

        vec4 a = texture2D(sam, (iuv + vec2(0.5, 0.5)) * tsize);
        vec4 b = texture2D(sam, (iuv + vec2(1.5, 0.5)) * tsize);
        vec4 c = texture2D(sam, (iuv + vec2(0.5, 1.5)) * tsize);
        vec4 d = texture2D(sam, (iuv + vec2(1.5, 1.5)) * tsize);

        return mix(mix(a, b, fuv.x), mix(c, d, fuv.x), fuv.y);
    }

    void main () {
    #ifdef MANUAL_FILTERING
        vec2 coord = vUv - dt * bilerp(uVelocity, vUv, texelSize).xy * texelSize;
        vec4 result = bilerp(uSource, coord, dyeTexelSize);
    #else
        vec2 coord = vUv - dt * texture2D(uVelocity, vUv).xy * texelSize;
        vec4 result = texture2D(uSource, coord);
    #endif
        float decay = 1.0 + dissipation * dt;
        gl_FragColor = result / decay;
    }`;

export const DIVERGENCE = `
    precision mediump float;
    precision mediump sampler2D;

    varying highp vec2 vUv;
    varying highp vec2 vL;
    varying highp vec2 vR;
    varying highp vec2 vT;
    varying highp vec2 vB;
    uniform sampler2D uVelocity;

    void main () {
        float L = texture2D(uVelocity, vL).x;
        float R = texture2D(uVelocity, vR).x;
        float T = texture2D(uVelocity, vT).y;
        float B = texture2D(uVelocity, vB).y;

        vec2 C = texture2D(uVelocity, vUv).xy;
        if (vL.x < 0.0) { L = -C.x; }
        if (vR.x > 1.0) { R = -C.x; }
        if (vT.y > 1.0) { T = -C.y; }
        if (vB.y < 0.0) { B = -C.y; }

        float div = 0.5 * (R - L + T - B);
        gl_FragColor = vec4(div, 0.0, 0.0, 1.0);
    }
`;

export const CURL = `
    precision mediump float;
    precision mediump sampler2D;

    varying highp vec2 vUv;
    varying highp vec2 vL;
    varying highp vec2 vR;
    varying highp vec2 vT;
    varying highp vec2 vB;
    uniform sampler2D uVelocity;

    void main () {
        float L = texture2D(uVelocity, vL).y;
        float R = texture2D(uVelocity, vR).y;
        float T = texture2D(uVelocity, vT).x;
        float B = texture2D(uVelocity, vB).x;
        float vorticity = R - L - T + B;
        gl_FragColor = vec4(0.5 * vorticity, 0.0, 0.0, 1.0);
    }
`;

export const VORTICITY = `
    precision highp float;
    precision highp sampler2D;

    varying vec2 vUv;
    varying vec2 vL;
    varying vec2 vR;
    varying vec2 vT;
    varying vec2 vB;
    uniform sampler2D uVelocity;
    uniform sampler2D uCurl;
    uniform float curl;
    uniform float dt;

    void main () {
        float L = texture2D(uCurl, vL).x;
        float R = texture2D(uCurl, vR).x;
        float T = texture2D(uCurl, vT).x;
        float B = texture2D(uCurl, vB).x;
        float C = texture2D(uCurl, vUv).x;

        vec2 force = 0.5 * vec2(abs(T) - abs(B), abs(R) - abs(L));
        force /= length(force) + 0.0001;
        force *= curl * C;
        force.y *= -1.0;

        vec2 velocity = texture2D(uVelocity, vUv).xy;
        velocity += force * dt;
        velocity = min(max(velocity, -1000.0), 1000.0);
        gl_FragColor = vec4(velocity, 0.0, 1.0);
    }
`;

export const PRESSURE = `
    precision mediump float;
    precision mediump sampler2D;

    varying highp vec2 vUv;
    varying highp vec2 vL;
    varying highp vec2 vR;
    varying highp vec2 vT;
    varying highp vec2 vB;
    uniform sampler2D uPressure;
    uniform sampler2D uDivergence;

    void main () {
        float L = texture2D(uPressure, vL).x;
        float R = texture2D(uPressure, vR).x;
        float T = texture2D(uPressure, vT).x;
        float B = texture2D(uPressure, vB).x;
        float C = texture2D(uPressure, vUv).x;
        float divergence = texture2D(uDivergence, vUv).x;
        float pressure = (L + R + B + T - divergence) * 0.25;
        gl_FragColor = vec4(pressure, 0.0, 0.0, 1.0);
    }
`;

export const GRADIENT_SUBTRACT = `
    precision mediump float;
    precision mediump sampler2D;

    varying highp vec2 vUv;
    varying highp vec2 vL;
    varying highp vec2 vR;
    varying highp vec2 vT;
    varying highp vec2 vB;
    uniform sampler2D uPressure;
    uniform sampler2D uVelocity;

    void main () {
        float L = texture2D(uPressure, vL).x;
        float R = texture2D(uPressure, vR).x;
        float T = texture2D(uPressure, vT).x;
        float B = texture2D(uPressure, vB).x;
        vec2 velocity = texture2D(uVelocity, vUv).xy;
        velocity.xy -= vec2(R - L, T - B);
        gl_FragColor = vec4(velocity, 0.0, 1.0);
    }
`;
