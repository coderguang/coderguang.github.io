/**
 * Pixel-Level Genshin Impact Max-Settings WebGL2 Shaders (GLSL ES 3.00)
 * - Pass 0: 2048x2048 Real-Time Directional Sun Shadow Map (w/ Alpha-Cutout Dappled Leaf Shadows)
 * - Shared 9-Tap Poisson PCF Shadow Receiver + Genshin Iconic Cool-Indigo Shadow Tint
 * - Procedural 256px/512px Mipmapped Albedo + Normal Maps (Triplanar Rock, Painterly Grass, Cobblestone, Timber)
 * - Alpha-Cutout Painted Leaf-Card Foliage Shader w/ Bent Canopy Normals & Subsurface Sun Backlighting
 * - Ground-Blended Slender Wind-Rippled Grass & Delicate Wildflowers Receiving Real-Time Shadows
 * - Voronoi Caustic + Normal-Mapped Crystal Lake Water & Waterfall Cascade
 * - Screen-Space Volumetric Sun God-Rays + Split-Tone Genshin ACES Color Grading + FXAA 3.11
 */

const GLSL_NOISE = /* glsl */ `
float hash21(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

float noise2(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(hash21(i), hash21(i + vec2(1.0, 0.0)), u.x),
    mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), u.x),
    u.y
  );
}

float fbm4(vec2 p) {
  float v = 0.0;
  float a = 0.5;
  mat2 rot = mat2(0.8, 0.6, -0.6, 0.8);
  for (int i = 0; i < 4; i++) {
    v += a * noise2(p);
    p = rot * p * 2.03;
    a *= 0.5;
  }
  return v;
}

float cloudShadowAt(vec2 xz, float t) {
  vec2 uv = xz * 0.009 + vec2(t * 0.011, -t * 0.008) * 18.0;
  float c = fbm4(uv);
  return mix(0.72, 1.0, smoothstep(0.45, 0.68, c));
}

vec3 biomeGrassPalette(vec2 xz) {
  float r = length(xz);
  float ang = atan(xz.y, xz.x);
  float nMacro = fbm4(xz * 0.028 + vec2(3.1, -2.4));
  float nMicro = noise2(xz * 0.34);

  // Authentic Genshin Impact Mondstadt Vibrant Emerald-Lime & Liyue Autumn Palettes
  vec3 emerald = mix(vec3(0.16, 0.48, 0.22), vec3(0.46, 0.76, 0.20), nMacro * 0.72 + nMicro * 0.28);
  vec3 pineTurf = mix(vec3(0.11, 0.36, 0.22), vec3(0.28, 0.56, 0.24), nMacro * 0.7 + nMicro * 0.3);
  vec3 autumnTurf = mix(vec3(0.48, 0.38, 0.12), vec3(0.72, 0.50, 0.14), nMacro * 0.75 + nMicro * 0.25);
  vec3 jadeTurf = mix(vec3(0.15, 0.44, 0.26), vec3(0.32, 0.62, 0.28), nMacro * 0.7 + nMicro * 0.3);
  vec3 shoreMeadow = mix(vec3(0.18, 0.52, 0.24), vec3(0.42, 0.70, 0.22), nMacro * 0.7 + nMicro * 0.3);

  float wPine = smoothstep(0.3, 0.85, cos(ang - (-1.5708)));
  float wMeadow = smoothstep(0.3, 0.85, cos(ang - (-0.3142)));
  float wMaple = smoothstep(0.3, 0.85, cos(ang - 0.9425));
  float wKarst = smoothstep(0.3, 0.85, cos(ang - 2.1991));
  float wCove = smoothstep(0.3, 0.85, cos(ang - (-2.8274)));

  vec3 col = emerald;
  col = mix(col, pineTurf, wPine * 0.75);
  col = mix(col, emerald * vec3(1.06, 1.08, 0.94), wMeadow * 0.65);
  col = mix(col, autumnTurf, wMaple * 0.85);
  col = mix(col, jadeTurf, wKarst * 0.72);
  col = mix(col, shoreMeadow, wCove * 0.65);

  float isl = 1.0 - smoothstep(10.0, 18.0, r);
  float petal = smoothstep(0.74, 0.88, noise2(xz * 1.15)) * isl;
  col = mix(col, mix(vec3(0.24, 0.58, 0.24), vec3(0.98, 0.72, 0.84), petal * 0.55), isl);
  return col;
}
`;

const GLSL_SHADOW = /* glsl */ `
uniform highp sampler2DShadow uTexShadow;
uniform mat4 uLightViewProj;
uniform float uShadowTexel;

const vec2 POISSON_9[9] = vec2[9](
  vec2(0.0, 0.0), vec2(-0.69, 0.41), vec2(0.54, 0.72),
  vec2(-0.82, -0.36), vec2(0.18, -0.88), vec2(0.87, -0.22),
  vec2(-0.24, 0.91), vec2(-0.41, -0.76), vec2(0.62, 0.14)
);

float sampleSunShadow(vec3 worldPos, vec3 N, vec3 L) {
  float ndotl = max(dot(N, L), 0.0);
  vec3 biased = worldPos + N * (0.09 + 0.18 * (1.0 - ndotl));
  vec4 lp = uLightViewProj * vec4(biased, 1.0);
  vec3 proj = (lp.xyz / max(abs(lp.w), 1e-4)) * 0.5 + 0.5;
  if (proj.z > 0.998 || proj.z < 0.002) return 1.0;

  float edgeDist = max(abs(proj.x - 0.5), abs(proj.y - 0.5));
  float edgeFade = 1.0 - smoothstep(0.42, 0.495, edgeDist);
  if (edgeFade <= 0.001) return 1.0;

  float spread = uShadowTexel * 1.75;
  float sum = 0.0;
  for (int i = 0; i < 9; i++) {
    sum += texture(uTexShadow, vec3(proj.xy + POISSON_9[i] * spread, proj.z - 0.00055));
  }
  return mix(1.0, sum / 9.0, edgeFade);
}
`;

export const FULLSCREEN_VERT = /* glsl */ `#version 300 es
precision highp float;
out vec2 vUv;
void main() {
  vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2);
  vUv = p;
  gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);
}
`;

/* ===================== 0. PASS 0: 2048x2048 DIRECTIONAL SUN SHADOW MAP SHADERS ===================== */
export const SHADOW_DEPTH_VERT = /* glsl */ `#version 300 es
precision highp float;
layout(location = 0) in vec3 aPosition;
uniform mat4 uLightViewProj;
uniform mat4 uModel;
void main() {
  gl_Position = uLightViewProj * (uModel * vec4(aPosition, 1.0));
}
`;

export const SHADOW_DEPTH_FRAG = /* glsl */ `#version 300 es
precision highp float;
void main() {}
`;

export const BOULDER_SHADOW_VERT = /* glsl */ `#version 300 es
precision highp float;
layout(location = 0) in vec3 aPosition;
layout(location = 4) in vec4 aInstPosScale;
layout(location = 5) in vec4 aInstStyle;
uniform mat4 uLightViewProj;
void main() {
  float c = cos(aInstStyle.y), s = sin(aInstStyle.y);
  vec3 lp = aPosition * vec3(aInstPosScale.w, aInstStyle.x, aInstPosScale.w);
  vec3 wp = aInstPosScale.xyz + vec3(lp.x * c - lp.z * s, lp.y, lp.x * s + lp.z * c);
  gl_Position = uLightViewProj * vec4(wp, 1.0);
}
`;

export const TREE_SHADOW_VERT = /* glsl */ `#version 300 es
precision highp float;
layout(location = 0) in vec3 aPosition;
layout(location = 2) in vec2 aUv;
layout(location = 3) in vec4 aMeta;
layout(location = 4) in vec4 aInstPosScale;
layout(location = 5) in vec4 aInstTreeStyle;
uniform mat4 uLightViewProj;
uniform float uTime;
out vec2 vUv;
out float vIsFoliage;
out float vSpecies;
void main() {
  float sc = aInstPosScale.w;
  float c = cos(aInstTreeStyle.x), s = sin(aInstTreeStyle.x);
  vec3 lp = aPosition * sc;
  if (aMeta.x > 0.5) {
    float gust = 0.65 + 0.55 * sin(aInstPosScale.x * 0.08 + aInstPosScale.z * 0.06 - uTime * 1.45);
    float ph = aInstTreeStyle.w * 6.2831 + aInstPosScale.x * 0.14 + aInstPosScale.z * 0.11;
    float sway = (sin(uTime * 1.85 + ph) + 0.42 * sin(uTime * 3.1 - ph * 0.7)) * 0.11 * gust * aMeta.z * sc;
    lp.x += sway;
    lp.z += sway * 0.58;
  }
  vec3 wp = aInstPosScale.xyz + vec3(lp.x * c - lp.z * s, lp.y, lp.x * s + lp.z * c);
  vUv = aUv;
  vIsFoliage = aMeta.x;
  vSpecies = aInstTreeStyle.y;
  gl_Position = uLightViewProj * vec4(wp, 1.0);
}
`;

export const TREE_SHADOW_FRAG = /* glsl */ `#version 300 es
precision highp float;
precision highp sampler2DArray;
in vec2 vUv;
in float vIsFoliage;
in float vSpecies;
uniform sampler2DArray uTexLeafArray;
void main() {
  if (vIsFoliage > 0.5 && vIsFoliage < 1.5) {
    float layer = (abs(vSpecies - 4.0) < 0.5 || abs(vSpecies - 5.0) < 0.5) ? 1.0 : 0.0;
    float a = texture(uTexLeafArray, vec3(vUv, layer)).a;
    if (a < 0.42) discard;
  }
}
`;

export const MONOLITH_SHADOW_VERT = /* glsl */ `#version 300 es
precision highp float;
layout(location = 0) in vec3 aPosition;
layout(location = 3) in vec4 aMeta;
layout(location = 4) in vec4 aInstPosScale;
layout(location = 5) in vec4 aInstColorState;
layout(location = 6) in vec2 aInstFlags;
uniform mat4 uLightViewProj;
uniform float uTime;
void main() {
  float partId = aMeta.x;
  vec3 lp = aPosition;
  if (partId > 0.5 && partId < 1.5) {
    float spin = uTime * (0.75 + aInstFlags.x * 1.45) + aInstFlags.y * 6.2831;
    float bob = sin(uTime * 2.1 + aInstFlags.y * 6.2831) * 0.20;
    float cs = cos(spin), sn = sin(spin);
    lp = vec3(lp.x * cs - lp.z * sn, lp.y + 2.05 + bob + aInstFlags.x * 0.26, lp.x * sn + lp.z * cs);
  } else if (partId > 1.5) {
    lp = vec3(0.0);
  }
  vec3 wp = aInstPosScale.xyz + lp * aInstPosScale.w;
  gl_Position = uLightViewProj * vec4(wp, 1.0);
}
`;

/* ===================== 1. TEYVAT ATMOSPHERIC SKY & VOLUMETRIC CUMULUS CLOUDS ===================== */
export const SKY_FRAG = /* glsl */ `#version 300 es
precision highp float;
in vec2 vUv;
out vec4 outColor;

uniform mat4 uInvViewProj;
uniform vec3 uCameraPos;
uniform vec3 uSunDir;
uniform vec3 uSunColor;
uniform vec3 uSkyZenith;
uniform vec3 uSkyMid;
uniform vec3 uSkyHorizon;
uniform float uNightFactor;
uniform float uTime;

${GLSL_NOISE}

void main() {
  vec4 clip = vec4(vUv * 2.0 - 1.0, 1.0, 1.0);
  vec4 worldH = uInvViewProj * clip;
  vec3 rd = normalize(worldH.xyz / max(abs(worldH.w), 1e-4) - uCameraPos);

  float elev = clamp(rd.y, -0.15, 1.0);
  vec3 sunDir = normalize(uSunDir);
  float sunDot = max(dot(rd, sunDir), 0.0);

  // Rich Cobalt-to-Aquamarine Teyvat Sky Gradient
  vec3 sky = mix(uSkyHorizon, uSkyMid, smoothstep(-0.04, 0.22, elev));
  sky = mix(sky, uSkyZenith, smoothstep(0.16, 0.76, elev));

  // Warm Mie solar scattering halo + crisp solar disc + Genshin concentric corona rings!
  float mieWide = pow(sunDot, 5.0) * (0.36 - 0.16 * uNightFactor);
  float mieTight = pow(sunDot, 44.0) * (0.95 - 0.40 * uNightFactor);
  sky += uSunColor * (mieWide + mieTight) * (0.65 + 0.35 * (1.0 - smoothstep(0.0, 0.45, elev)));
  float sunDisc = smoothstep(0.9989, 0.9997, sunDot);
  float coronaRing = exp(-pow((sunDot - 0.9945) * 280.0, 2.0)) * 0.28 * (1.0 - uNightFactor);
  sky += uSunColor * (sunDisc * mix(2.6, 1.5, uNightFactor) + coronaRing);

  // Luminous Silver Teyvat Full Moon with Lunar Mare Shading in Starlight Night!
  if (uNightFactor > 0.05 && rd.y > 0.04) {
    vec3 moonDir = normalize(vec3(0.26, 0.33, -0.90));
    float mDot = dot(rd, moonDir);
    float moonHalo = pow(max(mDot, 0.0), 38.0) * 0.48 + pow(max(mDot, 0.0), 8.0) * 0.14;
    sky += vec3(0.62, 0.78, 1.0) * moonHalo * uNightFactor;
    float moonMask = smoothstep(0.9974, 0.9982, mDot);
    if (moonMask > 0.001) {
      vec3 mRight = normalize(cross(vec3(0.0, 1.0, 0.0), moonDir));
      vec3 mUp = cross(moonDir, mRight);
      vec2 mUv = vec2(dot(rd - moonDir, mRight), dot(rd - moonDir, mUp)) * 16.0;
      float mare = fbm4(mUv * 1.8 + vec2(2.4, 1.7));
      vec3 moonCol = mix(vec3(0.84, 0.90, 0.98), vec3(1.48, 1.52, 1.62), smoothstep(0.32, 0.68, mare));
      sky = mix(sky, moonCol, moonMask * uNightFactor);
    }
  }

  // Iconic Genshin Floating Celestia Sky-Island Silhouette high in the Northern Horizon!
  if (rd.y > 0.14 && rd.y < 0.46) {
    vec3 celDir = normalize(vec3(-0.30, 0.28, -0.91));
    vec3 cRight = normalize(cross(vec3(0.0, 1.0, 0.0), celDir));
    vec3 cUp = cross(celDir, cRight);
    vec2 cp = vec2(dot(rd - celDir, cRight), dot(rd - celDir, cUp));
    if (abs(cp.x) < 0.11 && abs(cp.y) < 0.08) {
      // Inverted floating island base + tall slender central citadel spire + 4 flanking sky-pillars!
      float islandBase = step(cp.y, 0.0) * step(-0.022 + abs(cp.x) * 0.55, cp.y) * step(abs(cp.x), 0.042);
      float mainSpire = step(0.0, cp.y) * step(abs(cp.x), 0.0085 * max(0.0, 1.0 - cp.y * 22.0));
      float sideP1 = step(0.0, cp.y) * step(abs(abs(cp.x) - 0.017), 0.0036) * step(cp.y, 0.022);
      float sideP2 = step(0.0, cp.y) * step(abs(abs(cp.x) - 0.029), 0.0028) * step(cp.y, 0.015);
      float celMask = clamp(islandBase + mainSpire + sideP1 + sideP2, 0.0, 1.0);
      // Soft ethereal halo mist cradling the underside of Celestia
      float celAura = exp(-dot((cp - vec2(0.0, -0.004)) * vec2(16.0, 28.0), (cp - vec2(0.0, -0.004)) * vec2(16.0, 28.0)));
      vec3 celCol = mix(mix(uSkyHorizon * 0.92, vec3(0.95, 0.94, 0.90), 0.45), vec3(0.32, 0.44, 0.68), uNightFactor);
      sky += mix(vec3(0.85, 0.94, 1.0), vec3(0.36, 0.58, 0.92), uNightFactor) * celAura * 0.22;
      sky = mix(sky, celCol, celMask * 0.78);
    }
  }

  // Crisp Multi-Layer Cel-Painted Genshin Mondstadt Cumulus + High-Altitude Silky Cirrus Clouds!
  if (rd.y > 0.015) {
    // High-altitude feathery cirrus streaks drifting slowly overhead
    vec2 cirrusUv = rd.xz / (rd.y + 0.34) * 0.85 + vec2(uTime * 0.004, uTime * 0.002);
    float cirrusN = fbm4(vec2(cirrusUv.x * 0.8, cirrusUv.y * 2.8));
    float cirrusMask = smoothstep(0.58, 0.82, cirrusN) * smoothstep(0.06, 0.35, rd.y) * (1.0 - uNightFactor * 0.75);
    vec3 cirrusCol = mix(vec3(1.06, 1.04, 1.02), uSunColor * 0.55, 0.35);
    sky = mix(sky, cirrusCol, cirrusMask * 0.32);

    // Bold cel-painted puffy Mondstadt cumulus cloud deck
    vec2 cloudUv = rd.xz / (rd.y + 0.16) * 0.54 + vec2(uTime * 0.009, -uTime * 0.006);
    float n1 = fbm4(cloudUv * 1.15);
    float n2 = fbm4(cloudUv * 2.5 - vec2(uTime * 0.004, 0.0));
    float rawC = n1 * 0.72 + n2 * 0.38;
    float density = smoothstep(0.50, 0.64, rawC);

    vec2 sunOff = sunDir.xz * 0.095;
    float dSun = fbm4((cloudUv + sunOff) * 1.15) * 0.72 + fbm4((cloudUv + sunOff) * 2.5) * 0.38;
    float lit = smoothstep(0.26, 0.72, (rawC - dSun) * 4.0 + 0.58);
    float silver = pow(sunDot, 5.0) * (1.0 - density * 0.42) * 1.15 * (1.0 - uNightFactor * 0.7);

    vec3 cloudShadowCol = mix(vec3(0.48, 0.66, 0.94), vec3(0.09, 0.14, 0.28), uNightFactor);
    vec3 cloudLitCol = mix(vec3(1.16, 1.14, 1.08) * mix(vec3(1.0), uSunColor * 0.44, 0.46), vec3(0.32, 0.42, 0.64), uNightFactor);
    vec3 cloudCol = mix(cloudShadowCol, cloudLitCol, lit) + uSunColor * silver * 0.46;

    float horizonFade = smoothstep(0.015, 0.14, rd.y) * (1.0 - smoothstep(0.75, 0.98, rd.y) * 0.22);
    sky = mix(sky, cloudCol, density * horizonFade * mix(0.95, 0.52, uNightFactor));
  }

  // Distant Layered Liyue/Mondstadt Mountain Silhouettes
  float az = atan(rd.z, rd.x);
  float mtnFar = 0.015 + 0.082 * fbm4(vec2(az * 2.4 + 3.1, 1.4));
  float mtnNear = -0.01 + 0.056 * fbm4(vec2(az * 4.2 - 1.7, 5.2));
  vec3 farCol = mix(uSkyHorizon * 0.84, uSkyMid * 0.76, 0.45);
  vec3 nearCol = mix(uSkyHorizon * 0.62, vec3(0.14, 0.30, 0.42) * (1.0 - 0.75 * uNightFactor), 0.54);
  sky = mix(sky, farCol, smoothstep(mtnFar + 0.012, mtnFar - 0.008, rd.y) * smoothstep(-0.10, 0.0, rd.y));
  sky = mix(sky, nearCol, smoothstep(mtnNear + 0.010, mtnNear - 0.006, rd.y) * smoothstep(-0.10, 0.0, rd.y));

  if (uNightFactor > 0.05 && rd.y > 0.04) {
    // Luminous Teyvat Milky Way Galactic Band + Twinkling Starfield
    float band = exp(-pow((rd.x * 0.65 + rd.z * 0.42 - rd.y * 0.35) * 3.8, 2.0));
    float mwNebula = fbm4(rd.xz / (rd.y + 0.35) * 2.2) * band * smoothstep(0.05, 0.40, rd.y);
    sky += mix(vec3(0.14, 0.24, 0.56), vec3(0.32, 0.22, 0.54), fbm4(rd.xz * 3.5)) * mwNebula * uNightFactor * 0.55;

    // Flowing Celestial Aurora Borealis Curtains (极光天幕) shimmering across the Himalayan night sky!
    vec2 auUv = rd.xz / (rd.y + 0.26);
    float auWave1 = sin(auUv.x * 2.4 + uTime * 0.22 + fbm4(auUv * 1.1 + vec2(uTime * 0.04, 0.0)) * 3.2);
    float auWave2 = sin(auUv.x * 4.8 - auUv.y * 2.1 - uTime * 0.30);
    float auRibbon = pow(max(0.0, 1.0 - abs(auWave1) * 1.35), 2.4) * (0.58 + 0.42 * smoothstep(-0.3, 0.8, auWave2));
    float auHeight = smoothstep(0.07, 0.22, rd.y) * (1.0 - smoothstep(0.34, 0.68, rd.y));
    vec3 auCol = mix(vec3(0.12, 0.96, 0.72), vec3(0.56, 0.32, 0.98), smoothstep(0.12, 0.44, rd.y));
    sky += auCol * auRibbon * auHeight * uNightFactor * 0.78;

    vec2 starUv = floor(rd.xz / (rd.y + 0.22) * 155.0);
    float st = hash21(starUv);
    if (st > 0.990) {
      float tw = 0.55 + 0.45 * sin(uTime * 2.6 + st * 220.0);
      vec3 starTint = st > 0.996 ? vec3(1.0, 0.88, 0.66) : vec3(0.76, 0.90, 1.0);
      sky += starTint * tw * uNightFactor * smoothstep(0.04, 0.30, rd.y) * (1.4 + step(0.997, st) * 1.1);
    }
  }

  outColor = vec4(sky, 1.0);
}
`;

/* ===================== 2. MAIN SCENE & INSTANCED BOULDER VERTEX SHADERS ===================== */
export const SCENE_VERT = /* glsl */ `#version 300 es
precision highp float;

layout(location = 0) in vec3 aPosition;
layout(location = 1) in vec3 aNormal;
layout(location = 2) in vec2 aUv;
layout(location = 3) in vec4 aMeta;

uniform mat4 uViewProj;
uniform mat4 uModel;
uniform float uTime;
uniform float uCharSpeed;

out vec3 vWorldPos;
out vec3 vNormal;
out vec2 vUv;
out vec4 vMeta;

void main() {
  vec3 pos = aPosition;
  vec3 nrm = aNormal;

  if (abs(aMeta.y - 8.0) < 0.2) {
    float t = aUv.y;
    float billow = (0.14 + uCharSpeed * 0.065) * t * t;
    float flutter = sin(uTime * (5.2 + uCharSpeed * 0.85) - t * 6.8 + aUv.x * 3.1) * (0.042 + uCharSpeed * 0.012) * t;
    pos.z -= billow + flutter;
    pos.y += billow * 0.28;
    pos.x += sin(uTime * 3.6 - t * 4.2) * 0.028 * t;
    nrm = normalize(nrm + vec3(flutter * 2.0, 0.15, 0.0));
  }

  vec4 wp = uModel * vec4(pos, 1.0);
  vWorldPos = wp.xyz;
  vNormal = normalize(mat3(uModel) * nrm);
  vUv = aUv;
  vMeta = aMeta;
  gl_Position = uViewProj * wp;
}
`;

export const BOULDER_VERT = /* glsl */ `#version 300 es
precision highp float;

layout(location = 0) in vec3 aPosition;
layout(location = 1) in vec3 aNormal;
layout(location = 2) in vec2 aUv;
layout(location = 3) in vec4 aMeta;
layout(location = 4) in vec4 aInstPosScale;
layout(location = 5) in vec4 aInstStyle;

uniform mat4 uViewProj;

out vec3 vWorldPos;
out vec3 vNormal;
out vec2 vUv;
out vec4 vMeta;

void main() {
  float c = cos(aInstStyle.y), s = sin(aInstStyle.y);
  vec3 sc = vec3(aInstPosScale.w, aInstStyle.x, aInstPosScale.w);
  vec3 lp = aPosition * sc;
  vec3 wp = aInstPosScale.xyz + vec3(lp.x * c - lp.z * s, lp.y, lp.x * s + lp.z * c);
  vec3 ln = normalize(aNormal / max(sc, vec3(0.01)));
  vec3 wn = normalize(vec3(ln.x * c - ln.z * s, ln.y, ln.x * s + ln.z * c));

  vWorldPos = wp;
  vNormal = wn;
  vUv = vec2(aInstStyle.z, aInstStyle.w);
  vMeta = vec4(aInstStyle.w, 10.0, 0.0, aMeta.w);
  gl_Position = uViewProj * vec4(wp, 1.0);
}
`;

/* ===================== 3. TEXTURED PBR + REAL-TIME SHADOW SCENE FRAGMENT SHADER ===================== */
export const SCENE_FRAG = /* glsl */ `#version 300 es
precision highp float;
precision highp sampler2DArray;

in vec3 vWorldPos;
in vec3 vNormal;
in vec2 vUv;
in vec4 vMeta;

out vec4 outColor;

uniform sampler2DArray uTexTerrainAlbedo;
uniform sampler2DArray uTexTerrainNormal;
uniform vec3 uCameraPos;
uniform vec3 uSunDir;
uniform vec3 uSunColor;
uniform vec3 uSkyZenith;
uniform vec3 uSkyHorizon;
uniform vec3 uAmbientSky;
uniform vec3 uAmbientGround;
uniform vec3 uFogColor;
uniform float uNightFactor;
uniform vec3 uCorePos;
uniform float uWaterY;
uniform float uClipPlaneY;
uniform float uTime;

const float PI = 3.14159265;

${GLSL_NOISE}
${GLSL_SHADOW}

float D_GGX(float NdotH, float r) {
  float a = max(r * r, 0.002);
  float a2 = a * a;
  float d = (NdotH * NdotH) * (a2 - 1.0) + 1.0;
  return a2 / (PI * d * d + 1e-5);
}

float G_Smith(float NdotV, float NdotL, float r) {
  float k = (r + 1.0) * (r + 1.0) / 8.0;
  return (NdotV / (NdotV * (1.0 - k) + k)) * (NdotL / (NdotL * (1.0 - k) + k));
}

vec3 F_Schlick(float cosT, vec3 F0) {
  return F0 + (1.0 - F0) * pow(clamp(1.0 - cosT, 0.0, 1.0), 5.0);
}

// Perturb world normal with tangent-space normal map on planar/triplanar surface
vec3 perturbNormalXZ(vec3 baseN, vec3 mapN, float strength) {
  vec3 t = mapN * 2.0 - 1.0;
  return normalize(baseN + vec3(t.x * strength, 0.0, t.y * strength));
}

void sampleTriplanar(vec3 wp, vec3 N, float layer, float scale, out vec3 col, out vec3 nPerturb) {
  vec3 w = pow(abs(N), vec3(4.0));
  w /= max(w.x + w.y + w.z, 1e-4);
  vec3 cx = texture(uTexTerrainAlbedo, vec3(wp.zy * scale, layer)).rgb;
  vec3 cy = texture(uTexTerrainAlbedo, vec3(wp.xz * scale, layer)).rgb;
  vec3 cz = texture(uTexTerrainAlbedo, vec3(wp.xy * scale, layer)).rgb;
  col = cx * w.x + cy * w.y + cz * w.z;

  vec3 nx = texture(uTexTerrainNormal, vec3(wp.zy * scale, layer)).rgb * 2.0 - 1.0;
  vec3 ny = texture(uTexTerrainNormal, vec3(wp.xz * scale, layer)).rgb * 2.0 - 1.0;
  vec3 nz = texture(uTexTerrainNormal, vec3(wp.xy * scale, layer)).rgb * 2.0 - 1.0;
  nPerturb = normalize(N + vec3(ny.x * w.y + nz.x * w.z, nx.y * w.x + nz.y * w.z, nx.x * w.x + ny.y * w.y) * 0.55);
}

void main() {
  if (vWorldPos.y < uClipPlaneY) discard;
  vec3 geomN = normalize(vNormal);
  vec3 N = geomN;
  vec3 V = normalize(uCameraPos - vWorldPos);
  vec3 sunDir = normalize(uSunDir);
  float matId = vMeta.y;
  float emMask = vMeta.z;
  float cavityAO = clamp(vMeta.w, 0.25, 1.0);
  float dist = length(uCameraPos - vWorldPos);

  vec3 albedo = vec3(0.28, 0.45, 0.22);
  float metallic = 0.0;
  float roughness = 0.82;
  vec3 emissive = vec3(0.0);

  if (matId < 0.5) {
    // 0: Hand-Painted Multi-Biome Terrain + Triplanar Liyue Cliffs + Cobblestone Flagstone Roads
    vec2 gUv = vWorldPos.xz * 0.22;
    vec3 grassTex = texture(uTexTerrainAlbedo, vec3(gUv, 0.0)).rgb;
    vec3 grassMapN = texture(uTexTerrainNormal, vec3(gUv, 0.0)).rgb;
    vec3 grass = biomeGrassPalette(vWorldPos.xz) * (0.68 + grassTex * 0.72);
    vec3 grassN = perturbNormalXZ(geomN, grassMapN, 0.28);

    // Triplanar Stratified Liyue Limestone Cliffs + Mossy Overhanging Top Rim + Wet Waterline Darkening!
    float slope = 1.0 - clamp(geomN.y, 0.0, 1.0);
    float cliffMask = smoothstep(0.14, 0.32, slope);
    vec3 rockTex, rockN;
    sampleTriplanar(vWorldPos, geomN, 1.0, 0.16, rockTex, rockN);
    float strata = 0.5 + 0.5 * sin(vWorldPos.y * 2.6 + fbm4(vWorldPos.xz * 0.16) * 4.8);
    float rockCrevice = smoothstep(0.25, 0.75, noise2(vWorldPos.xz * 0.6 + vWorldPos.y * 0.8));
    vec3 rockCol = rockTex * mix(vec3(0.46, 0.40, 0.33), vec3(0.82, 0.72, 0.56), strata * 0.72 + rockCrevice * 0.28);
    // Mossy green top lip hugging cliff upper edges like Genshin Mondstadt embankments!
    float cliffMoss = cliffMask * smoothstep(0.60, 0.84, geomN.y) * smoothstep(0.35, 0.72, noise2(vWorldPos.xz * 0.55));
    rockCol = mix(rockCol, grass * 0.88, cliffMoss * 0.78);
    rockCol = mix(rockCol, rockCol * vec3(0.74, 0.82, 0.92), smoothstep(76.0, 118.0, length(vWorldPos.xz)) * 0.46);

    albedo = mix(grass, rockCol, cliffMask);
    N = normalize(mix(grassN, rockN, cliffMask));
    roughness = mix(0.86, 0.64, cliffMask);

    // High-Altitude Himalayan / Dragonspine Alpine Snow & Glacial Ice Cap (above y = 145m up to 540m Everest!)
    float snowAlt = smoothstep(140.0, 225.0, vWorldPos.y);
    if (snowAlt > 0.005) {
      float snowNoise = fbm4(vWorldPos.xz * 0.035 + vWorldPos.y * 0.018);
      float slopeSnow = smoothstep(0.24, 0.64, geomN.y + (snowNoise - 0.5) * 0.35);
      float peakBlanket = smoothstep(420.0, 525.0, vWorldPos.y) * 0.65;
      float snowMask = clamp(snowAlt * max(slopeSnow, peakBlanket), 0.0, 1.0);
      // Exposed dark Himalayan granite on steep Everest faces contrasting with dazzling sunlit snow!
      vec3 alpineRock = rockTex * vec3(0.34, 0.38, 0.46);
      albedo = mix(albedo, alpineRock, snowAlt * cliffMask * (1.0 - snowMask * 0.85));
      vec3 snowCol = mix(vec3(0.86, 0.93, 1.00), vec3(0.99, 0.99, 1.00), snowNoise);
      albedo = mix(albedo, snowCol, snowMask);
      roughness = mix(roughness, 0.42, snowMask);
    }

    // Warm Sandy & Pebble Shoreline + Glossy Wet-Rock Waterline near Starfell Lake
    float shoreDist = vWorldPos.y - uWaterY;
    float wetBand = 1.0 - smoothstep(-0.08, 0.46, shoreDist);
    albedo *= mix(1.0, 0.64, wetBand * cliffMask);
    roughness = mix(roughness, 0.26, wetBand * cliffMask);
    float sandMask = (1.0 - smoothstep(-0.1, 0.86, shoreDist)) * (1.0 - cliffMask * 0.75);
    float pebble = noise2(vWorldPos.xz * 2.6);
    vec3 sandDry = mix(vec3(0.66, 0.59, 0.44), vec3(0.78, 0.71, 0.55), pebble);
    float wet = 1.0 - smoothstep(-0.05, 0.26, shoreDist);
    albedo = mix(albedo, mix(sandDry, sandDry * 0.52, wet), sandMask);
    roughness = mix(roughness, mix(0.78, 0.22, wet), sandMask);

    // Mondstadt Cobblestone Flagstone Roads (Layer 2 Albedo + Normal Map!)
    float road = smoothstep(0.18, 0.72, vUv.x) * (1.0 - cliffMask * 0.82) * smoothstep(-0.1, 0.4, shoreDist);
    if (road > 0.01) {
      vec2 rUv = vWorldPos.xz * 0.34;
      vec3 cobbleCol = texture(uTexTerrainAlbedo, vec3(rUv, 2.0)).rgb * vec3(0.82, 0.78, 0.70);
      vec3 cobbleN = perturbNormalXZ(geomN, texture(uTexTerrainNormal, vec3(rUv, 2.0)).rgb, 0.45);
      albedo = mix(albedo, cobbleCol, road * 0.90);
      N = normalize(mix(N, cobbleN, road * 0.85));
      roughness = mix(roughness, 0.66, road);
    }
  } else if (matId < 1.5) {
    albedo = vec3(0.12, 0.16, 0.24);
    metallic = 0.84;
    roughness = 0.22;
    emissive = mix(vec3(0.18, 0.78, 1.0), vec3(1.0, 0.72, 0.26), 0.35) * emMask * 2.2;
  } else if (matId < 2.5) {
    albedo = vec3(0.84, 0.75, 0.52);
    metallic = 0.88;
    roughness = 0.20;
    emissive = vec3(0.32, 0.88, 1.0) * emMask * 2.4;
  } else if (matId < 3.5) {
    float pulse = 0.84 + 0.16 * sin(uTime * 2.4 + vWorldPos.y * 2.2);
    float fres = pow(1.0 - clamp(dot(N, V), 0.0, 1.0), 2.2);
    albedo = vec3(0.16, 0.32, 0.50);
    metallic = 0.55;
    roughness = 0.18;
    emissive = mix(vec3(0.14, 0.84, 1.0), vec3(1.0, 0.80, 0.32), fres) * (1.85 * pulse);
  } else if (matId < 4.5) {
    vec3 stCol, stN;
    sampleTriplanar(vWorldPos, geomN, 2.0, 0.45, stCol, stN);
    albedo = stCol * vec3(0.88, 0.89, 0.92);
    N = stN;
    metallic = 0.28;
    roughness = 0.38;
    float pulse = 0.78 + 0.22 * sin(uTime * 3.0 + vMeta.x);
    emissive = vec3(0.22, 0.86, 1.0) * emMask * 2.5 * pulse;
  } else if (matId < 7.5) {
    // 7: Genshin Traveler-Inspired Adventurer Armor (Crisp Ivory-Slate + Gold Trim + Glowing Gem)
    albedo = vec3(0.22, 0.28, 0.40);
    metallic = 0.55;
    roughness = 0.30;
    float pulse = 0.85 + 0.15 * sin(uTime * 3.6);
    emissive = mix(vec3(0.22, 0.88, 1.0), vec3(1.0, 0.78, 0.30), 0.25) * emMask * 2.4 * pulse;
  } else if (matId < 8.5) {
    // 8: Genshin Traveler Dual Flowing Ivory-Gold & Anemo-Teal Scarf Tails
    float t = vUv.y;
    albedo = mix(vec3(0.94, 0.91, 0.84), vec3(0.86, 0.82, 0.72), t);
    metallic = 0.08;
    roughness = 0.54;
    float edge = smoothstep(0.34, 0.48, abs(vUv.x - 0.5));
    float hem = smoothstep(0.82, 1.0, t);
    albedo = mix(albedo, vec3(0.88, 0.70, 0.30), edge);
    emissive = vec3(0.18, 0.86, 0.96) * hem * 1.15;
  } else if (matId < 10.5) {
    // 10: Triplanar Textured Stratified Mossy Boulders & Snow-Capped Jueyun-Karst Stone Spires!
    vec3 rTex, rN;
    sampleTriplanar(vWorldPos, geomN, 1.0, 0.22, rTex, rN);
    float strata = 0.82 + 0.18 * sin(vWorldPos.y * 1.15 + fbm4(vWorldPos.xz * 0.08) * 3.5);
    float moss = smoothstep(0.50, 0.84, geomN.y) * smoothstep(0.22, 0.76, noise2(vWorldPos.xz * 0.45 + vMeta.x * 7.0));
    float karstSnow = smoothstep(105.0, 150.0, vWorldPos.y) * smoothstep(0.35, 0.78, geomN.y);
    vec3 baseRock = rTex * vec3(0.84, 0.76, 0.62) * strata;
    albedo = mix(baseRock, vec3(0.22, 0.54, 0.20), moss * 0.86);
    albedo = mix(albedo, vec3(0.92, 0.96, 1.00), karstSnow * 0.88);
    N = normalize(mix(rN, geomN, moss * 0.5));
    roughness = mix(0.68, 0.86, moss);
  } else if (matId < 11.5) {
    // 11: Textured Weathered Timber Planks & Mondstadt Dark Tudor Beams
    vec3 wTex, wN;
    sampleTriplanar(vWorldPos, geomN, 3.0, 0.48, wTex, wN);
    albedo = wTex * vec3(0.76, 0.60, 0.44);
    N = wN;
    roughness = 0.74;
  } else if (matId < 12.5) {
    // 12: Textured Carved Mondstadt Sandstone Masonry (Bridges, Foundations, Ruins)
    vec3 sTex, sN;
    sampleTriplanar(vWorldPos, geomN, 2.0, 0.38, sTex, sN);
    float moss = smoothstep(0.68, 0.92, geomN.y) * smoothstep(0.42, 0.80, noise2(vWorldPos.xz * 0.55));
    albedo = mix(sTex * vec3(0.94, 0.90, 0.82), vec3(0.22, 0.52, 0.22), moss * 0.44);
    N = sN;
    roughness = 0.66;
    emissive = vec3(0.28, 0.82, 1.0) * emMask * 0.7;
  } else if (matId < 13.5) {
    // 13: Stone Lantern & Mondstadt Warm Glowing Amber Windows
    albedo = vec3(1.0, 0.88, 0.56);
    roughness = 0.36;
    emissive = vec3(1.0, 0.68, 0.24) * mix(1.45, 3.5, uNightFactor);
  } else if (matId < 14.5) {
    // 14: Mondstadt Warm Stucco Cream Plaster & Alabaster Sanctuary Marble
    float plaster = noise2(vWorldPos.xz * 1.4 + vWorldPos.y * 1.4);
    albedo = mix(vec3(0.88, 0.85, 0.77), vec3(0.96, 0.94, 0.88), plaster);
    roughness = 0.72;
  } else if (matId < 15.5) {
    // 15: Mondstadt Terracotta-Red Layered Shingle Roof!
    float row = fract(vWorldPos.y * 3.8);
    float colTile = fract((atan(vWorldPos.z + 34.0, vWorldPos.x - 84.0) * 6.0) + floor(vWorldPos.y * 3.8) * 0.5);
    float shingle = smoothstep(0.06, 0.16, row) * smoothstep(0.04, 0.12, colTile);
    albedo = mix(vec3(0.46, 0.14, 0.10), vec3(0.76, 0.26, 0.19), shingle * (0.85 + 0.15 * noise2(vWorldPos.xz * 2.0)));
    roughness = 0.64;
  } else if (matId < 16.5) {
    // 16: Genshin Traveler Warm Cel-Shaded Anime Skin + Expressive Blinking Amber-Gold Anime Eyes!
    albedo = vec3(0.99, 0.87, 0.78);
    roughness = 0.58;
    if (vMeta.x > 0.5 && vUv.x > 0.0 && vUv.x < 1.0) {
      vec2 f = vUv - vec2(0.5, 0.475);
      vec2 sf = vec2(abs(f.x), f.y);
      // Natural periodic anime eye blink every 4.2s
      float blinkCycle = mod(uTime, 4.2);
      float blinkAmt = smoothstep(0.0, 0.055, blinkCycle) * (1.0 - smoothstep(0.065, 0.145, blinkCycle));
      float eyeOpen = max(0.08, 1.0 - blinkAmt * 0.92);
      // Soft peach-rose anime cheek blush & nose-tip highlight
      float blush = smoothstep(0.115, 0.0, length((sf - vec2(0.175, -0.055)) * vec2(1.0, 1.55)));
      albedo = mix(albedo, vec3(0.99, 0.62, 0.58), blush * 0.46);
      float noseHint = smoothstep(0.018, 0.004, length((f - vec2(0.006, -0.048)) * vec2(1.6, 1.0)));
      albedo = mix(albedo, vec3(0.90, 0.72, 0.62), noseHint * 0.35);
      // Expressive Genshin amber-gold anime eyes (scaled vertically by eyeOpen for crisp blinking!)
      vec2 ep = (sf - vec2(0.132, 0.012)) * vec2(0.96, 1.18 / eyeOpen);
      float eyeDist = length(ep);
      float sclera = smoothstep(0.072, 0.060, eyeDist);
      albedo = mix(albedo, vec3(0.99, 0.99, 1.0), sclera * step(0.18, eyeOpen));
      float iris = smoothstep(0.052, 0.043, length(ep - vec2(0.0, -0.004)));
      vec3 irisCol = mix(vec3(0.58, 0.28, 0.06), vec3(1.0, 0.80, 0.24), smoothstep(0.032, -0.038, ep.y));
      albedo = mix(albedo, irisCol, iris * step(0.18, eyeOpen));
      float pupil = smoothstep(0.023, 0.015, length(ep - vec2(0.0, -0.002)));
      albedo = mix(albedo, vec3(0.10, 0.06, 0.04), pupil * step(0.18, eyeOpen));
      // Double anime specular eye catchlights (upper-left bright + lower-right twinkle)
      float catch1 = smoothstep(0.018, 0.009, length(ep - vec2(-0.019, 0.018)));
      float catch2 = smoothstep(0.011, 0.005, length(ep - vec2(0.018, -0.018)));
      float catchAll = max(catch1, catch2 * 0.85) * step(0.22, eyeOpen);
      albedo = mix(albedo, vec3(1.0, 1.0, 1.0), catchAll);
      emissive += vec3(1.0, 0.94, 0.80) * catchAll * 0.65;
      // Winged dark upper eyelash arch (smoothly lowers during blink!) + delicate golden eyebrow
      float lashY = mix(0.002, 0.052, eyeOpen) - ep.x * ep.x * 5.2;
      float lash = smoothstep(0.016, 0.005, abs((sf.y - 0.012) - lashY)) * smoothstep(0.080, 0.058, abs(sf.x - 0.132));
      albedo = mix(albedo, vec3(0.14, 0.09, 0.07), lash);
      float brow = smoothstep(0.009, 0.003, abs(sf.y - (0.108 - (sf.x - 0.132) * (sf.x - 0.132) * 4.2))) * smoothstep(0.068, 0.046, abs(sf.x - 0.132));
      albedo = mix(albedo, vec3(0.58, 0.40, 0.15), brow * 0.88);
      // Soft delicate anime smile
      float smile = smoothstep(0.008, 0.002, abs(f.y - (-0.112 + f.x * f.x * 6.5))) * smoothstep(0.048, 0.030, abs(f.x));
      albedo = mix(albedo, vec3(0.78, 0.42, 0.38), smile * 0.78);
    }
  } else if (matId < 17.5) {
    // 17: Genshin Traveler Golden-Blonde Hair w/ Strand Sheen & Anime Angel-Ring Halo!
    float strand = 0.92 + 0.08 * sin(vWorldPos.x * 62.0 + vWorldPos.z * 62.0 + vWorldPos.y * 12.0);
    albedo = vec3(0.96, 0.78, 0.31) * strand;
    roughness = 0.30;
    float angelRing = smoothstep(0.38, 0.78, N.y) * pow(max(dot(N, normalize(V + sunDir)), 0.0), 12.0);
    emissive = vec3(1.0, 0.92, 0.58) * angelRing * 0.72;
  } else if (matId < 18.5) {
    // 18: Genshin Traveler Outfit (partId: 0=ivory silk tunic w/ woven diamond sheen, 1=charcoal-brown vest, 2=antique gold, 3=Anemo gem)
    float pId = vMeta.x;
    if (pId < 0.5) {
      float weave = 0.96 + 0.04 * sin(vWorldPos.x * 48.0 + vWorldPos.z * 48.0) * sin(vWorldPos.y * 48.0);
      albedo = vec3(0.95, 0.92, 0.85) * weave;
      roughness = 0.52;
    } else if (pId < 1.5) {
      albedo = vec3(0.17, 0.14, 0.14);
      roughness = 0.58;
    } else if (pId < 2.5) {
      // Rich Genshin Liyue Imperial Sun-Gold (warm golden diffuse + golden Fresnel rim sheen, never olive!)
      albedo = vec3(1.00, 0.78, 0.24);
      metallic = 0.56;
      roughness = 0.24;
      float goldRim = pow(1.0 - clamp(dot(N, V), 0.0, 1.0), 2.2);
      emissive = vec3(1.00, 0.74, 0.18) * (emMask * 0.72 + 0.16 + goldRim * 0.30);
    } else {
      albedo = vec3(0.14, 0.90, 0.86);
      roughness = 0.14;
      emissive = vec3(0.22, 0.98, 0.94) * 2.35;
    }
  } else if (matId < 19.5) {
    // 19: Floating Celestial Seelie / Companion Fairy Spirit
    albedo = vec3(1.0, 0.98, 0.92);
    roughness = 0.2;
    float fres = pow(1.0 - clamp(dot(N, V), 0.0, 1.0), 1.8);
    emissive = mix(vec3(0.95, 0.96, 1.0), vec3(0.42, 0.92, 1.0), fres) * 2.1;
  } else {
    // 20: Minecraft Voxel Kid Palette (crisp pixelated blocks for 630m Everest Mini NPC!)
    float pId = vMeta.x;
    float pix = 0.94 + 0.06 * fract(sin(dot(floor(vWorldPos * 14.0), vec3(12.9898, 78.233, 37.719))) * 43758.5453);
    roughness = 0.68;
    if (pId < 0.5) {
      albedo = vec3(0.96, 0.75, 0.56) * pix; // Steve blocky warm skin
    } else if (pId < 1.5) {
      albedo = vec3(0.30, 0.19, 0.11) * pix; // Dark brown blocky hair & sword hilt
    } else if (pId < 2.5) {
      albedo = vec3(0.97, 0.98, 1.00); // Crisp white pixel eye sclera
    } else if (pId < 3.5) {
      albedo = vec3(0.20, 0.26, 0.64); // Indigo pixel eye pupil
    } else if (pId < 4.5) {
      albedo = vec3(0.72, 0.42, 0.28); // Blocky nose & smile
    } else if (pId < 5.5) {
      albedo = vec3(0.05, 0.68, 0.74) * pix; // Classic Minecraft cyan tee
    } else if (pId < 6.5) {
      albedo = vec3(0.23, 0.31, 0.68) * pix; // Indigo blocky jeans
    } else if (pId < 7.5) {
      albedo = vec3(0.38, 0.41, 0.48) * pix; // Grey blocky sneakers & clasp
    } else if (pId < 8.5) {
      albedo = vec3(0.34, 0.80, 0.33) * pix; // Emerald/Grass blocky Elytra wing
      emissive = vec3(0.18, 0.65, 0.24) * 0.22;
    } else {
      albedo = vec3(0.26, 0.94, 0.92); // Glowing Minecraft Diamond Sword & wingtip!
      roughness = 0.18;
      metallic = 0.35;
      emissive = vec3(0.24, 0.96, 0.94) * (0.65 + emMask * 0.95);
    }
  }

  // Real-Time 9-Tap Poisson PCF Directional Sun Shadow!
  float sunShadow = sampleSunShadow(vWorldPos, geomN, sunDir);
  float cShad = mix(cloudShadowAt(vWorldPos.xz, uTime), 1.0, uNightFactor * 0.8);
  float totalSunVis = sunShadow * cShad;

  // Signature Genshin Impact Crisp 2-Band Stylized Cel-PBR Ramp + Warm Subsurface Terminator Line!
  float rawNdotL = dot(N, sunDir);
  float NdotL = max(rawNdotL, 0.0);
  float celRamp = smoothstep(-0.04, 0.16, rawNdotL);
  float celDiffuse = mix(NdotL, celRamp, matId > 15.5 ? 0.84 : 0.62);
  // Warm coral/amber anime subsurface scatter band right along the lit-to-shadow terminator!
  float terminator = exp(-pow((rawNdotL - 0.05) * 13.0, 2.0)) * totalSunVis * (1.0 - uNightFactor * 0.78);
  vec3 sssTint = (matId > 15.5 && matId < 16.5)
    ? vec3(0.98, 0.44, 0.34) * 0.26
    : (matId > 16.5 && matId < 17.5)
      ? vec3(1.00, 0.64, 0.18) * 0.22
      : vec3(0.92, 0.56, 0.26) * 0.08;
  float NdotV = max(dot(N, V), 0.001);
  vec3 hSum = V + sunDir;
  vec3 H = dot(hSum, hSum) > 1e-6 ? normalize(hSum) : N;
  float NdotH = max(dot(N, H), 0.0);
  float HdotV = max(dot(H, V), 0.0);

  vec3 F0 = mix(vec3(0.04), albedo, metallic);
  vec3 F = F_Schlick(HdotV, F0);
  float D = D_GGX(NdotH, roughness);
  float G = G_Smith(NdotV, max(NdotL, 0.001), roughness);
  vec3 spec = (D * G * F) / max(4.0 * NdotV * max(NdotL, 0.001), 0.001);
  vec3 kD = (1.0 - F) * (1.0 - metallic);

  vec3 direct = (kD * albedo / PI * celDiffuse + spec * NdotL) * uSunColor * totalSunVis + albedo * sssTint * terminator;

  // Iconic Genshin Cool-Periwinkle / Cerulean Cast Shadows + Warm Peach Anime Skin Shadow!
  float hemiT = N.y * 0.5 + 0.5;
  vec3 shadowTint = (matId > 15.5 && matId < 16.5)
    ? vec3(0.95, 0.72, 0.66)
    : mix(vec3(0.46, 0.64, 0.98), vec3(0.28, 0.38, 0.66), uNightFactor);
  vec3 ambient = mix(uAmbientGround, uAmbientSky, hemiT) * albedo * cavityAO * (1.0 - metallic * 0.55) * mix(shadowTint, vec3(1.0), sunShadow);

  // Crisp Anime Rim Light on Character & Sculpted Landmarks
  float rimPow = matId > 15.5 ? 2.6 : 3.6;
  float rim = pow(1.0 - NdotV, rimPow) * (matId > 15.5 ? 0.34 : (0.14 + 0.14 * (1.0 - roughness)));
  ambient += mix(uSkyHorizon, uSunColor * 0.52, 0.40) * rim * (0.45 + 0.55 * totalSunVis);

  vec3 toCore = uCorePos - vWorldPos;
  float coreD2 = dot(toCore, toCore) + 12.0;
  vec3 coreGlow = vec3(0.24, 0.84, 1.0) * albedo * ((14.0 + 18.0 * uNightFactor) / coreD2) * max(dot(N, normalize(toCore)), 0.18);

  vec3 color = direct + ambient + coreGlow + emissive;

  // Crystal-Clear 10x Continental Himalayan Aerial Perspective (thin crisp mountain air at 285m/630m altitude!)
  float altClear = smoothstep(120.0, 480.0, uCameraPos.y);
  float fogRate = mix(0.00056, 0.00030, altClear);
  float fogDist = 1.0 - exp(-pow(dist * fogRate, 1.50));
  float heightFog = exp(-max(vWorldPos.y + 2.0, 0.0) * 0.036) * mix(0.10, 0.04, altClear);
  float fogAmt = clamp(fogDist + heightFog * smoothstep(90.0, 420.0, dist), 0.0, mix(0.46, 0.34, altClear));
  vec3 fogCol = mix(uFogColor, uSunColor * 0.42, pow(max(dot(-V, sunDir), 0.0), 5.0) * 0.25 * (1.0 - uNightFactor));
  color = mix(color, fogCol, fogAmt);

  outColor = vec4(color, 1.0);
}
`;

/* ===================== 3B. GENSHIN INVERTED-HULL STYLIZED ANIME INK OUTLINE ===================== */
export const OUTLINE_VERT = /* glsl */ `#version 300 es
precision highp float;

layout(location = 0) in vec3 aPosition;
layout(location = 1) in vec3 aNormal;
layout(location = 3) in vec4 aMeta;

uniform mat4 uViewProj;
uniform mat4 uModel;
uniform vec3 uCameraPos;
uniform float uOutlineWidth;

out vec3 vWorldPos;
out float vMatId;

void main() {
  vec4 wp0 = uModel * vec4(aPosition, 1.0);
  vec3 wn = normalize(mat3(uModel) * aNormal);
  float dist = length(uCameraPos - wp0.xyz);
  // Distance-compensated crisp ~1.5px anime lineart thickness!
  float w = uOutlineWidth * clamp(dist * 0.145, 0.72, 2.25);
  vec3 extruded = wp0.xyz + wn * w;
  vWorldPos = extruded;
  vMatId = aMeta.y;
  gl_Position = uViewProj * vec4(extruded, 1.0);
}
`;

export const OUTLINE_FRAG = /* glsl */ `#version 300 es
precision highp float;

in vec3 vWorldPos;
in float vMatId;

out vec4 outColor;

uniform vec3 uCameraPos;
uniform vec3 uFogColor;
uniform float uNightFactor;

void main() {
  float dist = length(uCameraPos - vWorldPos);
  // Material-tinted warm Genshin anime ink colors (never harsh pure black!)
  vec3 ink;
  if (vMatId > 15.5 && vMatId < 16.5) {
    ink = vec3(0.42, 0.24, 0.20); // warm rose-umber skin outline
  } else if (vMatId > 16.5 && vMatId < 17.5) {
    ink = vec3(0.46, 0.28, 0.08); // honey-chestnut hair outline
  } else if (vMatId > 17.5 && vMatId < 18.5) {
    ink = vec3(0.14, 0.16, 0.25); // deep slate-indigo Traveler tunic outline
  } else if (vMatId > 18.5 && vMatId < 19.5) {
    ink = vec3(0.46, 0.90, 1.00); // luminous cyan Seelie aura rim
  } else if (vMatId >= 19.5) {
    ink = vec3(0.13, 0.11, 0.10); // crisp Minecraft voxel ink edge
  } else {
    ink = vec3(0.18, 0.15, 0.14);
  }
  ink *= mix(1.0, 0.55, uNightFactor);
  float fogAmt = clamp(1.0 - exp(-pow(dist * 0.0022, 1.65)), 0.0, 0.52);
  outColor = vec4(mix(ink, uFogColor, fogAmt), 1.0);
}
`;

/* ===================== 4. NORMAL-MAPPED + CAUSTIC CRYSTAL LAKE WATER SHADER ===================== */
export const WATER_VERT = /* glsl */ `#version 300 es
precision highp float;

layout(location = 0) in vec3 aPosition;
layout(location = 1) in vec2 aUv;
layout(location = 2) in vec2 aWaterData;

uniform mat4 uViewProj;
uniform float uTime;

out vec3 vWorldPos;
out vec2 vUv;
out vec2 vWaterData;
out vec4 vClipPos;

void main() {
  vec3 pos = aPosition;
  if (aWaterData.y < 1.5) {
    float amp = 0.030 * smoothstep(0.0, 0.75, aWaterData.x);
    pos.y += (sin(pos.x * 0.82 + uTime * 1.9) * cos(pos.z * 0.76 - uTime * 1.5)
           + 0.42 * sin((pos.x + pos.z) * 1.35 + uTime * 2.6)) * amp;
  }
  vWorldPos = pos;
  vUv = aUv;
  vWaterData = aWaterData;
  vec4 clip = uViewProj * vec4(pos, 1.0);
  vClipPos = clip;
  gl_Position = clip;
}
`;

export const WATER_FRAG = /* glsl */ `#version 300 es
precision highp float;

in vec3 vWorldPos;
in vec2 vUv;
in vec2 vWaterData;
in vec4 vClipPos;

out vec4 outColor;

uniform sampler2D uTexWaterNormal;
uniform sampler2D uTexWaterCaustic;
uniform sampler2D uTexReflection;
uniform float uHasReflection;
uniform float uWaterY;
uniform vec3 uCameraPos;
uniform vec3 uPlayerPos;
uniform vec4 uBobberPos;
uniform vec3 uSunDir;
uniform vec3 uSunColor;
uniform vec3 uSkyZenith;
uniform vec3 uSkyMid;
uniform vec3 uSkyHorizon;
uniform vec3 uFogColor;
uniform float uNightFactor;
uniform float uTime;

${GLSL_NOISE}

void main() {
  vec3 V = normalize(uCameraPos - vWorldPos);
  vec3 sunDir = normalize(uSunDir);
  float dist = length(uCameraPos - vWorldPos);

  if (vWaterData.y > 1.5) {
    float flow = fbm4(vec2(vUv.x * 4.5, vUv.y * 2.2 - uTime * 2.8));
    float streak = smoothstep(0.32, 0.74, flow);
    vec3 wfCol = mix(vec3(0.30, 0.82, 0.94), vec3(0.96, 0.99, 1.0), streak) * mix(1.05, 0.48, uNightFactor);
    float edgeFade = smoothstep(0.0, 0.16, vUv.x) * smoothstep(1.0, 0.84, vUv.x);
    float fogAmt = clamp(1.0 - exp(-pow(dist * 0.0022, 1.65)), 0.0, 0.52);
    outColor = vec4(mix(wfCol, uFogColor, fogAmt), (0.64 + streak * 0.34) * edgeFade);
    return;
  }

  float depth = max(vWaterData.x, 0.0);

  // Dual scrolling normal-map ripples (crisp animated Genshin lake water!)
  vec3 n1 = texture(uTexWaterNormal, vWorldPos.xz * 0.11 + vec2(uTime * 0.032, uTime * 0.022)).rgb * 2.0 - 1.0;
  vec3 n2 = texture(uTexWaterNormal, vWorldPos.xz * 0.19 - vec2(uTime * 0.026, -uTime * 0.034)).rgb * 2.0 - 1.0;
  vec3 N = normalize(vec3((n1.x + n2.x) * 0.24, 1.0, (n1.y + n2.y) * 0.24));

  // Crystal Turquoise -> Deep Cerulean-Emerald Depth Absorption
  vec3 shallowCol = mix(vec3(0.16, 0.82, 0.78), vec3(0.07, 0.26, 0.36), uNightFactor);
  vec3 deepCol = mix(vec3(0.03, 0.26, 0.52), vec3(0.02, 0.08, 0.18), uNightFactor);
  vec3 waterBody = mix(shallowCol, deepCol, 1.0 - exp(-depth * 0.90));

  // Dual Scrolling Voronoi Underwater Sun Caustics!
  float c1 = texture(uTexWaterCaustic, vWorldPos.xz * 0.15 + vec2(uTime * 0.038, -uTime * 0.024)).r;
  float c2 = texture(uTexWaterCaustic, vWorldPos.xz * 0.21 - vec2(uTime * 0.028, uTime * 0.035)).r;
  float caustic = min(c1, c2) * 1.65 + (c1 + c2) * 0.22;
  waterBody += vec3(0.24, 0.62, 0.64) * caustic * exp(-depth * 0.75) * (1.0 - uNightFactor * 0.78);

  // Planar Sky + Painted Cloud + Mountain Reflection & Crisp Genshin Sun Sparkles!
  float NdotV = max(dot(N, V), 0.001);
  float fres = 0.08 + 0.92 * pow(1.0 - NdotV, 3.8);
  vec3 R = reflect(-V, N);
  float ry = max(R.y, 0.001);
  vec3 skyRefl = mix(uSkyHorizon, uSkyMid, smoothstep(0.0, 0.24, ry));
  skyRefl = mix(skyRefl, uSkyZenith, smoothstep(0.18, 0.68, ry));
  // Reflect Mondstadt puffy clouds & distant mountain ring cleanly on the water surface!
  vec2 rcUv = R.xz / (ry + 0.20) * 0.52 + vec2(uTime * 0.009, -uTime * 0.006);
  float rCloud = smoothstep(0.50, 0.68, fbm4(rcUv * 1.25));
  vec3 rCloudCol = mix(vec3(1.08, 1.06, 1.02) * mix(vec3(1.0), uSunColor * 0.42, 0.40), vec3(0.26, 0.36, 0.58), uNightFactor);
  skyRefl = mix(skyRefl, rCloudCol, rCloud * smoothstep(0.02, 0.16, ry) * 0.72);
  float rMtn = 0.03 + 0.065 * fbm4(vec2(atan(R.z, R.x) * 3.2 - 1.2, 3.1));
  vec3 rMtnCol = mix(vec3(0.12, 0.30, 0.40), vec3(0.05, 0.09, 0.18), uNightFactor);
  skyRefl = mix(skyRefl, rMtnCol, smoothstep(rMtn + 0.018, rMtn - 0.012, ry) * 0.55);

  // Real-Time Planar Mirror Reflection FBO (mirrors Blossom Island Sanctuary, Sakura Trees, Bridges, Cottage & Traveler!)
  vec3 reflCol = skyRefl;
  if (uHasReflection > 0.5 && abs(vWorldPos.y - uWaterY) < 0.38) {
    vec2 screenUv = (vClipPos.xy / max(vClipPos.w, 0.001)) * 0.5 + 0.5;
    vec2 reflUv = clamp(vec2(screenUv.x, 1.0 - screenUv.y) + N.xz * 0.044, vec2(0.004), vec2(0.996));
    vec3 planar = max(texture(uTexReflection, reflUv).rgb, vec3(0.0));
    if (!any(isnan(planar)) && !any(isinf(planar))) {
      float edgeSafe = smoothstep(0.0, 0.06, screenUv.x) * smoothstep(1.0, 0.94, screenUv.x) * smoothstep(0.0, 0.06, screenUv.y);
      reflCol = mix(skyRefl, planar, 0.88 * edgeSafe);
    }
  }

  float glintTight = pow(max(dot(R, sunDir), 0.0), 220.0);
  float glintSparkle = pow(max(dot(R, sunDir), 0.0), 36.0) * (0.20 + caustic * 0.28);
  vec3 sunGlint = uSunColor * (glintTight * 2.5 + glintSparkle);

  vec3 col = mix(waterBody, reflCol, clamp(fres * 0.82 + 0.10 * uHasReflection, 0.0, 0.90)) + sunGlint;

  // Delicate Organic Swimming / Wading Ripple Wake Rings around Traveler!
  float wakeFoam = 0.0;
  if (uPlayerPos.y < 0.25) {
    float pD = length(vWorldPos.xz - uPlayerPos.xz);
    if (pD < 3.6) {
      float wob = pD + (c1 - 0.5) * 0.28;
      float ring = pow(sin(wob * 8.2 - uTime * 5.8) * 0.5 + 0.5, 4.0);
      wakeFoam = smoothstep(0.32, 0.85, ring) * pow(1.0 - smoothstep(0.28, 3.5, pD), 1.65) * 0.62;
    }
  }

  // Interactive Fishing Bobber Concentric Ripple Rings (gentle idle rings -> bright urgent bite splashes!)
  float bobberFoam = 0.0;
  vec3 bobberTint = vec3(0.95, 0.99, 1.0);
  if (uBobberPos.w > 0.5) {
    float bD = length(vWorldPos.xz - uBobberPos.xz);
    float maxR = uBobberPos.w > 1.5 ? 4.8 : 3.2;
    if (bD < maxR) {
      float freq = uBobberPos.w > 1.5 ? 11.5 : 7.5;
      float spd = uBobberPos.w > 1.5 ? 9.8 : 4.2;
      float bRing = pow(sin(bD * freq - uTime * spd) * 0.5 + 0.5, 4.0);
      float env = pow(1.0 - smoothstep(0.15, maxR, bD), 1.35);
      bobberFoam = smoothstep(0.28, 0.86, bRing) * env * (uBobberPos.w > 1.5 ? 0.98 : 0.64);
      if (uBobberPos.w > 1.5) bobberTint = vec3(1.25, 0.98, 0.52);
    }
  }

  // Delicate Animated Shoreline Foam Lace + Swimming Wake + Bobber Ripples
  float foamZone = max(1.0 - smoothstep(0.02, 0.54, depth), vWaterData.y);
  float waveBand = sin(depth * 17.0 - uTime * 3.1) * 0.5 + 0.5;
  float foam = smoothstep(0.40, 0.72, waveBand * 0.55 + c1 * 0.78) * foamZone;
  float edgeLine = (1.0 - smoothstep(0.0, 0.15, depth)) * 0.90;
  float totalFoam = clamp(max(max(foam, edgeLine), max(wakeFoam, bobberFoam)), 0.0, 1.0);
  vec3 foamCol = mix(vec3(0.95, 0.99, 1.0), vec3(0.38, 0.58, 0.78), uNightFactor);
  foamCol = mix(foamCol, bobberTint, clamp(bobberFoam * 1.2, 0.0, 1.0));
  col = mix(col, foamCol, totalFoam * 0.92);

  float fogAmt = clamp(1.0 - exp(-pow(dist * 0.0022, 1.65)), 0.0, 0.52);
  col = mix(col, uFogColor, fogAmt);

  // Crystal-clear Genshin Starfell Lake clarity when looking down so central river fish shimmer vividly!
  float alpha = clamp(mix(0.30, 0.68, 1.0 - exp(-depth * 0.92)) + fres * 0.24 + totalFoam * 0.45, 0.0, 0.96);
  outColor = vec4(col, alpha);
}
`;

/* ===================== 5. ALPHA-CUTOUT HAND-PAINTED LEAF-CARD TREES ===================== */
export const TREE_VERT = /* glsl */ `#version 300 es
precision highp float;

layout(location = 0) in vec3 aPosition;
layout(location = 1) in vec3 aNormal;
layout(location = 2) in vec2 aUv;
layout(location = 3) in vec4 aMeta;          // x=isFoliage, y=radialShade, z=windWeight, w=ao
layout(location = 4) in vec4 aInstPosScale;  // x, y, z, scale
layout(location = 5) in vec4 aInstTreeStyle; // yaw, speciesId, hueJitter, seed

uniform mat4 uViewProj;
uniform float uTime;

out vec3 vWorldPos;
out vec3 vNormal;
out vec2 vUv;
out vec4 vTreeInfo; // x=isFoliage, y=speciesId, z=hueJitter, w=ao

void main() {
  float sc = aInstPosScale.w;
  float yaw = aInstTreeStyle.x;
  float c = cos(yaw), s = sin(yaw);

  vec3 lp = aPosition * sc;
  if (aMeta.x > 0.5) {
    float gust = 0.65 + 0.55 * sin(aInstPosScale.x * 0.08 + aInstPosScale.z * 0.06 - uTime * 1.45);
    float ph = aInstTreeStyle.w * 6.2831 + aInstPosScale.x * 0.14 + aInstPosScale.z * 0.11 + aUv.x * 1.8;
    float amp = aMeta.x > 1.5 ? 0.14 : 0.10;
    float sway = (sin(uTime * 1.9 + ph) + 0.42 * sin(uTime * 3.2 - ph * 0.7)) * amp * gust * aMeta.z * sc;
    lp.x += sway;
    lp.z += sway * 0.58;
  }

  vec3 wp = aInstPosScale.xyz + vec3(lp.x * c - lp.z * s, lp.y, lp.x * s + lp.z * c);
  vec3 wn = normalize(vec3(aNormal.x * c - aNormal.z * s, aNormal.y, aNormal.x * s + aNormal.z * c));

  vWorldPos = wp;
  vNormal = wn;
  vUv = aUv;
  vTreeInfo = vec4(aMeta.x, aInstTreeStyle.y, aInstTreeStyle.z, aMeta.w);
  gl_Position = uViewProj * vec4(wp, 1.0);
}
`;

export const TREE_FRAG = /* glsl */ `#version 300 es
precision highp float;
precision highp sampler2DArray;

in vec3 vWorldPos;
in vec3 vNormal;
in vec2 vUv;
in vec4 vTreeInfo;

out vec4 outColor;

uniform sampler2DArray uTexTerrainAlbedo;
uniform sampler2DArray uTexLeafArray;
uniform vec3 uCameraPos;
uniform vec3 uSunDir;
uniform vec3 uSunColor;
uniform vec3 uAmbientSky;
uniform vec3 uAmbientGround;
uniform vec3 uFogColor;
uniform float uNightFactor;
uniform float uClipPlaneY;
uniform float uTime;

${GLSL_NOISE}
${GLSL_SHADOW}

void main() {
  if (vWorldPos.y < uClipPlaneY) discard;
  vec3 N = normalize(vNormal);
  vec3 V = normalize(uCameraPos - vWorldPos);
  vec3 sunDir = normalize(uSunDir);
  float dist = length(uCameraPos - vWorldPos);

  float isFoliage = vTreeInfo.x;
  float species = vTreeInfo.y;
  float jitter = vTreeInfo.z;
  float ao = clamp(vTreeInfo.w, 0.25, 1.0);

  vec3 shadowTint = mix(vec3(0.46, 0.64, 0.98), vec3(0.28, 0.38, 0.66), uNightFactor);
  float sunShadow = sampleSunShadow(vWorldPos, N, sunDir);
  float cShad = mix(cloudShadowAt(vWorldPos.xz, uTime), 1.0, uNightFactor * 0.8);

  vec3 col;
  if (isFoliage < 0.5) {
    // Textured Bark Trunk (Layer 3 timber/bark texture)
    vec3 barkTex = texture(uTexTerrainAlbedo, vec3(vUv.x * 2.0, vWorldPos.y * 0.55, 3.0)).rgb;
    vec3 barkBase = species > 4.5
      ? barkTex * vec3(0.45, 0.95, 0.52)
      : barkTex * vec3(0.66, 0.52, 0.40);
    float diff = smoothstep(-0.15, 0.55, dot(N, sunDir));
    col = barkBase * (uSunColor * diff * 0.36 * sunShadow * cShad
        + mix(uAmbientGround, uAmbientSky, N.y * 0.5 + 0.5) * ao * mix(shadowTint, vec3(1.0), sunShadow));
  } else if (isFoliage < 1.5) {
    // Genshin/BotW camera-proximity dither fade so close-up bushes/leaves NEVER obstruct the camera lens!
    if (dist < 2.3) {
      float dither = fract(sin(dot(floor(gl_FragCoord.xy), vec2(12.9898, 78.233))) * 43758.5453);
      if (dither > smoothstep(0.55, 2.3, dist)) discard;
    }
    // Alpha-Cutout Hand-Painted Anime Leaf Cluster Card (Trees + Mid-Canopy Flowering Shrubs!)
    float layer = (abs(species - 4.0) < 0.5 || abs(species - 5.0) < 0.5) ? 1.0 : 0.0;
    vec4 leafTex = texture(uTexLeafArray, vec3(vUv, layer));
    float alpha = leafTex.a + 0.10 * min(length(fwidth(vUv)) * 32.0, 1.0);
    if (alpha < 0.45) discard;

    vec3 darkLeaf, litLeaf;
    if (species < 0.5) {
      // 0: Mondstadt Lush Emerald Broadleaf (teal-emerald core -> warm sunlit chartreuse tips)
      darkLeaf = vec3(0.06, 0.28, 0.18);
      litLeaf  = mix(vec3(0.32, 0.68, 0.16), vec3(0.48, 0.76, 0.18), jitter);
    } else if (species < 1.5) {
      // 1: Liyue Golden Ginkgo / Osmanthus
      darkLeaf = vec3(0.46, 0.26, 0.05);
      litLeaf  = mix(vec3(0.95, 0.70, 0.12), vec3(1.00, 0.84, 0.22), jitter);
    } else if (species < 2.5) {
      // 2: Crimson Autumn Maple
      darkLeaf = vec3(0.38, 0.08, 0.08);
      litLeaf  = mix(vec3(0.92, 0.22, 0.14), vec3(1.00, 0.42, 0.14), jitter);
    } else if (species < 3.5) {
      // 3: Blossom Island Sakura
      darkLeaf = vec3(0.52, 0.24, 0.42);
      litLeaf  = mix(vec3(1.00, 0.68, 0.82), vec3(1.00, 0.84, 0.90), jitter);
    } else if (species < 4.5) {
      // 4: Highland Alpine Pine / Forest Fern
      darkLeaf = vec3(0.05, 0.19, 0.17);
      litLeaf  = mix(vec3(0.16, 0.44, 0.24), vec3(0.26, 0.54, 0.26), jitter);
    } else if (species < 5.5) {
      // 5: Jade Bamboo / Karst Foliage
      darkLeaf = vec3(0.08, 0.30, 0.22);
      litLeaf  = mix(vec3(0.26, 0.62, 0.30), vec3(0.38, 0.72, 0.34), jitter);
    } else if (species < 6.5) {
      // 6: Mondstadt Valberry Flowering Emerald Shrub (lush green with warm berry-blossom accents!)
      darkLeaf = vec3(0.06, 0.30, 0.16);
      litLeaf  = mix(vec3(0.24, 0.64, 0.18), vec3(0.44, 0.78, 0.20), jitter);
    } else {
      // 7: Lakeside Hydrangea Lavender-Azure Blossom Bush!
      darkLeaf = vec3(0.12, 0.32, 0.38);
      litLeaf  = mix(vec3(0.42, 0.72, 0.98), vec3(0.76, 0.66, 0.98), jitter);
    }

    float leafLum = clamp(dot(leafTex.rgb, vec3(0.333)), 0.35, 1.0);
    float rawL = dot(N, sunDir);
    float celL = smoothstep(-0.20, 0.46, rawL);
    vec3 albedo = mix(darkLeaf, litLeaf, clamp(ao * 0.55 + leafLum * 0.55 - 0.12, 0.0, 1.0));

    // Soft self-shadow + real-time canopy shadow + translucent backlit leaf glow!
    float vis = mix(0.38, 1.0, sunShadow) * cShad;
    float sss = pow(max(dot(-V, sunDir), 0.0), 3.0) * 0.58 * leafLum * (1.0 - uNightFactor * 0.85);
    vec3 direct = (albedo * celL * 0.42 + litLeaf * sss * 0.48) * uSunColor * vis;
    vec3 ambient = mix(uAmbientGround, uAmbientSky, N.y * 0.5 + 0.5) * albedo * (0.74 + 0.36 * ao) * mix(shadowTint, vec3(1.0), sunShadow * 0.7 + 0.3);
    col = direct + ambient;
  } else if (isFoliage < 2.5) {
    // 2: Tall Graceful Lakeside Cattail Reed Blades (sunlit olive-emerald gradient + backlit SSS!)
    vec3 reedRoot = vec3(0.08, 0.28, 0.14);
    vec3 reedTip = mix(vec3(0.38, 0.66, 0.18), vec3(0.54, 0.72, 0.22), jitter);
    vec3 albedo = mix(reedRoot, reedTip, smoothstep(0.1, 0.95, vUv.y));
    float vis = mix(0.45, 1.0, sunShadow) * cShad;
    float sss = pow(max(dot(-V, sunDir), 0.0), 3.0) * 0.55 * vUv.y * (1.0 - uNightFactor * 0.8);
    vec3 direct = (albedo * 0.38 + reedTip * sss * 0.45) * uSunColor * vis;
    vec3 ambient = mix(uAmbientGround, uAmbientSky, 0.3 + 0.7 * vUv.y) * albedo * ao * mix(shadowTint, vec3(1.0), sunShadow);
    col = direct + ambient;
  } else {
    // 3: Velvety Warm-Brown Cattail Heads perched on Lakeside Reeds!
    vec3 cattail = vec3(0.36, 0.19, 0.10);
    float diff = smoothstep(-0.15, 0.55, dot(N, sunDir));
    col = cattail * (uSunColor * diff * 0.42 * sunShadow * cShad + mix(uAmbientGround, uAmbientSky, 0.55) * 0.95);
  }

  float altClear = smoothstep(120.0, 480.0, uCameraPos.y);
  float fogAmt = clamp(1.0 - exp(-pow(dist * mix(0.00056, 0.00030, altClear), 1.50)), 0.0, mix(0.46, 0.34, altClear));
  col = mix(col, uFogColor, fogAmt);
  outColor = vec4(col, 1.0);
}
`;

/* ===================== 6. GROUND-BLENDED SLENDER WIND-RIPPLED GENSHIN GRASS ===================== */
export const GRASS_VERT = /* glsl */ `#version 300 es
precision highp float;

layout(location = 0) in vec3 aPosition;
layout(location = 1) in vec2 aUv;
layout(location = 2) in vec2 aMeta;
layout(location = 3) in vec4 aInstPosScale;
layout(location = 4) in vec4 aInstGrassStyle;

uniform mat4 uViewProj;
uniform vec3 uCameraPos;
uniform vec3 uPlayerPos;
uniform float uTime;
uniform float uFadeStart;
uniform float uFadeEnd;

out vec3 vWorldPos;
out vec2 vUv;
out vec2 vBaseXZ;
out vec4 vGrassInfo;

void main() {
  vec3 base = aInstPosScale.xyz;
  float dist = length(uCameraPos - base);
  float fade = 1.0 - smoothstep(uFadeStart, uFadeEnd, dist);

  if (fade <= 0.01 || (aMeta.x > 0.5 && aInstGrassStyle.z < 0.5)) {
    gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
    vWorldPos = base;
    vUv = aUv;
    vBaseXZ = base.xz;
    vGrassInfo = vec4(0.0);
    return;
  }

  float sc = aInstPosScale.w * (0.35 + 0.65 * fade);
  float yaw = aInstGrassStyle.x;
  float c = cos(yaw), s = sin(yaw);
  vec3 lp = aPosition * sc;
  vec3 rotP = vec3(lp.x * c - lp.z * s, lp.y, lp.x * s + lp.z * c);

  // Rolling Mondstadt wind-ripple waves
  float tip = aUv.y * aUv.y;
  float wave = sin(base.x * 0.14 + base.z * 0.10 - uTime * 2.4 + aMeta.y * 0.35)
             + 0.42 * sin(base.x * 0.36 - base.z * 0.24 - uTime * 3.9 + aInstGrassStyle.w * 6.28);
  rotP.x += wave * 0.17 * tip * sc;
  rotP.z += wave * 0.10 * tip * sc;

  // Radial player push-aside bend
  vec2 toTuft = base.xz - uPlayerPos.xz;
  float pDist = length(toTuft);
  if (pDist < 1.85 && pDist > 0.001) {
    float push = (1.0 - smoothstep(0.25, 1.85, pDist)) * aUv.y;
    vec2 dir = toTuft / pDist;
    rotP.x += dir.x * push * 0.55;
    rotP.z += dir.y * push * 0.55;
    rotP.y -= push * 0.22;
  }

  vec3 wp = base + rotP;
  vWorldPos = wp;
  vUv = aUv;
  vBaseXZ = base.xz;
  vGrassInfo = vec4(aMeta.x, aInstGrassStyle.y, aInstGrassStyle.z, fade);
  gl_Position = uViewProj * vec4(wp, 1.0);
}
`;

export const GRASS_FRAG = /* glsl */ `#version 300 es
precision highp float;

in vec3 vWorldPos;
in vec2 vUv;
in vec2 vBaseXZ;
in vec4 vGrassInfo;

out vec4 outColor;

uniform vec3 uCameraPos;
uniform vec3 uSunDir;
uniform vec3 uSunColor;
uniform vec3 uAmbientSky;
uniform vec3 uAmbientGround;
uniform vec3 uFogColor;
uniform float uNightFactor;
uniform float uTime;

${GLSL_NOISE}
${GLSL_SHADOW}

void main() {
  float isFlower = vGrassInfo.x;
  float flowerType = vGrassInfo.z;
  float dist = length(uCameraPos - vWorldPos);
  vec3 V = normalize(uCameraPos - vWorldPos);
  vec3 sunDir = normalize(uSunDir);

  // Seamless ground-blended root color matching terrain's biomeGrassPalette!
  vec3 groundCol = biomeGrassPalette(vBaseXZ);
  vec3 tipCol = groundCol * vec3(1.38, 1.44, 0.96) + vec3(0.06, 0.08, 0.0);
  vec3 baseCol = mix(groundCol * 0.86, tipCol, smoothstep(0.14, 0.94, vUv.y));

  vec3 flowerEmissive = vec3(0.0);
  if (isFlower > 0.5) {
    if (flowerType < 1.5) baseCol = vec3(1.00, 0.99, 0.95);       // Cecilia Pure White
    else if (flowerType < 2.5) baseCol = vec3(1.00, 0.80, 0.16);  // Sweet Flower Gold
    else if (flowerType < 3.5) {
      baseCol = vec3(0.32, 0.92, 1.00);                           // Small Lamp Grass (glows luminous cyan!)
      flowerEmissive = vec3(0.24, 0.96, 1.00) * (0.65 + 2.55 * uNightFactor);
    } else {
      baseCol = vec3(0.98, 0.36, 0.20);                           // Windwheel Aster Crimson-Orange
    }
  }

  float sunShadow = sampleSunShadow(vWorldPos, vec3(0.0, 1.0, 0.0), sunDir);
  float cShad = mix(cloudShadowAt(vWorldPos.xz, uTime), 1.0, uNightFactor * 0.8);
  vec3 shadowTint = mix(vec3(0.46, 0.65, 0.98), vec3(0.28, 0.38, 0.66), uNightFactor);

  float backlit = pow(max(dot(-V, sunDir), 0.0), 3.0) * 0.44 * vUv.y * (1.0 - uNightFactor * 0.8);
  vec3 direct = baseCol * uSunColor * (0.29 + 0.16 * vUv.y + backlit) * sunShadow * cShad;
  vec3 ambient = mix(uAmbientGround, uAmbientSky, 0.35 + 0.65 * vUv.y) * baseCol * (0.68 + 0.34 * vUv.y) * mix(shadowTint, vec3(1.0), sunShadow);
  vec3 col = direct + ambient + flowerEmissive;

  float fogAmt = clamp(1.0 - exp(-pow(dist * 0.0022, 1.65)), 0.0, 0.52);
  col = mix(col, uFogColor, fogAmt);
  outColor = vec4(col, 1.0);
}
`;

/* ===================== 7. INSTANCED ARTICLE MONOLITHS, BEAMS, SHADOW & TRAIL ===================== */
export const MONOLITH_VERT = /* glsl */ `#version 300 es
precision highp float;

layout(location = 0) in vec3 aPosition;
layout(location = 1) in vec3 aNormal;
layout(location = 2) in vec2 aUv;
layout(location = 3) in vec4 aMeta;
layout(location = 4) in vec4 aInstPosScale;
layout(location = 5) in vec4 aInstColorState;
layout(location = 6) in vec2 aInstFlags;

uniform mat4 uViewProj;
uniform float uTime;

out vec3 vWorldPos;
out vec3 vNormal;
out vec4 vMeta;
out vec4 vInstColor;
out vec2 vInstFlags;

void main() {
  float partId = aMeta.x;
  float sc = aInstPosScale.w;
  float readState = aInstColorState.w;
  float hl = aInstFlags.x;
  float phase = aInstFlags.y;
  vec3 localPos = aPosition;
  vec3 localNrm = aNormal;

  if (partId > 0.5 && partId < 1.5) {
    float spin = uTime * (0.75 + hl * 1.45) + phase * 6.2831;
    float bob = sin(uTime * 2.1 + phase * 6.2831) * 0.20;
    float cs = cos(spin), sn = sin(spin);
    localPos = vec3(localPos.x * cs - localPos.z * sn, localPos.y + 2.05 + bob + hl * 0.26, localPos.x * sn + localPos.z * cs);
    localNrm = vec3(localNrm.x * cs - localNrm.z * sn, localNrm.y, localNrm.x * sn + localNrm.z * cs);
  } else if (partId > 1.5) {
    if (readState < 0.5) {
      localPos = vec3(0.0);
    } else {
      float spin = -uTime * 1.15 + phase * 6.2831;
      float cs = cos(spin), sn = sin(spin);
      float tilt = 0.22;
      float ct = cos(tilt), st = sin(tilt);
      vec3 rPos = vec3(localPos.x * cs - localPos.z * sn, localPos.y, localPos.x * sn + localPos.z * cs);
      localPos = vec3(rPos.x, rPos.y * ct - rPos.z * st + 2.12, rPos.y * st + rPos.z * ct);
      vec3 rNrm = vec3(localNrm.x * cs - localNrm.z * sn, localNrm.y, localNrm.x * sn + localNrm.z * cs);
      localNrm = vec3(rNrm.x, rNrm.y * ct - rNrm.z * st, rNrm.y * st + rNrm.z * ct);
    }
  }

  vec3 wp = aInstPosScale.xyz + localPos * sc;
  vWorldPos = wp;
  vNormal = normalize(localNrm);
  vMeta = aMeta;
  vInstColor = aInstColorState;
  vInstFlags = aInstFlags;
  gl_Position = uViewProj * vec4(wp, 1.0);
}
`;

export const MONOLITH_FRAG = /* glsl */ `#version 300 es
precision highp float;

in vec3 vWorldPos;
in vec3 vNormal;
in vec4 vMeta;
in vec4 vInstColor;
in vec2 vInstFlags;

out vec4 outColor;

uniform vec3 uCameraPos;
uniform vec3 uSunDir;
uniform vec3 uSunColor;
uniform vec3 uAmbientSky;
uniform vec3 uFogColor;
uniform float uNightFactor;
uniform float uTime;

${GLSL_SHADOW}

void main() {
  vec3 N = normalize(vNormal);
  vec3 V = normalize(uCameraPos - vWorldPos);
  vec3 L = normalize(uSunDir);
  float partId = vMeta.x;
  float emMask = vMeta.z;
  float readState = vInstColor.w;
  float hl = vInstFlags.x;
  float phase = vInstFlags.y;
  float dist = length(uCameraPos - vWorldPos);

  vec3 crystalCol = mix(vInstColor.rgb, vec3(0.98, 0.80, 0.34), readState * 0.72);
  float NdotL = max(dot(N, L), 0.0);
  float fres = pow(1.0 - clamp(dot(N, V), 0.0, 1.0), 2.4);
  float pulse = 0.84 + 0.16 * sin(uTime * (2.6 + hl * 3.0) + phase * 6.2831);
  float sunShadow = sampleSunShadow(vWorldPos, N, L);

  vec3 color;
  if (partId < 0.5) {
    vec3 base = vec3(0.58, 0.56, 0.52);
    vec3 lit = base * (uSunColor * NdotL * 0.36 * sunShadow + uAmbientSky * 0.72);
    vec3 rune = crystalCol * emMask * (1.25 + hl * 1.4) * pulse;
    color = lit + rune;
  } else if (partId < 1.5) {
    vec3 lit = crystalCol * (0.28 + NdotL * 0.55) + vec3(1.0) * pow(max(dot(reflect(-L, N), V), 0.0), 28.0) * 0.55;
    float boost = mix(1.05, 1.65, uNightFactor) + hl * 1.25;
    color = lit + crystalCol * (0.55 + fres * 1.45) * boost * pulse;
  } else {
    color = vec3(1.0, 0.84, 0.36) * (1.65 + hl * 0.9);
  }

  float fogAmt = clamp(1.0 - exp(-pow(dist * 0.0022, 1.65)), 0.0, 0.52);
  color = mix(color, uFogColor, fogAmt);
  outColor = vec4(color, 1.0);
}
`;

export const BEAM_VERT = /* glsl */ `#version 300 es
precision highp float;
layout(location = 0) in vec3 aPosition;
layout(location = 2) in vec2 aUv;
layout(location = 4) in vec4 aInstPosScale;
layout(location = 5) in vec4 aInstColorState;
layout(location = 6) in vec2 aInstFlags;
uniform mat4 uViewProj;
out vec2 vUv;
out vec3 vColor;
out float vIntensity;
void main() {
  float readState = aInstColorState.w;
  float hl = aInstFlags.x;
  float beamH = mix(12.0, 4.5, readState) + hl * 5.0;
  vec3 wp = aInstPosScale.xyz + vec3(aPosition.x * aInstPosScale.w, aPosition.y * beamH + 1.0, aPosition.z * aInstPosScale.w);
  vUv = aUv;
  vColor = mix(aInstColorState.rgb, vec3(0.98, 0.80, 0.36), readState * 0.72);
  vIntensity = mix(0.42, 0.14, readState) + hl * 0.48;
  gl_Position = uViewProj * vec4(wp, 1.0);
}
`;

export const BEAM_FRAG = /* glsl */ `#version 300 es
precision highp float;
in vec2 vUv;
in vec3 vColor;
in float vIntensity;
out vec4 outColor;
uniform float uTime;
uniform float uNightFactor;
void main() {
  float vFade = pow(max(1.0 - vUv.y, 0.0), 1.9) * smoothstep(0.0, 0.12, vUv.y);
  float shimmer = 0.78 + 0.22 * sin(vUv.y * 16.0 - uTime * 3.8 + vUv.x * 6.2831);
  float nightBoost = mix(0.54, 1.15, uNightFactor);
  vec3 col = vColor * vFade * vIntensity * shimmer * nightBoost;
  outColor = vec4(col, vFade * vIntensity * nightBoost);
}
`;

export const UPDRAFT_VERT = /* glsl */ `#version 300 es
precision highp float;
layout(location = 0) in vec3 aPosition;
layout(location = 1) in vec2 aUv;
uniform mat4 uViewProj;
out vec2 vUv;
out vec3 vWorldPos;
void main() {
  vUv = aUv;
  vWorldPos = aPosition;
  gl_Position = uViewProj * vec4(aPosition, 1.0);
}
`;

export const UPDRAFT_FRAG = /* glsl */ `#version 300 es
precision highp float;
in vec2 vUv;
in vec3 vWorldPos;
out vec4 outColor;
uniform float uTime;
uniform float uNightFactor;
void main() {
  // Spiraling Genshin Anemo turquoise-white wind ribbons rising skyward! (strictly NaN-safe pow base!)
  float vFade = smoothstep(0.0, 0.14, vUv.y) * pow(max(1.0 - vUv.y, 0.0), 1.35);
  float spiral1 = sin((vUv.x * 6.28318 * 3.0) + vUv.y * 14.0 - uTime * 5.8);
  float spiral2 = sin((vUv.x * 6.28318 * 5.0) - vUv.y * 18.0 - uTime * 7.6);
  float streak = smoothstep(0.35, 0.94, spiral1 * 0.65 + 0.35) * 0.72 + smoothstep(0.55, 0.98, spiral2) * 0.45;
  float alpha = clamp(vFade * (0.08 + streak * 0.48) * mix(0.85, 1.15, uNightFactor), 0.0, 0.95);
  vec3 col = mix(vec3(0.28, 0.94, 0.88), vec3(0.88, 1.0, 0.98), smoothstep(0.45, 0.95, streak));
  outColor = vec4(max(col * alpha * 1.45, vec3(0.0)), alpha);
}
`;

export const LIGHTSHAFT_VERT = /* glsl */ `#version 300 es
precision highp float;
layout(location = 0) in vec3 aPosition;
layout(location = 1) in vec3 aUvKind;
uniform mat4 uViewProj;
out vec3 vUvKind;
out vec3 vWorldPos;
void main() {
  vUvKind = aUvKind;
  vWorldPos = aPosition;
  gl_Position = uViewProj * vec4(aPosition, 1.0);
}
`;

export const LIGHTSHAFT_FRAG = /* glsl */ `#version 300 es
precision highp float;
in vec3 vUvKind;
in vec3 vWorldPos;
out vec4 outColor;
uniform vec3 uCameraPos;
uniform vec3 uSunColor;
uniform float uTime;
uniform float uNightFactor;

vec3 rainbowSpectrum(float t) {
  vec3 c = vec3(1.0, 0.32, 0.28);
  c = mix(c, vec3(1.0, 0.68, 0.22), smoothstep(0.08, 0.26, t));
  c = mix(c, vec3(0.98, 0.95, 0.32), smoothstep(0.26, 0.44, t));
  c = mix(c, vec3(0.32, 0.92, 0.48), smoothstep(0.44, 0.62, t));
  c = mix(c, vec3(0.26, 0.78, 1.00), smoothstep(0.62, 0.80, t));
  c = mix(c, vec3(0.62, 0.44, 0.98), smoothstep(0.80, 0.96, t));
  return c;
}

void main() {
  float u = vUvKind.x;
  float v = vUvKind.y;
  float kind = vUvKind.z;
  float dist = length(uCameraPos - vWorldPos);
  if (kind < 0.5) {
    // Pastel 7-Band Northern Waterfall Spectral Rainbow (visible in Daylight/Dawn!)
    float dayVis = 1.0 - smoothstep(0.15, 0.75, uNightFactor);
    float bandFade = sin(clamp(u, 0.0, 1.0) * 3.14159);
    float arcFade = smoothstep(0.0, 0.16, v) * smoothstep(1.0, 0.84, v);
    float shimmer = 0.86 + 0.14 * sin(uTime * 1.4 + v * 9.0);
    float a = clamp(bandFade * arcFade * dayVis * shimmer * 0.52, 0.0, 0.62);
    vec3 col = rainbowSpectrum(u);
    outColor = vec4(col * a * 1.38, a);
  } else if (kind < 1.5) {
    // Diagonal Sun-Dappled Volumetric Crepuscular Light Shafts (warm gold day -> silver moonbeams night!)
    float sideFade = pow(max(sin(clamp(u, 0.0, 1.0) * 3.14159), 0.0), 1.8);
    float vertFade = smoothstep(0.0, 0.24, v) * pow(max(1.0 - v, 0.0), 1.4);
    float nearFade = smoothstep(4.5, 16.0, dist) * smoothstep(135.0, 40.0, dist);
    float mote = 0.82 + 0.18 * sin(v * 14.0 - uTime * 1.2 + u * 6.0);
    vec3 beamCol = mix(normalize(uSunColor + vec3(0.01)) * vec3(1.15, 1.02, 0.78), vec3(0.45, 0.72, 1.0), uNightFactor);
    float a = clamp(sideFade * vertFade * nearFade * mote * mix(0.13, 0.08, uNightFactor), 0.0, 0.25);
    outColor = vec4(beamCol * a * 1.35, a);
  } else {
    // High-Altitude Drifting Cloud-Sea Layers ringing Starsnatch Peak (y = 26..42m, Qingyun Peak sea-of-clouds!)
    vec2 p = vec2(u - 0.5, v - 0.5) * 2.0;
    float rMask = smoothstep(1.0, 0.18, length(p));
    float w1 = sin((u * 5.2 + uTime * 0.045) * 3.14159) * cos((v * 4.4 - uTime * 0.032) * 3.14159);
    float w2 = sin((u * 9.5 - uTime * 0.065 + v * 4.0) * 3.14159) * 0.5;
    float puff = smoothstep(-0.35, 0.85, w1 * 0.65 + w2 * 0.35 + 0.38);
    float nearFade = smoothstep(5.5, 22.0, dist) * smoothstep(1800.0, 260.0, dist);
    float a = clamp(rMask * puff * nearFade * mix(0.36, 0.20, uNightFactor), 0.0, 0.46);
    vec3 dayCloud = mix(vec3(0.92, 0.96, 1.0), normalize(uSunColor + vec3(0.01)) * vec3(1.08, 1.02, 0.92), 0.45);
    vec3 cloudCol = mix(dayCloud, vec3(0.36, 0.48, 0.72), uNightFactor);
    outColor = vec4(cloudCol * a * 1.15, a);
  }
}
`;

export const SHADOW_VERT = /* glsl */ `#version 300 es
precision highp float;
layout(location = 0) in vec3 aPosition;
layout(location = 1) in vec2 aUv;
uniform mat4 uViewProj;
uniform vec3 uShadowPos;
uniform float uShadowScale;
out vec2 vUv;
void main() {
  vec3 wp = uShadowPos + aPosition * uShadowScale;
  vUv = aUv;
  gl_Position = uViewProj * vec4(wp, 1.0);
}
`;

export const SHADOW_FRAG = /* glsl */ `#version 300 es
precision highp float;
in vec2 vUv;
out vec4 outColor;
uniform float uShadowAlpha;
void main() {
  float d = length(vUv * 2.0 - 1.0);
  float a = smoothstep(1.0, 0.08, d) * uShadowAlpha * 0.55;
  outColor = vec4(0.06, 0.12, 0.22, a);
}
`;

export const TRAIL_VERT = /* glsl */ `#version 300 es
precision highp float;
layout(location = 0) in vec3 aPosition;
layout(location = 1) in float aAge;
uniform mat4 uViewProj;
out float vAge;
void main() {
  vAge = aAge;
  gl_Position = uViewProj * vec4(aPosition, 1.0);
  gl_PointSize = mix(15.5, 3.0, clamp(aAge, 0.0, 1.0));
}
`;

export const TRAIL_FRAG = /* glsl */ `#version 300 es
precision highp float;
in float vAge;
out vec4 outColor;
void main() {
  float d = length(gl_PointCoord - 0.5);
  if (d > 0.5) discard;
  float core = pow(1.0 - d * 2.0, 1.45);
  float alpha = core * (1.0 - clamp(vAge, 0.0, 1.0)) * 0.92;
  vec3 col = mix(vec3(0.42, 1.0, 0.96), vec3(1.0, 0.86, 0.34), vAge) * 1.45;
  outColor = vec4(col * alpha, alpha);
}
`;

/* ===================== 7B. LIVING WILDLIFE (SOARING BIRDS & TEYVAT BUTTERFLIES) ===================== */
export const WILDLIFE_VERT = /* glsl */ `#version 300 es
precision highp float;

layout(location = 0) in vec3 aPosition;
layout(location = 1) in vec2 aUv;
layout(location = 2) in vec2 aMeta;
layout(location = 3) in vec4 aInstA; // centerX, baseY, centerZ, orbitR
layout(location = 4) in vec4 aInstB; // speed, phase, scale, kind (0=bird, 1..4=butterfly)

uniform mat4 uViewProj;
uniform float uTime;

out vec2 vUv;
out vec3 vWorldPos;
out float vKind;
out float vShade;

void main() {
  float kind = aInstB.w;
  float speed = aInstB.x;
  float phase = aInstB.y;
  float sc = aInstB.z;
  float orbitR = aInstA.w;
  float isBird = step(kind, 0.5);

  float ang = phase + uTime * speed;
  float wx = aInstA.x + cos(ang) * orbitR;
  float wz = aInstA.z + sin(ang) * orbitR;
  float bob = isBird > 0.5
    ? sin(uTime * 0.75 + phase * 2.0) * 1.65
    : sin(uTime * 3.2 + phase * 5.0) * 0.42 + cos(uTime * 1.9 + phase) * 0.25;
  float wy = aInstA.y + bob;

  // Heading tangent along circular orbit
  float dirSign = speed >= 0.0 ? 1.0 : -1.0;
  float yaw = atan(-sin(ang) * dirSign, cos(ang) * dirSign);

  // Wing flap animation (graceful soar-and-flap for birds, brisk flutter for butterflies!)
  float flapFreq = isBird > 0.5 ? 5.2 : 16.5;
  float glideEnv = isBird > 0.5 ? smoothstep(-0.2, 0.5, sin(uTime * 0.85 + phase * 3.0)) : 1.0;
  float flap = sin(uTime * flapFreq + phase * 9.0) * (isBird > 0.5 ? 0.58 * glideEnv + 0.08 : 0.92);

  vec3 lp = aPosition * sc;
  lp.y += abs(aPosition.x) * sc * flap * aMeta.x;
  // Subtle wing-bank into turn
  float bank = dirSign * (isBird > 0.5 ? 0.22 : 0.12);
  float cb = cos(bank), sb = sin(bank);
  lp = vec3(lp.x * cb - lp.y * sb, lp.x * sb + lp.y * cb, lp.z);

  float cy = cos(yaw), sy = sin(yaw);
  vec3 wp = vec3(wx + lp.x * cy + lp.z * sy, wy + lp.y, wz - lp.x * sy + lp.z * cy);

  vUv = aUv;
  vWorldPos = wp;
  vKind = kind;
  vShade = aMeta.y;
  gl_Position = uViewProj * vec4(wp, 1.0);
}
`;

export const WILDLIFE_FRAG = /* glsl */ `#version 300 es
precision highp float;

in vec2 vUv;
in vec3 vWorldPos;
in float vKind;
in float vShade;

out vec4 outColor;

uniform vec3 uCameraPos;
uniform vec3 uSunColor;
uniform vec3 uFogColor;
uniform float uNightFactor;

void main() {
  float dist = length(uCameraPos - vWorldPos);
  vec3 col;
  vec3 em = vec3(0.0);
  if (vKind < 0.5) {
    // Soaring Mondstadt White Gull / Dove with dark slate wingtips
    float tip = smoothstep(0.68, 0.98, abs(vUv.x));
    col = mix(vec3(0.98, 0.97, 0.94), vec3(0.24, 0.30, 0.42), tip * 0.72) * vShade;
    col *= mix(vec3(0.85) + uSunColor * 0.24, vec3(0.36, 0.44, 0.62), uNightFactor);
  } else {
    // Luminous Teyvat Butterflies (1=Golden, 2=Anemo Crystal-Fly Cyan, 3=Sakura Pink, 4=Maple Orange)
    if (vKind < 1.5) col = vec3(1.0, 0.84, 0.28);
    else if (vKind < 2.5) col = vec3(0.34, 0.95, 1.0);
    else if (vKind < 3.5) col = vec3(1.0, 0.68, 0.84);
    else col = vec3(1.0, 0.48, 0.22);
    float edge = smoothstep(0.4, 1.0, abs(vUv.x));
    col = mix(col * 0.72, col * 1.15, edge) * vShade;
    em = col * mix(0.45, 1.65, uNightFactor);
  }
  col += em;
  float fogAmt = clamp(1.0 - exp(-pow(dist * 0.0022, 1.65)), 0.0, 0.52);
  col = mix(col, uFogColor, fogAmt);
  outColor = vec4(col, 1.0);
}
`;

/* ===================== 7C. UNDERWATER SWIMMING KOI FISH ===================== */
export const KOI_VERT = /* glsl */ `#version 300 es
precision highp float;

layout(location = 0) in vec3 aPosition;
layout(location = 1) in vec2 aUv;
layout(location = 2) in vec2 aMeta;
layout(location = 3) in vec4 aInstA; // centerX, depthY, centerZ, orbitR
layout(location = 4) in vec4 aInstB; // speed, phase, scale, patternKind

uniform mat4 uViewProj;
uniform float uTime;

out vec2 vUv;
out float vKind;
out float vShade;

void main() {
  float speed = aInstB.x;
  float phase = aInstB.y;
  float sc = aInstB.z;
  float orbitR = aInstA.w;
  float ang = phase + uTime * speed;
  float dirSign = speed >= 0.0 ? 1.0 : -1.0;

  // Lazy figure-8 / undulating circular glide beneath Starfell Lake shallows + joyful periodic surface leaps!
  float rad = orbitR + sin(ang * 2.0 + phase) * 0.95;
  float wx = aInstA.x + cos(ang) * rad;
  float wz = aInstA.z + sin(ang) * rad;
  float leapPeriod = 11.5 + fract(phase * 1.73) * 7.5;
  float leapT = mod(uTime + phase * 3.7, leapPeriod);
  float leapDur = 1.05;
  float leapArc = 0.0;
  float leapPitch = 0.0;
  if (leapT < leapDur) {
    float lt = leapT / leapDur;
    leapArc = sin(lt * 3.14159265) * (0.68 + 0.18 * sc);
    leapPitch = -cos(lt * 3.14159265) * 0.62;
  }
  float wy = aInstA.y + sin(uTime * 1.5 + phase * 3.0) * 0.06 + leapArc;
  float yaw = atan(-sin(ang) * dirSign, cos(ang) * dirSign);

  // Sinusoidal S-curve Koi body & tail fin swimming wave + leap pitch!
  vec3 lp = aPosition * sc;
  float swimWave = sin(uTime * (leapArc > 0.01 ? 14.5 : 8.2) + phase * 11.0 - aPosition.z * 5.2) * 0.14 * sc * aMeta.x;
  lp.x += swimWave;
  if (leapArc > 0.001) {
    float cp = cos(leapPitch), sp = sin(leapPitch);
    float py = lp.y * cp - lp.z * sp;
    float pz = lp.y * sp + lp.z * cp;
    lp.y = py;
    lp.z = pz;
  }

  float cy = cos(yaw), sy = sin(yaw);
  vec3 wp = vec3(wx + lp.x * cy + lp.z * sy, wy + lp.y, wz - lp.x * sy + lp.z * cy);

  vUv = aUv;
  vKind = aInstB.w;
  vShade = aMeta.y;
  gl_Position = uViewProj * vec4(wp, 1.0);
}
`;

export const KOI_FRAG = /* glsl */ `#version 300 es
precision highp float;

in vec2 vUv;
in float vKind;
in float vShade;

out vec4 outColor;

uniform float uNightFactor;

void main() {
  vec3 col;
  float patchM = smoothstep(0.18, 0.52, sin(vUv.y * 12.0 + vUv.x * 3.0) * 0.5 + 0.5);
  if (vKind < 0.5) {
    // 0: 绯红锦鲤 Kohaku Pure White & Vibrant Vermilion Crimson
    col = mix(vec3(1.22, 1.12, 1.02), vec3(1.98, 0.18, 0.05), patchM);
  } else if (vKind < 1.5) {
    // 1: 金鳞锦鲤 Yamabuki Luminous Imperial Gold
    col = mix(vec3(1.92, 0.98, 0.08), vec3(1.56, 1.26, 0.30), patchM);
  } else if (vKind < 2.5) {
    // 2: 星落青鲈 Emerald-Silver River Bass
    col = mix(vec3(0.24, 1.15, 0.72), vec3(1.12, 1.32, 1.28), patchM);
  } else if (vKind < 3.5) {
    // 3: 碧玉仙鱼 Celestial Turquoise & Gold Spirit Koi
    col = mix(vec3(0.20, 1.32, 1.48), vec3(1.85, 1.18, 0.18), patchM);
  } else if (vKind < 4.5) {
    // 4: 落霞红鲷 Sunset Vermilion-Orange & Ivory Snapper
    col = mix(vec3(1.95, 0.48, 0.10), vec3(1.28, 1.15, 0.98), patchM);
  } else {
    // 5: 星辉龙鱼 Rare Iridescent Starlight Dragonfish
    col = mix(vec3(0.75, 0.56, 1.92), vec3(0.35, 1.65, 1.98), patchM);
  }
  col *= vShade * mix(1.18, 0.78, uNightFactor);
  outColor = vec4(col, 1.0);
}
`;

/* ===================== 7D. 3D FISHING LINE RIBBON ===================== */
export const FISHLINE_VERT = /* glsl */ `#version 300 es
precision highp float;
layout(location = 0) in vec3 aPosition;
uniform mat4 uViewProj;
void main() {
  gl_Position = uViewProj * vec4(aPosition, 1.0);
}
`;

export const FISHLINE_FRAG = /* glsl */ `#version 300 es
precision highp float;
uniform vec4 uColor;
out vec4 outColor;
void main() {
  outColor = uColor;
}
`;

/* ===================== 8. NATURE PARTICLES ===================== */
export const NIAGARA_VERT = /* glsl */ `#version 300 es
precision highp float;
layout(location = 0) in vec4 aSeed;
uniform mat4 uViewProj;
uniform vec3 uCameraPos;
uniform float uTime;
out float vAlpha;
out float vKind;
out float vRot;
void main() {
  float kind = aSeed.w;
  vec3 pos;
  float dist;
  if (kind >= 1.5) {
    // Localized Environmental VFX: 2.x=Cottage Chimney Smoke, 3.x=Waterfall Mist, 4.x=Campfire Embers
    float ph = fract(kind);
    float age = fract(uTime * (kind < 2.5 ? 0.16 : kind < 3.5 ? 0.34 : 0.48) + ph);
    if (kind < 2.5) {
      pos = aSeed.xyz + vec3(age * 2.8 + sin(uTime * 1.1 + ph * 6.28) * 0.45 * age, age * 7.8, -age * 1.6 + cos(uTime * 0.9 + ph * 6.28) * 0.45 * age);
      dist = length(uCameraPos - pos);
      gl_PointSize = clamp((24.0 + age * 42.0) / max(dist * 0.12, 1.0), 3.0, 26.0);
      vAlpha = sin(age * 3.14159) * smoothstep(130.0, 20.0, dist) * 0.42;
    } else if (kind < 3.5) {
      pos = aSeed.xyz + vec3(sin(ph * 18.0 + uTime) * 1.6 * age, age * 4.2, cos(ph * 14.0 + uTime) * 1.6 * age);
      dist = length(uCameraPos - pos);
      gl_PointSize = clamp((28.0 + age * 48.0) / max(dist * 0.12, 1.0), 3.0, 28.0);
      vAlpha = sin(age * 3.14159) * smoothstep(130.0, 16.0, dist) * 0.46;
    } else if (kind < 4.5) {
      pos = aSeed.xyz + vec3(sin(uTime * 3.8 + ph * 25.0) * 0.35 * age, age * 3.2, cos(uTime * 3.2 + ph * 19.0) * 0.35 * age);
      dist = length(uCameraPos - pos);
      gl_PointSize = clamp(24.0 / max(dist * 0.14, 1.0), 2.0, 9.0);
      vAlpha = (1.0 - age) * smoothstep(110.0, 12.0, dist) * 0.92;
    } else {
      // 5.x: High-Altitude Glistening Mount Everest Snowflakes drifting gracefully in alpine breeze!
      float snowAge = fract(uTime * 0.14 + ph);
      pos = aSeed.xyz + vec3(sin(uTime * 1.1 + ph * 23.0) * 3.4 + snowAge * 5.2, -snowAge * 24.0, cos(uTime * 0.9 + ph * 17.0) * 3.4);
      dist = length(uCameraPos - pos);
      gl_PointSize = clamp(44.0 / max(dist * 0.11, 1.0), 3.0, 11.5);
      vAlpha = sin(snowAge * 3.14159) * smoothstep(155.0, 16.0, dist) * 0.95;
    }
    gl_Position = uViewProj * vec4(pos, 1.0);
    vKind = floor(kind);
    vRot = uTime + ph * 6.28;
    return;
  }

  float radius = aSeed.x;
  float baseAngle = aSeed.y;
  float baseY = aSeed.z;
  float speed = mix(0.035, 0.014, clamp(radius / 95.0, 0.0, 1.0));
  float ang = baseAngle + uTime * speed + sin(uTime * 0.4 + kind * 12.0) * 0.08;
  float driftY = baseY + sin(uTime * 0.85 + baseAngle * 3.0) * 1.15;
  if (kind > 0.35 && kind < 0.72) {
    driftY = mod(baseY - uTime * 0.55 + 20.0, 16.0) + 0.5;
  }
  pos = vec3(cos(ang) * radius, driftY, sin(ang) * radius);
  dist = length(uCameraPos - pos);
  gl_Position = uViewProj * vec4(pos, 1.0);
  gl_PointSize = clamp((kind > 0.72 ? 28.0 : 22.0) / max(dist * 0.14, 1.0), 1.6, 11.0);
  vAlpha = smoothstep(135.0, 18.0, dist) * (0.48 + 0.35 * sin(uTime * 1.8 + baseAngle * 7.0));
  vKind = kind;
  vRot = uTime * 1.4 + baseAngle * 5.0;
}
`;

export const NIAGARA_FRAG = /* glsl */ `#version 300 es
precision highp float;
in float vAlpha;
in float vKind;
in float vRot;
out vec4 outColor;
uniform float uNightFactor;
void main() {
  vec2 p = gl_PointCoord - 0.5;
  float c = cos(vRot), s = sin(vRot);
  vec2 rp = vec2(p.x * c - p.y * s, p.x * s + p.y * c);
  if (vKind >= 1.5) {
    float d = length(p);
    if (d > 0.5) discard;
    float soft = pow(1.0 - d * 2.0, 1.8);
    if (vKind < 2.5) {
      vec3 col = mix(vec3(0.95, 0.94, 0.92), vec3(0.36, 0.42, 0.54), uNightFactor);
      outColor = vec4(col * soft * vAlpha * 0.55, soft * vAlpha * 0.55);
    } else if (vKind < 3.5) {
      vec3 col = mix(vec3(0.76, 0.96, 1.0), vec3(0.28, 0.52, 0.68), uNightFactor);
      outColor = vec4(col * soft * vAlpha * 0.62, soft * vAlpha * 0.62);
    } else if (vKind < 4.5) {
      vec3 col = vec3(1.0, 0.62, 0.16) * mix(1.3, 2.2, uNightFactor);
      outColor = vec4(col * soft * vAlpha, soft * vAlpha);
    } else {
      // Sparkling Alpine Snow Crystals atop Mount Everest!
      vec3 col = mix(vec3(0.96, 0.99, 1.00), vec3(0.76, 0.88, 1.00), uNightFactor) * 1.15;
      outColor = vec4(col * soft * vAlpha, soft * vAlpha);
    }
    return;
  }
  if (vKind < 0.35) {
    float d = length(p);
    if (d > 0.5) discard;
    float soft = pow(1.0 - d * 2.0, 1.9);
    vec3 col = mix(vec3(1.0, 0.99, 0.90), vec3(0.72, 0.92, 1.0), uNightFactor);
    outColor = vec4(col * soft * vAlpha * 0.9, soft * vAlpha);
  } else if (vKind < 0.72) {
    float d = length(vec2(rp.x * 1.85, rp.y * 1.1));
    if (d > 0.5) discard;
    float mask = smoothstep(0.5, 0.22, d);
    vec3 col = vKind < 0.54 ? vec3(1.0, 0.72, 0.82) : vec3(0.98, 0.44, 0.18);
    col *= mix(1.0, 0.48, uNightFactor);
    outColor = vec4(col * mask * vAlpha * 0.85, mask * vAlpha * 0.85);
  } else {
    float d = length(p);
    if (d > 0.5) discard;
    float soft = pow(1.0 - d * 2.0, 2.2);
    vec3 col = vKind > 0.86 ? vec3(1.0, 0.82, 0.30) : vec3(0.32, 0.92, 1.0);
    float boost = mix(0.85, 1.85, uNightFactor);
    outColor = vec4(col * soft * vAlpha * boost, soft * vAlpha);
  }
}
`;

/* ===================== 9. BLOOM, VOLUMETRIC GOD-RAYS, GENSHIN ACES & FXAA 3.11 ===================== */
export const BRIGHTPASS_FRAG = /* glsl */ `#version 300 es
precision highp float;
in vec2 vUv;
out vec4 outColor;
uniform sampler2D uScene;
uniform float uThreshold;
void main() {
  vec3 c = texture(uScene, vUv).rgb;
  if (any(isnan(c)) || any(isinf(c))) c = vec3(0.0);
  c = clamp(c, vec3(0.0), vec3(18.0));
  float lum = dot(c, vec3(0.2126, 0.7152, 0.0722));
  float knee = 0.36;
  float soft = clamp((lum - uThreshold + knee) / (2.0 * knee), 0.0, 1.0);
  float contrib = max(lum - uThreshold, 0.0) + soft * soft * knee;
  outColor = vec4(c * (contrib / max(lum, 1e-4)), 1.0);
}
`;

export const BLUR_FRAG = /* glsl */ `#version 300 es
precision highp float;
in vec2 vUv;
out vec4 outColor;
uniform sampler2D uTex;
uniform vec2 uDir;
void main() {
  vec2 texel = 1.0 / vec2(textureSize(uTex, 0));
  vec3 sum = texture(uTex, vUv).rgb * 0.227027;
  sum += texture(uTex, vUv + uDir * texel * 1.384615).rgb * 0.316216;
  sum += texture(uTex, vUv - uDir * texel * 1.384615).rgb * 0.316216;
  sum += texture(uTex, vUv + uDir * texel * 3.230769).rgb * 0.070270;
  sum += texture(uTex, vUv - uDir * texel * 3.230769).rgb * 0.070270;
  outColor = vec4(sum, 1.0);
}
`;

export const COMPOSITE_FRAG = /* glsl */ `#version 300 es
precision highp float;
in vec2 vUv;
out vec4 outColor;

uniform sampler2D uScene;
uniform sampler2D uBloom;
uniform vec3 uSunColor;
uniform vec2 uSunScreenUv;
uniform float uSunForward;
uniform float uExposure;
uniform float uBloomIntensity;
uniform float uNightFactor;
uniform float uReaderDim;

vec3 acesFilm(vec3 x) {
  const float a = 2.51, b = 0.03, c = 2.43, d = 0.59, e = 0.14;
  return clamp((x * (a * x + b)) / (x * (c * x + d) + e), 0.0, 1.0);
}

void main() {
  vec2 cUv = vUv - 0.5;
  float r2 = dot(cUv, cUv);
  vec2 ca = cUv * (0.0010 * r2);

  vec3 col;
  col.r = texture(uScene, vUv + ca).r;
  col.g = texture(uScene, vUv).g;
  col.b = texture(uScene, vUv - ca).b;
  if (any(isnan(col)) || any(isinf(col))) col = vec3(0.0);
  col = max(col, vec3(0.0));

  vec3 bloom = max(texture(uBloom, vUv).rgb, vec3(0.0));
  if (any(isnan(bloom)) || any(isinf(bloom))) bloom = vec3(0.0);
  vec3 streak = (texture(uBloom, vUv + vec2(0.012, 0.0)).rgb + texture(uBloom, vUv - vec2(0.012, 0.0)).rgb) * 0.22;
  float bloomWeight = mix(0.30, 0.72, uNightFactor) * uBloomIntensity;
  col += (bloom + streak) * bloomWeight;

  // Screen-Space Volumetric Sun God-Rays (12-tap interleaved radial crepuscular shafts!)
  if (uSunForward > 0.04) {
    vec2 delta = (uSunScreenUv - vUv) * 0.068;
    float jitter = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453);
    vec2 sampleUv = vUv + delta * jitter;
    vec3 shafts = vec3(0.0);
    float decay = 1.0;
    for (int i = 0; i < 12; i++) {
      vec3 s = texture(uBloom, clamp(sampleUv, 0.0, 1.0)).rgb;
      shafts += s * decay;
      decay *= 0.88;
      sampleUv += delta;
    }
    float sunDistFade = pow(clamp(1.0 - length(vUv - uSunScreenUv) * 0.85, 0.0, 1.0), 1.8);
    col += (shafts / 12.0) * normalize(uSunColor + vec3(0.01)) * sunDistFade * uSunForward * mix(0.46, 0.18, uNightFactor);
    // Subtle warm sun-facing atmospheric lens halo
    float sunHalo = pow(clamp(1.0 - length((vUv - uSunScreenUv) * vec2(1.4, 1.0)), 0.0, 1.0), 4.5);
    col += normalize(uSunColor + vec3(0.01)) * sunHalo * uSunForward * mix(0.18, 0.04, uNightFactor);
  }

  // Genshin Split-Tone ACES Filmic Color Grading (vibrant Mondstadt azure/emerald + crisp periwinkle shadows!)
  col = acesFilm(col * uExposure);
  float luma = dot(col, vec3(0.2126, 0.7152, 0.0722));
  col = mix(vec3(luma), col, mix(1.24, 1.12, uNightFactor));
  vec3 coolLift = vec3(0.95, 0.99, 1.05);
  vec3 warmGain = vec3(1.04, 1.01, 0.95);
  col *= mix(coolLift, warmGain, smoothstep(0.16, 0.78, luma));

  col *= clamp(1.0 - r2 * mix(0.30, 0.65, uNightFactor), 0.54, 1.0);
  col *= mix(1.0, 0.32, uReaderDim);

  // sRGB output + luma in alpha channel for crisp FXAA 3.11 edge detection!
  col = pow(max(col, vec3(0.0)), vec3(1.0 / 2.2));
  float outLuma = dot(col, vec3(0.299, 0.587, 0.114));
  outColor = vec4(col, outLuma);
}
`;

export const FXAA_FRAG = /* glsl */ `#version 300 es
precision highp float;
in vec2 vUv;
out vec4 outColor;
uniform sampler2D uLdr;

void main() {
  vec2 invRes = 1.0 / vec2(textureSize(uLdr, 0));
  vec4 cM  = texture(uLdr, vUv);
  float lM = cM.a;
  float lNW = texture(uLdr, vUv + vec2(-1.0, -1.0) * invRes).a;
  float lNE = texture(uLdr, vUv + vec2( 1.0, -1.0) * invRes).a;
  float lSW = texture(uLdr, vUv + vec2(-1.0,  1.0) * invRes).a;
  float lSE = texture(uLdr, vUv + vec2( 1.0,  1.0) * invRes).a;

  float lMin = min(lM, min(min(lNW, lNE), min(lSW, lSE)));
  float lMax = max(lM, max(max(lNW, lNE), max(lSW, lSE)));
  float range = lMax - lMin;
  if (range < max(0.0312, lMax * 0.125)) {
    outColor = vec4(cM.rgb, 1.0);
    return;
  }

  vec2 dir;
  dir.x = -((lNW + lNE) - (lSW + lSE));
  dir.y =  ((lNW + lSW) - (lNE + lSE));
  float dirReduce = max((lNW + lNE + lSW + lSE) * 0.03125, 1.0 / 128.0);
  float rcpDirMin = 1.0 / (min(abs(dir.x), abs(dir.y)) + dirReduce);
  dir = clamp(dir * rcpDirMin, vec2(-6.0), vec2(6.0)) * invRes;

  vec3 rgbA = 0.5 * (
    texture(uLdr, vUv + dir * (1.0 / 3.0 - 0.5)).rgb +
    texture(uLdr, vUv + dir * (2.0 / 3.0 - 0.5)).rgb
  );
  vec3 rgbB = rgbA * 0.5 + 0.25 * (
    texture(uLdr, vUv + dir * -0.5).rgb +
    texture(uLdr, vUv + dir *  0.5).rgb
  );
  float lB = dot(rgbB, vec3(0.299, 0.587, 0.114));
  outColor = vec4((lB < lMin || lB > lMax) ? rgbA : rgbB, 1.0);
}
`;
