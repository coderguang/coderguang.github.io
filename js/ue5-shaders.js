/**
 * Pure-WebGL2 Genshin Impact x UE5 Stylized-PBR Shaders (GLSL ES 3.00)
 * - Sunlit Teyvat Sky Dome with Beer-Lambert Cumulus Clouds, Horizon Mountains & Time-of-Day
 * - Multi-Biome Splatting Terrain (Lush Grass, Sand Shores, Stratified Cliffs, Flagstone Roads, Cloud Shadows)
 * - Crystal Lake Water & Waterfall Cascade (Depth Absorption, Animated Foam, Sky Fresnel, Sun Glints)
 * - GPU-Instanced Multi-Species Trees (Wind Sway + Subsurface Sun Translucency)
 * - GPU-Instanced 8,400 Wind-Swaying Grass & Wildflower Tufts (Rolling Wind + Player Push-Aside)
 * - Instanced Mossy Boulders & Liyue Karst Pillars
 * - Dandelion Seeds, Sakura/Maple Petals & Seelie Elemental Wisps
 * - Daylight-Calibrated HDR ACES Filmic Bloom Pipeline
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
  vec2 uv = xz * 0.0095 + vec2(t * 0.011, -t * 0.008) * 18.0;
  float c = fbm4(uv);
  return mix(0.66, 1.0, smoothstep(0.44, 0.66, c));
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

/* ===================== 1. TEYVAT ATMOSPHERIC SKY & VOLUMETRIC CLOUDS ===================== */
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

  // 3-stop Teyvat Sky Gradient
  vec3 sky = mix(uSkyHorizon, uSkyMid, smoothstep(-0.04, 0.24, elev));
  sky = mix(sky, uSkyZenith, smoothstep(0.18, 0.78, elev));

  // Warm Mie scatter & golden horizon glow near sun
  float mieWide = pow(sunDot, 5.0) * (0.34 - 0.14 * uNightFactor);
  float mieTight = pow(sunDot, 42.0) * (0.85 - 0.35 * uNightFactor);
  sky += uSunColor * (mieWide + mieTight) * (0.65 + 0.35 * (1.0 - smoothstep(0.0, 0.45, elev)));

  // Crisp solar/lunar disc
  float sunDisc = smoothstep(0.9990, 0.9997, sunDot);
  sky += uSunColor * sunDisc * mix(2.2, 1.4, uNightFactor);

  // Volumetric-style drifting Cumulus Clouds (Beer-Lambert self-shadow + silver lining)
  if (rd.y > 0.015) {
    vec2 cloudUv = rd.xz / (rd.y + 0.16) * 0.58 + vec2(uTime * 0.011, -uTime * 0.008);
    float n1 = fbm4(cloudUv * 1.15);
    float n2 = fbm4(cloudUv * 2.4 - vec2(uTime * 0.005, 0.0));
    float density = smoothstep(0.46, 0.80, n1 * 0.72 + n2 * 0.38);

    // Directional derivative toward sun for sunlit billowy cloud tops vs lavender-blue undersides
    vec2 sunOff = sunDir.xz * 0.085;
    float dSun = fbm4((cloudUv + sunOff) * 1.15) * 0.72 + fbm4((cloudUv + sunOff) * 2.4) * 0.38;
    float lit = clamp((n1 * 0.72 + n2 * 0.38 - dSun) * 3.1 + 0.64, 0.0, 1.0);
    float silver = pow(sunDot, 5.0) * (1.0 - density * 0.5) * 0.85 * (1.0 - uNightFactor * 0.7);

    vec3 cloudShadowCol = mix(vec3(0.56, 0.69, 0.86), vec3(0.11, 0.16, 0.28), uNightFactor);
    vec3 cloudLitCol = mix(vec3(1.06, 1.03, 0.97) * mix(vec3(1.0), uSunColor * 0.42, 0.55), vec3(0.32, 0.42, 0.64), uNightFactor);
    vec3 cloudCol = mix(cloudShadowCol, cloudLitCol, lit) + uSunColor * silver * 0.35;

    float horizonFade = smoothstep(0.015, 0.16, rd.y) * (1.0 - smoothstep(0.75, 0.98, rd.y) * 0.25);
    sky = mix(sky, cloudCol, density * horizonFade * mix(0.88, 0.52, uNightFactor));
  }

  // Distant Layered Liyue/Mondstadt Mountain Silhouettes near Horizon
  float az = atan(rd.z, rd.x);
  float mtnFar = 0.015 + 0.075 * fbm4(vec2(az * 2.4 + 3.1, 1.4));
  float mtnNear = -0.01 + 0.052 * fbm4(vec2(az * 4.2 - 1.7, 5.2));
  vec3 farCol = mix(uSkyHorizon * 0.86, uSkyMid * 0.75, 0.42);
  vec3 nearCol = mix(uSkyHorizon * 0.68, vec3(0.18, 0.34, 0.42) * (1.0 - 0.75 * uNightFactor), 0.48);
  sky = mix(sky, farCol, smoothstep(mtnFar + 0.012, mtnFar - 0.008, rd.y) * smoothstep(-0.10, 0.0, rd.y));
  sky = mix(sky, nearCol, smoothstep(mtnNear + 0.010, mtnNear - 0.006, rd.y) * smoothstep(-0.10, 0.0, rd.y));

  // Twinkling Starfield at Night / Dusk
  if (uNightFactor > 0.05 && rd.y > 0.04) {
    vec2 starUv = floor(rd.xz / (rd.y + 0.22) * 140.0);
    float st = hash21(starUv);
    if (st > 0.992) {
      float tw = 0.55 + 0.45 * sin(uTime * 2.6 + st * 220.0);
      sky += vec3(0.82, 0.92, 1.0) * tw * uNightFactor * smoothstep(0.04, 0.32, rd.y) * 1.65;
    }
  }

  outColor = vec4(sky, 1.0);
}
`;

/* ===================== 2. MAIN SCENE VERT (TERRAIN, LANDMARKS, CORE, CHARACTER) ===================== */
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

  // Material 8: GPU-Simulated Flowing Adventurer Energy Cape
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

/* ===================== 2B. INSTANCED BOULDER & LIYUE KARST VERT ===================== */
export const BOULDER_VERT = /* glsl */ `#version 300 es
precision highp float;

layout(location = 0) in vec3 aPosition;
layout(location = 1) in vec3 aNormal;
layout(location = 2) in vec2 aUv;
layout(location = 3) in vec4 aMeta;
layout(location = 4) in vec4 aInstPosScale; // x, y, z, scaleXZ
layout(location = 5) in vec4 aInstStyle;    // scaleY, yaw, isKarst, seed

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

  // Correct non-uniform scale normal transform
  vec3 ln = normalize(aNormal / max(sc, vec3(0.01)));
  vec3 wn = normalize(vec3(ln.x * c - ln.z * s, ln.y, ln.x * s + ln.z * c));

  vWorldPos = wp;
  vNormal = wn;
  vUv = vec2(aInstStyle.z, aInstStyle.w);
  vMeta = vec4(aInstStyle.w, 10.0, 0.0, aMeta.w);
  gl_Position = uViewProj * vec4(wp, 1.0);
}
`;

/* ===================== 3. GENSHIN STYLIZED-PBR SCENE FRAGMENT SHADER ===================== */
export const SCENE_FRAG = /* glsl */ `#version 300 es
precision highp float;

in vec3 vWorldPos;
in vec3 vNormal;
in vec2 vUv;
in vec4 vMeta;

out vec4 outColor;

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
uniform float uTime;

const float PI = 3.14159265;

${GLSL_NOISE}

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

vec3 biomeGrassPalette(vec2 xz) {
  float r = length(xz);
  float ang = atan(xz.y, xz.x);
  float nMacro = fbm4(xz * 0.032 + vec2(3.1, -2.4));
  float nMicro = noise2(xz * 0.42);

  // Smooth weights for each biome quadrant
  vec3 emerald = mix(vec3(0.14, 0.42, 0.16), vec3(0.36, 0.62, 0.16), nMacro * 0.72 + nMicro * 0.28);
  vec3 pineTurf = mix(vec3(0.10, 0.30, 0.18), vec3(0.22, 0.45, 0.20), nMacro * 0.7 + nMicro * 0.3);
  vec3 autumnTurf = mix(vec3(0.42, 0.36, 0.13), vec3(0.58, 0.42, 0.12), nMacro * 0.75 + nMicro * 0.25);
  vec3 jadeTurf = mix(vec3(0.14, 0.38, 0.22), vec3(0.28, 0.52, 0.26), nMacro * 0.7 + nMicro * 0.3);
  vec3 shoreMeadow = mix(vec3(0.16, 0.46, 0.20), vec3(0.34, 0.58, 0.22), nMacro * 0.7 + nMicro * 0.3);

  // Angular smooth blends matching the 5 outer zones + central blossom island
  float wPine = smoothstep(0.3, 0.85, cos(ang - (-1.5708)));
  float wMeadow = smoothstep(0.3, 0.85, cos(ang - (-0.3142)));
  float wMaple = smoothstep(0.3, 0.85, cos(ang - 0.9425));
  float wKarst = smoothstep(0.3, 0.85, cos(ang - 2.1991));
  float wCove = smoothstep(0.3, 0.85, cos(ang - (-2.8274)));

  vec3 col = emerald;
  col = mix(col, pineTurf, wPine * 0.78);
  col = mix(col, emerald * vec3(1.06, 1.08, 0.96), wMeadow * 0.65);
  col = mix(col, autumnTurf, wMaple * 0.85);
  col = mix(col, jadeTurf, wKarst * 0.75);
  col = mix(col, shoreMeadow, wCove * 0.65);

  // Central Blossom Island lush spring moss & fallen sakura petals
  float isl = 1.0 - smoothstep(10.0, 18.0, r);
  float petal = smoothstep(0.76, 0.90, noise2(xz * 1.15)) * isl;
  col = mix(col, mix(vec3(0.22, 0.52, 0.21), vec3(0.95, 0.68, 0.78), petal * 0.55), isl);

  return col;
}

void main() {
  vec3 N = normalize(vNormal);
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
    // 0: Multi-Biome Open-World Terrain
    vec3 grass = biomeGrassPalette(vWorldPos.xz);

    // Stratified Liyue / Mondstadt Limestone Cliffs where slope is steep
    float slope = 1.0 - clamp(N.y, 0.0, 1.0);
    float cliffMask = smoothstep(0.14, 0.34, slope);
    float strata = 0.5 + 0.5 * sin(vWorldPos.y * 2.4 + fbm4(vWorldPos.xz * 0.14) * 5.2);
    vec3 rockWarm = mix(vec3(0.32, 0.29, 0.26), vec3(0.56, 0.49, 0.39), strata);
    vec3 rockCool = mix(vec3(0.22, 0.25, 0.28), vec3(0.42, 0.44, 0.46), strata);
    vec3 rockCol = mix(rockWarm, rockCool, smoothstep(75.0, 118.0, length(vWorldPos.xz)) * 0.42);
    albedo = mix(grass, rockCol, cliffMask);
    roughness = mix(0.86, 0.72, cliffMask);

    // Warm Sandy & Pebble Shoreline near Starfell Lake (uWaterY = -0.80)
    float shoreDist = vWorldPos.y - uWaterY;
    float sandMask = (1.0 - smoothstep(-0.1, 0.88, shoreDist)) * (1.0 - cliffMask * 0.75);
    float pebble = noise2(vWorldPos.xz * 2.4);
    vec3 sandDry = mix(vec3(0.68, 0.61, 0.45), vec3(0.76, 0.70, 0.54), pebble);
    vec3 sandWet = sandDry * 0.58;
    float wet = 1.0 - smoothstep(-0.05, 0.24, shoreDist);
    albedo = mix(albedo, mix(sandDry, sandWet, wet), sandMask);
    roughness = mix(roughness, mix(0.80, 0.28, wet), sandMask);

    // Natural Sunlit Cobblestone / Dirt Winding Trails (roadMask in vUv.x)
    float road = smoothstep(0.18, 0.72, vUv.x) * (1.0 - cliffMask * 0.8) * smoothstep(-0.1, 0.4, shoreDist);
    vec2 tileUv = vWorldPos.xz * 0.85;
    float cobble = smoothstep(0.12, 0.28, abs(sin(tileUv.x * 3.14)) * abs(sin(tileUv.y * 3.14)));
    vec3 pathCol = mix(vec3(0.46, 0.42, 0.35), vec3(0.66, 0.61, 0.50), cobble * 0.75 + noise2(vWorldPos.xz * 0.8) * 0.25);
    albedo = mix(albedo, pathCol, road * 0.88);
    roughness = mix(roughness, 0.74, road);
  } else if (matId < 1.5) {
    // 1: Floating Obsidian-Gold Armor Shards & Satellite Nodes
    albedo = vec3(0.12, 0.16, 0.24);
    metallic = 0.82;
    roughness = 0.24;
    emissive = mix(vec3(0.18, 0.78, 1.0), vec3(1.0, 0.72, 0.26), 0.35) * emMask * 2.2;
  } else if (matId < 2.5) {
    // 2: Brushed Champagne-Gold & Titanium Gyroscope Rings
    albedo = vec3(0.82, 0.74, 0.54);
    metallic = 0.88;
    roughness = 0.22;
    emissive = vec3(0.32, 0.88, 1.0) * emMask * 2.4;
  } else if (matId < 3.5) {
    // 3: Central Incandescent Server Core (Anemo-Cyan & Golden Energy)
    float pulse = 0.82 + 0.18 * sin(uTime * 2.4 + vWorldPos.y * 2.2);
    float fres = pow(1.0 - clamp(dot(N, V), 0.0, 1.0), 2.2);
    albedo = vec3(0.18, 0.32, 0.48);
    metallic = 0.55;
    roughness = 0.18;
    emissive = mix(vec3(0.14, 0.82, 1.0), vec3(1.0, 0.78, 0.32), fres) * (1.85 * pulse);
  } else if (matId < 4.5) {
    // 4: Genshin Teleport Waypoint Shrine Spire & Resonance Crystal
    albedo = vec3(0.72, 0.74, 0.78);
    metallic = 0.35;
    roughness = 0.38;
    float pulse = 0.78 + 0.22 * sin(uTime * 3.0 + vMeta.x);
    emissive = vec3(0.22, 0.86, 1.0) * emMask * 2.5 * pulse;
  } else if (matId < 7.5) {
    // 7: Playable Adventurer Armor (Ivory-Titanium + Slate Blue + Glowing Cyan Gem)
    albedo = vec3(0.20, 0.25, 0.34);
    metallic = 0.62;
    roughness = 0.30;
    float pulse = 0.85 + 0.15 * sin(uTime * 3.6);
    emissive = mix(vec3(0.22, 0.88, 1.0), vec3(1.0, 0.78, 0.30), 0.25) * emMask * 2.4 * pulse;
  } else if (matId < 8.5) {
    // 8: Adventurer Flowing Scarf / Energy Cape (Cerulean-Teal + Gold Trim)
    float t = vUv.y;
    albedo = mix(vec3(0.08, 0.26, 0.44), vec3(0.18, 0.62, 0.84), t);
    metallic = 0.12;
    roughness = 0.52;
    float edge = smoothstep(0.36, 0.50, abs(vUv.x - 0.5));
    float hem = smoothstep(0.78, 1.0, t);
    emissive = mix(vec3(0.18, 0.78, 1.0), vec3(1.0, 0.80, 0.34), edge) * (edge * 0.75 + hem * 0.95);
  } else if (matId < 10.5) {
    // 10: Instanced Mossy Boulders & Liyue Karst Pillars
    float isKarst = vUv.x;
    float strata = 0.5 + 0.5 * sin(vWorldPos.y * 1.9 + fbm4(vWorldPos.xz * 0.25) * 4.0);
    vec3 limestone = mix(vec3(0.34, 0.31, 0.28), vec3(0.58, 0.51, 0.40), strata);
    vec3 karstCol = mix(vec3(0.28, 0.30, 0.31), vec3(0.50, 0.46, 0.38), strata);
    vec3 rock = mix(limestone, karstCol, isKarst);
    float moss = smoothstep(0.52, 0.84, N.y) * smoothstep(0.25, 0.75, noise2(vWorldPos.xz * 0.45 + vMeta.x * 7.0));
    albedo = mix(rock, vec3(0.18, 0.44, 0.18), moss * 0.82);
    roughness = mix(0.74, 0.88, moss);
  } else if (matId < 11.5) {
    // 11: Warm Weathered Timber (Bridges, Pier, Windmill Sails)
    float grain = 0.5 + 0.5 * sin((vWorldPos.x + vWorldPos.z) * 5.2 + noise2(vWorldPos.xz * 1.6) * 2.5);
    albedo = mix(vec3(0.34, 0.22, 0.13), vec3(0.49, 0.33, 0.19), grain);
    roughness = 0.78;
  } else if (matId < 12.5) {
    // 12: Warm Carved Mondstadt Sandstone (Pavilion, Stone Arch Bridge, Ruins, Windmill Tower)
    float blockN = noise2(vWorldPos.xz * 1.3 + vWorldPos.y * 1.1);
    vec3 stone = mix(vec3(0.46, 0.44, 0.39), vec3(0.62, 0.59, 0.52), blockN);
    float moss = smoothstep(0.68, 0.92, N.y) * smoothstep(0.42, 0.80, noise2(vWorldPos.xz * 0.55));
    albedo = mix(stone, vec3(0.18, 0.42, 0.18), moss * 0.48);
    roughness = 0.72;
    emissive = vec3(0.28, 0.82, 1.0) * emMask * 0.7;
  } else {
    // 13: Stone Lantern Warm Glowing Amber Paper Core
    albedo = vec3(1.0, 0.86, 0.52);
    roughness = 0.4;
    emissive = vec3(1.0, 0.66, 0.22) * mix(1.35, 3.4, uNightFactor);
  }

  // Stylized Genshin Cel-PBR Lighting
  float rawNdotL = dot(N, sunDir);
  float NdotL = max(rawNdotL, 0.0);
  // Soft anime diffuse ramp prevents muddy harsh terminator while keeping sculptural 3D depth
  float celDiffuse = mix(NdotL, smoothstep(-0.14, 0.42, rawNdotL), 0.46);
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

  // Drifting cloud shadow modulates direct sunlight across terrain & landmarks
  float cShad = mix(cloudShadowAt(vWorldPos.xz, uTime), 1.0, uNightFactor * 0.8);
  vec3 direct = (kD * albedo / PI * celDiffuse + spec * NdotL) * uSunColor * cShad;

  // Sky-Blue & Ground-Bounce Hemisphere Ambient (Genshin crisp bright shadows)
  float hemiT = N.y * 0.5 + 0.5;
  vec3 ambient = mix(uAmbientGround, uAmbientSky, hemiT) * albedo * cavityAO * (1.0 - metallic * 0.55);

  // Subtle Grazing Sun/Sky Fresnel Rim for crisp Genshin silhouette separation
  float rim = pow(1.0 - NdotV, 3.6) * (0.16 + 0.14 * (1.0 - roughness));
  ambient += mix(uSkyHorizon, uSunColor * 0.45, 0.35) * rim * (0.6 + 0.4 * NdotL);

  // Soft Central Sanctuary Core Radiance (stronger at dusk/night)
  vec3 toCore = uCorePos - vWorldPos;
  float coreD2 = dot(toCore, toCore) + 12.0;
  float coreAtten = (14.0 + 18.0 * uNightFactor) / coreD2;
  vec3 coreGlow = vec3(0.24, 0.84, 1.0) * albedo * coreAtten * max(dot(N, normalize(toCore)), 0.18);

  vec3 color = direct + ambient + coreGlow + emissive;

  // Crisp Genshin Aerial Perspective (crystal-clear blue distance haze, never milky!)
  float fogDist = 1.0 - exp(-pow(dist * 0.0024, 1.65));
  float heightFog = exp(-max(vWorldPos.y + 2.0, 0.0) * 0.14) * 0.10;
  float fogAmt = clamp(fogDist + heightFog * smoothstep(48.0, 140.0, dist), 0.0, 0.56);
  vec3 fogCol = mix(uFogColor, uSunColor * 0.42, pow(max(dot(-V, sunDir), 0.0), 5.0) * 0.25 * (1.0 - uNightFactor));
  color = mix(color, fogCol, fogAmt);

  outColor = vec4(color, 1.0);
}
`;

/* ===================== 4. CRYSTAL LAKE WATER & WATERFALL SHADER ===================== */
export const WATER_VERT = /* glsl */ `#version 300 es
precision highp float;

layout(location = 0) in vec3 aPosition;
layout(location = 1) in vec2 aUv;
layout(location = 2) in vec2 aWaterData; // x = depth, y = foamHint (>1.5 = waterfall)

uniform mat4 uViewProj;
uniform float uTime;

out vec3 vWorldPos;
out vec2 vUv;
out vec2 vWaterData;

void main() {
  vec3 pos = aPosition;
  if (aWaterData.y < 1.5) {
    float amp = 0.032 * smoothstep(0.0, 0.75, aWaterData.x);
    pos.y += (sin(pos.x * 0.82 + uTime * 1.9) * cos(pos.z * 0.76 - uTime * 1.5)
           + 0.45 * sin((pos.x + pos.z) * 1.35 + uTime * 2.6)) * amp;
  }
  vWorldPos = pos;
  vUv = aUv;
  vWaterData = aWaterData;
  gl_Position = uViewProj * vec4(pos, 1.0);
}
`;

export const WATER_FRAG = /* glsl */ `#version 300 es
precision highp float;

in vec3 vWorldPos;
in vec2 vUv;
in vec2 vWaterData;

out vec4 outColor;

uniform vec3 uCameraPos;
uniform vec3 uSunDir;
uniform vec3 uSunColor;
uniform vec3 uSkyZenith;
uniform vec3 uSkyHorizon;
uniform vec3 uFogColor;
uniform float uNightFactor;
uniform float uTime;

${GLSL_NOISE}

void main() {
  vec3 V = normalize(uCameraPos - vWorldPos);
  vec3 sunDir = normalize(uSunDir);
  float dist = length(uCameraPos - vWorldPos);

  // Waterfall Cascade Branch
  if (vWaterData.y > 1.5) {
    float flow = fbm4(vec2(vUv.x * 4.5, vUv.y * 2.2 - uTime * 2.8));
    float streak = smoothstep(0.32, 0.74, flow);
    vec3 wfCol = mix(vec3(0.32, 0.82, 0.94), vec3(0.95, 0.99, 1.0), streak) * mix(1.05, 0.48, uNightFactor);
    float edgeFade = smoothstep(0.0, 0.16, vUv.x) * smoothstep(1.0, 0.84, vUv.x);
    float fogAmt = clamp(1.0 - exp(-pow(dist * 0.0052, 1.55)), 0.0, 0.82);
    outColor = vec4(mix(wfCol, uFogColor, fogAmt), (0.62 + streak * 0.34) * edgeFade);
    return;
  }

  float depth = max(vWaterData.x, 0.0);

  // Dual scrolling wave normals for shimmering Genshin water surface
  vec2 uv1 = vWorldPos.xz * 0.38 + vec2(uTime * 0.24, uTime * 0.16);
  vec2 uv2 = vWorldPos.xz * 0.62 - vec2(uTime * 0.19, -uTime * 0.28);
  float h1 = noise2(uv1);
  float h2 = noise2(uv2);
  float h1x = noise2(uv1 + vec2(0.18, 0.0));
  float h1z = noise2(uv1 + vec2(0.0, 0.18));
  float h2x = noise2(uv2 + vec2(0.18, 0.0));
  float h2z = noise2(uv2 + vec2(0.0, 0.18));
  vec3 N = normalize(vec3((h1 - h1x + (h2 - h2x) * 0.7) * 0.36, 1.0, (h1 - h1z + (h2 - h2z) * 0.7) * 0.36));

  // Depth-based Crystal Turquoise -> Deep Cerulean-Emerald Color Absorption
  vec3 shallowCol = mix(vec3(0.18, 0.78, 0.76), vec3(0.08, 0.26, 0.36), uNightFactor);
  vec3 deepCol = mix(vec3(0.04, 0.28, 0.50), vec3(0.02, 0.08, 0.18), uNightFactor);
  vec3 waterBody = mix(shallowCol, deepCol, 1.0 - exp(-depth * 0.92));

  // Subtle submerged turquoise sun caustics in shallow coves
  float caustic = smoothstep(0.60, 0.88, noise2(vWorldPos.xz * 0.85 + vec2(uTime * 0.42, -uTime * 0.31)));
  waterBody += vec3(0.16, 0.42, 0.44) * caustic * exp(-depth * 1.1) * (1.0 - uNightFactor * 0.7);

  // Fresnel Sky Reflection & Sparkling Sun Glints
  float NdotV = max(dot(N, V), 0.001);
  float fres = 0.06 + 0.94 * pow(1.0 - NdotV, 4.2);
  vec3 R = reflect(-V, N);
  vec3 skyRefl = mix(uSkyHorizon, uSkyZenith, smoothstep(0.0, 0.55, max(R.y, 0.0)));

  // Crisp Genshin water sparkles
  float glintTight = pow(max(dot(R, sunDir), 0.0), 190.0);
  float glintWide = pow(max(dot(R, sunDir), 0.0), 28.0) * 0.14;
  vec3 sunGlint = uSunColor * (glintTight * 2.1 + glintWide);

  vec3 col = mix(waterBody, skyRefl, fres * 0.74) + sunGlint;

  // Animated White Shoreline & Splash Foam Rings
  float foamZone = max(1.0 - smoothstep(0.02, 0.52, depth), vWaterData.y);
  float waveBand = sin(depth * 16.0 - uTime * 3.0) * 0.5 + 0.5;
  float foamNoise = noise2(vWorldPos.xz * 1.75 + vec2(uTime * 0.32, -uTime * 0.24));
  float foam = smoothstep(0.46, 0.76, waveBand * 0.55 + foamNoise * 0.65) * foamZone;
  float edgeLine = (1.0 - smoothstep(0.0, 0.14, depth)) * 0.85;
  float totalFoam = clamp(max(foam, edgeLine), 0.0, 1.0);
  vec3 foamCol = mix(vec3(0.92, 0.98, 1.0), vec3(0.36, 0.54, 0.72), uNightFactor);
  col = mix(col, foamCol, totalFoam * 0.86);

  float fogAmt = clamp(1.0 - exp(-pow(dist * 0.0024, 1.65)), 0.0, 0.54);
  col = mix(col, uFogColor, fogAmt);

  float alpha = clamp(mix(0.40, 0.92, 1.0 - exp(-depth * 1.55)) + totalFoam * 0.45, 0.0, 0.98);
  outColor = vec4(col, alpha);
}
`;

/* ===================== 5. GPU-INSTANCED TREES (WIND SWAY + SUBSURFACE SCATTER) ===================== */
export const TREE_VERT = /* glsl */ `#version 300 es
precision highp float;

layout(location = 0) in vec3 aPosition;
layout(location = 1) in vec3 aNormal;
layout(location = 2) in vec2 aUv;
layout(location = 3) in vec4 aMeta;          // x=isFoliage, y=matId, z=windWeight, w=ao
layout(location = 4) in vec4 aInstPosScale;  // x, y, z, scale
layout(location = 5) in vec4 aInstTreeStyle; // yaw, speciesId, hueJitter, seed

uniform mat4 uViewProj;
uniform float uTime;

out vec3 vWorldPos;
out vec3 vNormal;
out vec4 vTreeInfo; // x=isFoliage, y=speciesId, z=hueJitter, w=ao

void main() {
  float sc = aInstPosScale.w;
  float yaw = aInstTreeStyle.x;
  float c = cos(yaw), s = sin(yaw);

  vec3 lp = aPosition * sc;
  // Gentle foliage wind sway on canopy vertices
  if (aMeta.x > 0.5) {
    float ph = aInstTreeStyle.w * 6.2831 + aInstPosScale.x * 0.14 + aInstPosScale.z * 0.11;
    float sway = (sin(uTime * 1.85 + ph) + 0.42 * sin(uTime * 3.1 - ph * 0.7)) * 0.11 * aMeta.z * sc;
    lp.x += sway;
    lp.z += sway * 0.58;
  }

  vec3 wp = aInstPosScale.xyz + vec3(lp.x * c - lp.z * s, lp.y, lp.x * s + lp.z * c);
  vec3 wn = normalize(vec3(aNormal.x * c - aNormal.z * s, aNormal.y, aNormal.x * s + aNormal.z * c));

  vWorldPos = wp;
  vNormal = wn;
  vTreeInfo = vec4(aMeta.x, aInstTreeStyle.y, aInstTreeStyle.z, aMeta.w);
  gl_Position = uViewProj * vec4(wp, 1.0);
}
`;

export const TREE_FRAG = /* glsl */ `#version 300 es
precision highp float;

in vec3 vWorldPos;
in vec3 vNormal;
in vec4 vTreeInfo;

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

void main() {
  vec3 N = normalize(vNormal);
  vec3 V = normalize(uCameraPos - vWorldPos);
  vec3 sunDir = normalize(uSunDir);
  float dist = length(uCameraPos - vWorldPos);

  float isFoliage = vTreeInfo.x;
  float species = vTreeInfo.y;
  float jitter = vTreeInfo.z;
  float ao = clamp(vTreeInfo.w, 0.25, 1.0);

  vec3 col;
  if (isFoliage < 0.5) {
    // Organic Tree Bark
    float bark = noise2(vec2(vWorldPos.y * 2.2, (vWorldPos.x + vWorldPos.z) * 3.0));
    vec3 barkBase = species > 4.5
      ? mix(vec3(0.20, 0.42, 0.22), vec3(0.32, 0.56, 0.28), bark) // Jade Bamboo culms
      : mix(vec3(0.22, 0.14, 0.09), vec3(0.34, 0.22, 0.14), bark);
    float diff = smoothstep(-0.15, 0.55, dot(N, sunDir));
    float cShad = mix(cloudShadowAt(vWorldPos.xz, uTime), 1.0, uNightFactor * 0.8);
    col = barkBase * (uSunColor * diff * 0.36 * cShad + mix(uAmbientGround, uAmbientSky, N.y * 0.5 + 0.5) * ao);
  } else {
    // Multi-Species Vibrant Genshin Canopy Palette
    vec3 darkLeaf, litLeaf;
    if (species < 0.5) {
      // 0: Mondstadt Emerald Broadleaf
      darkLeaf = vec3(0.08, 0.30, 0.16);
      litLeaf  = mix(vec3(0.28, 0.62, 0.18), vec3(0.42, 0.70, 0.20), jitter);
    } else if (species < 1.5) {
      // 1: Liyue Golden Ginkgo / Osmanthus
      darkLeaf = vec3(0.48, 0.28, 0.05);
      litLeaf  = mix(vec3(0.92, 0.68, 0.14), vec3(1.00, 0.80, 0.24), jitter);
    } else if (species < 2.5) {
      // 2: Crimson Autumn Maple
      darkLeaf = vec3(0.42, 0.10, 0.08);
      litLeaf  = mix(vec3(0.88, 0.24, 0.15), vec3(0.98, 0.42, 0.16), jitter);
    } else if (species < 3.5) {
      // 3: Inazuma / Island Sakura Blossom
      darkLeaf = vec3(0.56, 0.28, 0.42);
      litLeaf  = mix(vec3(0.98, 0.68, 0.80), vec3(1.00, 0.82, 0.88), jitter);
    } else if (species < 4.5) {
      // 4: Highland Alpine Pine
      darkLeaf = vec3(0.06, 0.20, 0.16);
      litLeaf  = mix(vec3(0.14, 0.40, 0.24), vec3(0.22, 0.48, 0.26), jitter);
    } else {
      // 5: Jade Bamboo / Karst Canopy
      darkLeaf = vec3(0.09, 0.32, 0.22);
      litLeaf  = mix(vec3(0.24, 0.58, 0.32), vec3(0.36, 0.68, 0.36), jitter);
    }

    float leafTex = noise2(vWorldPos.xz * 1.4 + vWorldPos.y * 0.9);
    float rawL = dot(N, sunDir);
    float celL = smoothstep(-0.22, 0.48, rawL);
    vec3 albedo = mix(darkLeaf, litLeaf, clamp(ao * 0.65 + leafTex * 0.35, 0.0, 1.0));

    float cShad = mix(cloudShadowAt(vWorldPos.xz, uTime), 1.0, uNightFactor * 0.8);
    // Warm sunlit diffuse + Subsurface sun-scatter translucency through leaves!
    float sss = pow(max(dot(-V, sunDir), 0.0), 3.0) * 0.48 * ao * (1.0 - uNightFactor * 0.85);
    vec3 direct = (albedo * celL * 0.40 + litLeaf * sss * 0.42) * uSunColor * cShad;
    vec3 ambient = mix(uAmbientGround, uAmbientSky, N.y * 0.5 + 0.5) * albedo * (0.72 + 0.38 * ao);
    col = direct + ambient;
  }

  float fogAmt = clamp(1.0 - exp(-pow(dist * 0.0024, 1.65)), 0.0, 0.54);
  col = mix(col, uFogColor, fogAmt);
  outColor = vec4(col, 1.0);
}
`;

/* ===================== 6. GPU-INSTANCED WIND-SWAYING GRASS & WILDFLOWERS ===================== */
export const GRASS_VERT = /* glsl */ `#version 300 es
precision highp float;

layout(location = 0) in vec3 aPosition;
layout(location = 1) in vec2 aUv;             // y = 0 root .. 1 tip
layout(location = 2) in vec2 aMeta;           // x = isFlower, y = bladePhase
layout(location = 3) in vec4 aInstPosScale;   // x, y, z, scale
layout(location = 4) in vec4 aInstGrassStyle; // yaw, biomeId, flowerType, seed

uniform mat4 uViewProj;
uniform vec3 uCameraPos;
uniform vec3 uPlayerPos;
uniform float uTime;
uniform float uFadeStart;
uniform float uFadeEnd;

out vec3 vWorldPos;
out vec2 vUv;
out vec4 vGrassInfo; // x=isFlower, y=biomeId, z=flowerType, w=fade

void main() {
  vec3 base = aInstPosScale.xyz;
  float dist = length(uCameraPos - base);
  float fade = 1.0 - smoothstep(uFadeStart, uFadeEnd, dist);

  // Early distance cull or collapse flower quad when tuft has no flower
  if (fade <= 0.01 || (aMeta.x > 0.5 && aInstGrassStyle.z < 0.5)) {
    gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
    vWorldPos = base;
    vUv = aUv;
    vGrassInfo = vec4(0.0);
    return;
  }

  float sc = aInstPosScale.w * (0.35 + 0.65 * fade);
  float yaw = aInstGrassStyle.x;
  float c = cos(yaw), s = sin(yaw);
  vec3 lp = aPosition * sc;
  vec3 rotP = vec3(lp.x * c - lp.z * s, lp.y, lp.x * s + lp.z * c);

  // Rolling Genshin wind waves sweeping across meadows
  float tip = aUv.y * aUv.y;
  float wave = sin(base.x * 0.14 + base.z * 0.10 - uTime * 2.35 + aMeta.y * 0.35)
             + 0.42 * sin(base.x * 0.38 - base.z * 0.24 - uTime * 3.8 + aInstGrassStyle.w * 6.28);
  rotP.x += wave * 0.16 * tip * sc;
  rotP.z += wave * 0.09 * tip * sc;

  // Player-proximity radial grass bending!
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
  vGrassInfo = vec4(aMeta.x, aInstGrassStyle.y, aInstGrassStyle.z, fade);
  gl_Position = uViewProj * vec4(wp, 1.0);
}
`;

export const GRASS_FRAG = /* glsl */ `#version 300 es
precision highp float;

in vec3 vWorldPos;
in vec2 vUv;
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

void main() {
  float isFlower = vGrassInfo.x;
  float biome = vGrassInfo.y;
  float flowerType = vGrassInfo.z;
  float dist = length(uCameraPos - vWorldPos);
  vec3 V = normalize(uCameraPos - vWorldPos);
  vec3 sunDir = normalize(uSunDir);

  vec3 rootCol = vec3(0.08, 0.25, 0.12);
  vec3 tipCol = vec3(0.38, 0.68, 0.16);
  if (abs(biome - 1.0) < 0.5) {
    rootCol = vec3(0.06, 0.20, 0.14);
    tipCol  = vec3(0.24, 0.52, 0.20);
  } else if (abs(biome - 3.0) < 0.5) {
    rootCol = vec3(0.26, 0.20, 0.08);
    tipCol  = vec3(0.70, 0.48, 0.14); // Golden autumn meadow blades
  } else if (abs(biome - 4.0) < 0.5) {
    rootCol = vec3(0.08, 0.24, 0.16);
    tipCol  = vec3(0.28, 0.58, 0.28);
  }

  vec3 baseCol = mix(rootCol, tipCol, smoothstep(0.05, 0.92, vUv.y));
  if (isFlower > 0.5) {
    if (flowerType < 1.5) baseCol = vec3(0.98, 0.97, 0.92);       // White Daisy
    else if (flowerType < 2.5) baseCol = vec3(1.00, 0.80, 0.22);  // Sweet Flower Gold
    else if (flowerType < 3.5) baseCol = vec3(0.45, 0.84, 1.00);  // Sky Mint Blossom
    else baseCol = vec3(1.00, 0.68, 0.80);                        // Sakura Pink
  }

  float cShad = mix(cloudShadowAt(vWorldPos.xz, uTime), 1.0, uNightFactor * 0.8);
  float backlit = pow(max(dot(-V, sunDir), 0.0), 3.0) * 0.36 * vUv.y * (1.0 - uNightFactor * 0.8);
  vec3 direct = baseCol * uSunColor * (0.28 + 0.16 * vUv.y + backlit) * cShad;
  vec3 ambient = mix(uAmbientGround, uAmbientSky, 0.35 + 0.65 * vUv.y) * baseCol * (0.65 + 0.35 * vUv.y);
  vec3 col = direct + ambient;

  float fogAmt = clamp(1.0 - exp(-pow(dist * 0.0024, 1.65)), 0.0, 0.54);
  col = mix(col, uFogColor, fogAmt);
  outColor = vec4(col, 1.0);
}
`;

/* ===================== 7. INSTANCED ARTICLE MONOLITHS & SKY-BEAMS ===================== */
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

  vec3 color;
  if (partId < 0.5) {
    vec3 base = vec3(0.60, 0.58, 0.54);
    vec3 lit = base * (uSunColor * NdotL * 0.36 + uAmbientSky * 0.75);
    vec3 rune = crystalCol * emMask * (1.25 + hl * 1.4) * pulse;
    color = lit + rune;
  } else if (partId < 1.5) {
    vec3 lit = crystalCol * (0.28 + NdotL * 0.55) + vec3(1.0) * pow(max(dot(reflect(-L, N), V), 0.0), 28.0) * 0.55;
    float boost = mix(1.05, 1.65, uNightFactor) + hl * 1.25;
    color = lit + crystalCol * (0.55 + fres * 1.45) * boost * pulse;
  } else {
    color = vec3(1.0, 0.84, 0.36) * (1.65 + hl * 0.9);
  }

  float fogAmt = clamp(1.0 - exp(-pow(dist * 0.0024, 1.65)), 0.0, 0.54);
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
  vIntensity = mix(0.45, 0.16, readState) + hl * 0.50;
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
  float nightBoost = mix(0.58, 1.15, uNightFactor);
  vec3 col = vColor * vFade * vIntensity * shimmer * nightBoost;
  outColor = vec4(col, vFade * vIntensity * nightBoost);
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
  float a = smoothstep(1.0, 0.08, d) * uShadowAlpha;
  outColor = vec4(0.04, 0.08, 0.10, a);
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
  gl_PointSize = mix(11.0, 2.0, clamp(aAge, 0.0, 1.0));
}
`;

export const TRAIL_FRAG = /* glsl */ `#version 300 es
precision highp float;
in float vAge;
out vec4 outColor;
void main() {
  float d = length(gl_PointCoord - 0.5);
  if (d > 0.5) discard;
  float alpha = pow(1.0 - d * 2.0, 1.8) * (1.0 - clamp(vAge, 0.0, 1.0)) * 0.72;
  vec3 col = mix(vec3(0.45, 0.94, 0.88), vec3(1.0, 0.84, 0.36), vAge);
  outColor = vec4(col * alpha, alpha);
}
`;

/* ===================== 8. NATURE PARTICLES (DANDELIONS, PETALS & ELEMENTAL WISPS) ===================== */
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
  float radius = aSeed.x;
  float baseAngle = aSeed.y;
  float baseY = aSeed.z;
  float kind = aSeed.w;

  float speed = mix(0.035, 0.014, clamp(radius / 95.0, 0.0, 1.0));
  float ang = baseAngle + uTime * speed + sin(uTime * 0.4 + kind * 12.0) * 0.08;
  float driftY = baseY + sin(uTime * 0.85 + baseAngle * 3.0) * 1.15;
  if (kind > 0.35 && kind < 0.72) {
    // Petals / leaves gently fluttering downward and looping
    driftY = mod(baseY - uTime * 0.55 + 20.0, 16.0) + 0.5;
  }

  vec3 pos = vec3(cos(ang) * radius, driftY, sin(ang) * radius);
  float dist = length(uCameraPos - pos);

  gl_Position = uViewProj * vec4(pos, 1.0);
  gl_PointSize = clamp((kind > 0.72 ? 30.0 : 24.0) / max(dist * 0.14, 1.0), 1.8, 12.0);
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

  if (vKind < 0.35) {
    // Sunlit Dandelion Seeds (soft glowing puff)
    float d = length(p);
    if (d > 0.5) discard;
    float soft = pow(1.0 - d * 2.0, 1.9);
    vec3 col = mix(vec3(1.0, 0.99, 0.90), vec3(0.72, 0.92, 1.0), uNightFactor);
    outColor = vec4(col * soft * vAlpha * 0.9, soft * vAlpha);
  } else if (vKind < 0.72) {
    // Sakura Pink & Autumn Maple Petals (rotated elliptical petal silhouette)
    float d = length(vec2(rp.x * 1.85, rp.y * 1.1));
    if (d > 0.5) discard;
    float mask = smoothstep(0.5, 0.22, d);
    vec3 col = vKind < 0.54 ? vec3(1.0, 0.72, 0.82) : vec3(0.98, 0.44, 0.18);
    col *= mix(1.0, 0.48, uNightFactor);
    outColor = vec4(col * mask * vAlpha * 0.85, mask * vAlpha * 0.85);
  } else {
    // Luminous Elemental Wisps / Fireflies
    float d = length(p);
    if (d > 0.5) discard;
    float soft = pow(1.0 - d * 2.0, 2.2);
    vec3 col = vKind > 0.86 ? vec3(1.0, 0.82, 0.30) : vec3(0.32, 0.92, 1.0);
    float boost = mix(0.85, 1.85, uNightFactor);
    outColor = vec4(col * soft * vAlpha * boost, soft * vAlpha);
  }
}
`;

/* ===================== 9. DAYLIGHT-CALIBRATED HDR BLOOM & ACES COMPOSITE ===================== */
export const BRIGHTPASS_FRAG = /* glsl */ `#version 300 es
precision highp float;
in vec2 vUv;
out vec4 outColor;
uniform sampler2D uScene;
uniform float uThreshold;
void main() {
  vec3 c = texture(uScene, vUv).rgb;
  float lum = dot(c, vec3(0.2126, 0.7152, 0.0722));
  float knee = 0.38;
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
  vec2 ca = cUv * (0.0012 * r2);

  vec3 col;
  col.r = texture(uScene, vUv + ca).r;
  col.g = texture(uScene, vUv).g;
  col.b = texture(uScene, vUv - ca).b;

  vec3 bloom = texture(uBloom, vUv).rgb;
  vec3 streak = (texture(uBloom, vUv + vec2(0.014, 0.0)).rgb + texture(uBloom, vUv - vec2(0.014, 0.0)).rgb) * 0.24;
  float bloomWeight = mix(0.32, 0.72, uNightFactor) * uBloomIntensity;
  col += (bloom + streak) * bloomWeight;

  // ACES Filmic Tonemapping with vibrant Genshin saturation lift
  col = acesFilm(col * uExposure);
  float luma = dot(col, vec3(0.2126, 0.7152, 0.0722));
  col = mix(vec3(luma), col, mix(1.22, 1.08, uNightFactor));

  // Gentle Cinema Vignette (lighter during sunlit daylight)
  col *= clamp(1.0 - r2 * mix(0.34, 0.68, uNightFactor), 0.52, 1.0);
  col *= mix(1.0, 0.32, uReaderDim);

  col = pow(max(col, vec3(0.0)), vec3(1.0 / 2.2));
  outColor = vec4(col, 1.0);
}
`;
