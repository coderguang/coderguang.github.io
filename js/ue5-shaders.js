/**
 * Custom GLSL ES 3.00 Shaders — Pure Full-Lit (LIT · LUMEN PBR) UE5 WebGL2 Pipeline
 * Debug view modes stripped for maximum visual fidelity & GPU efficiency.
 * Includes:
 *  - Volumetric Atmospheric Sky, Lumen Sun & God Rays
 *  - Cook-Torrance GGX PBR + Specular Occlusion + Dual-Octave Obsidian Mirror Pool + GPU Character Cape
 *  - GPU-Instanced Article Monoliths (6-Zone HDR Palette, Proximity Resonance, Golden Read Halo)
 *  - GPU-Instanced Additive Sky-Beams + Character Contact Shadow + Sprint Energy Trail
 *  - Niagara GPU Particles + Separable HDR Bloom + Anamorphic Flare + ACES Filmic Composite
 */

export const FULLSCREEN_VERT = `#version 300 es
precision highp float;
const vec2 POS[3] = vec2[3](vec2(-1.0, -1.0), vec2(3.0, -1.0), vec2(-1.0, 3.0));
out vec2 vUv;
void main() {
  vec2 p = POS[gl_VertexID];
  vUv = p * 0.5 + 0.5;
  gl_Position = vec4(p, 0.9999, 1.0);
}
`;

export const SKY_FRAG = `#version 300 es
precision highp float;
in vec2 vUv;
out vec4 fragColor;

uniform mat4 uInvViewProj;
uniform vec3 uCameraPos;
uniform vec3 uSunDir;
uniform vec3 uCorePos;
uniform float uTime;

float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }

float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x),
    mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x),
    u.y
  );
}

float fbm(vec2 p) {
  float v = 0.0, a = 0.5;
  mat2 rot = mat2(0.8, 0.6, -0.6, 0.8);
  for (int i = 0; i < 4; i++) {
    v += a * noise(p);
    p = rot * p * 2.05;
    a *= 0.5;
  }
  return v;
}

void main() {
  vec4 ndc = vec4(vUv * 2.0 - 1.0, 1.0, 1.0);
  vec4 worldH = uInvViewProj * ndc;
  vec3 rd = normalize(worldH.xyz / worldH.w - uCameraPos);

  float elev = clamp(rd.y, -0.25, 1.0);
  vec3 sunDir = normalize(uSunDir);

  vec3 zenith = vec3(0.011, 0.021, 0.048);
  vec3 midSky = vec3(0.036, 0.074, 0.138);
  vec3 horizon = vec3(0.17, 0.125, 0.145);
  vec3 sky = mix(horizon, midSky, smoothstep(-0.04, 0.22, elev));
  sky = mix(sky, zenith, smoothstep(0.18, 0.78, elev));

  float sunDot = max(dot(rd, sunDir), 0.0);
  sky += vec3(1.0, 0.62, 0.28) * pow(sunDot, 10.0) * 0.44;
  sky += vec3(1.35, 0.92, 0.56) * pow(sunDot, 128.0) * 1.45;
  sky += vec3(2.9, 2.25, 1.55) * smoothstep(0.9992, 0.99985, sunDot);

  if (rd.y > -0.02) {
    vec2 cloudUv = rd.xz / (max(rd.y, 0.06) + 0.16) * 0.75 + vec2(uTime * 0.012, -uTime * 0.008);
    float clouds = smoothstep(0.38, 0.85, fbm(cloudUv * 1.4) * 0.7 + fbm(cloudUv * 2.9 - vec2(uTime * 0.02, 0.0)) * 0.35)
                   * smoothstep(-0.01, 0.22, rd.y) * smoothstep(0.85, 0.2, rd.y);
    vec3 cloudLit = mix(vec3(0.07, 0.13, 0.22), vec3(0.95, 0.58, 0.30), pow(sunDot, 3.0) * 0.75 + 0.1);
    sky = mix(sky, cloudLit, clouds * 0.52);

    vec2 sunDelta = vec2(dot(rd.xz, vec2(-sunDir.z, sunDir.x)), rd.y - sunDir.y);
    float rayAngle = dot(sunDelta, sunDelta) > 1e-8 ? atan(sunDelta.y, sunDelta.x) : 0.0;
    float shafts = pow(0.5 + 0.5 * sin(rayAngle * 14.0 + fbm(vec2(rayAngle * 3.0, uTime * 0.08)) * 4.0), 3.0);
    sky += vec3(0.95, 0.60, 0.30) * shafts * pow(sunDot, 4.0) * 0.22;
  }

  if (rd.y > 0.12) {
    vec2 starUv = floor(rd.xz / (rd.y + 0.25) * 190.0);
    float st = hash(starUv);
    float starMask = smoothstep(0.9965, 0.9998, st) * smoothstep(0.12, 0.45, rd.y);
    sky += vec3(0.75, 0.88, 1.0) * starMask * (0.6 + 0.4 * sin(uTime * 2.2 + st * 40.0)) * 0.95;
  }

  vec3 toCore = normalize(uCorePos - uCameraPos);
  float coreGlow = pow(max(dot(rd, toCore), 0.0), 8.0);
  sky += vec3(0.06, 0.38, 0.62) * coreGlow * 0.36;

  fragColor = vec4(sky, 1.0);
}
`;

export const SCENE_VERT = `#version 300 es
precision highp float;

layout(location = 0) in vec3 aPosition;
layout(location = 1) in vec3 aNormal;
layout(location = 2) in vec2 aUv;
layout(location = 3) in vec4 aMeta; // x=seed, y=materialId, z=emissiveMask/t, w=cavityAO

uniform mat4 uModel;
uniform mat4 uViewProj;
uniform float uTime;
uniform vec3 uActorLocalVel;
uniform float uSprint;

out vec3 vWorldPos;
out vec3 vNormal;
out vec2 vUv;
out vec4 vMeta;

void main() {
  vec3 localPos = aPosition;
  vec3 localNorm = aNormal;

  // Living plasma pulse on Central Server Core (matId == 3)
  if (aMeta.y > 2.5 && aMeta.y < 3.5) {
    float wave = sin(localPos.x * 3.1 + uTime * 2.1) * cos(localPos.y * 3.3 - uTime * 1.7) * sin(localPos.z * 2.9 + uTime * 1.4);
    localPos *= 1.0 + wave * 0.075 + sin(uTime * 2.6) * 0.025;
    localNorm = normalize(localNorm + vec3(wave * 0.25));
  }

  // GPU-driven Flowing Energy Cape on Third-Person Player Character (matId == 8)
  if (aMeta.y > 7.5 && aMeta.y < 8.5) {
    float v = aUv.y;
    float v2 = v * v;
    localPos.z -= v2 * (0.24 + clamp(uActorLocalVel.z, 0.0, 14.0) * 0.055);
    localPos.x -= v2 * clamp(uActorLocalVel.x * 0.05, -0.40, 0.40);
    localPos.z += sin(v * 7.5 - uTime * (4.5 + uSprint * 7.5) + localPos.x * 4.2) * (0.045 + uSprint * 0.07) * v;
    localPos.y += v2 * clamp(uActorLocalVel.z * 0.018, 0.0, 0.22);
  }

  vec4 worldPos = uModel * vec4(localPos, 1.0);
  vWorldPos = worldPos.xyz;
  vNormal = normalize(mat3(uModel) * localNorm);
  vUv = aUv;
  vMeta = aMeta;

  gl_Position = uViewProj * worldPos;
}
`;

export const SCENE_FRAG = `#version 300 es
precision highp float;

in vec3 vWorldPos;
in vec3 vNormal;
in vec2 vUv;
in vec4 vMeta;

out vec4 fragColor;

uniform vec3 uCameraPos;
uniform vec3 uSunDir;
uniform vec3 uCorePos;
uniform float uTime;
uniform float uSprint;

const float PI = 3.14159265359;

float distributionGGX(vec3 N, vec3 H, float roughness) {
  float a = roughness * roughness;
  float a2 = a * a;
  float NdotH = max(dot(N, H), 0.0);
  float denom = (NdotH * NdotH * (a2 - 1.0) + 1.0);
  return a2 / max(PI * denom * denom, 0.0001);
}

float geometrySchlickGGX(float NdotV, float roughness) {
  float r = roughness + 1.0;
  float k = (r * r) / 8.0;
  return NdotV / (NdotV * (1.0 - k) + k);
}

float geometrySmith(vec3 N, vec3 V, vec3 L, float roughness) {
  return geometrySchlickGGX(max(dot(N, V), 0.0), roughness) *
         geometrySchlickGGX(max(dot(N, L), 0.0), roughness);
}

vec3 fresnelSchlick(float cosTheta, vec3 F0) {
  return F0 + (1.0 - F0) * pow(clamp(1.0 - cosTheta, 0.0, 1.0), 5.0);
}

vec3 evalPBR(vec3 N, vec3 V, vec3 L, vec3 radiance, vec3 albedo, float metallic, float roughness, float specAO) {
  vec3 Hraw = V + L;
  float Hlen = length(Hraw);
  vec3 H = Hlen > 0.0001 ? Hraw / Hlen : N;
  vec3 F0 = mix(vec3(0.04), albedo, metallic);
  float NDF = distributionGGX(N, H, roughness);
  float G = geometrySmith(N, V, L, roughness);
  vec3 F = fresnelSchlick(max(dot(H, V), 0.0), F0);
  vec3 spec = (NDF * G * F) / max(4.0 * max(dot(N, V), 0.0) * max(dot(N, L), 0.0), 0.001) * specAO;
  vec3 kD = (vec3(1.0) - F) * (1.0 - metallic);
  return (kD * albedo / PI + spec) * radiance * max(dot(N, L), 0.0);
}

void main() {
  vec3 N = normalize(vNormal);
  vec3 V = normalize(uCameraPos - vWorldPos);
  vec3 sunDir = normalize(uSunDir);
  float dist = length(uCameraPos - vWorldPos);

  float seed = vMeta.x;
  int matId = int(vMeta.y + 0.5);
  float emMask = vMeta.z;
  float ao = vMeta.w;

  // Material 6: Live 3D RPC Energy Conduits
  if (matId == 6) {
    float t = emMask;
    float pulseOut = exp(-pow(fract(t - uTime * 0.75 + seed * 0.13) * 5.0 - 0.5, 2.0));
    float pulseIn  = exp(-pow(fract(t + uTime * 0.55 + seed * 0.21) * 5.5 - 0.5, 2.0));
    vec3 col = vec3(0.08, 0.48, 0.78) * 0.55
             + vec3(0.28, 1.75, 2.65) * pulseOut * 1.4
             + vec3(2.35, 1.22, 0.32) * pulseIn * 1.15;
    fragColor = vec4(col, 1.0);
    return;
  }

  float radialDist = length(vWorldPos.xz);
  float shockR = mod(uTime * 11.5, 76.0);
  float shockRing = exp(-pow((radialDist - shockR) * 0.65, 2.0)) * smoothstep(76.0, 6.0, shockR);

  // Material 5: Dual-Octave Lumen Reflective Obsidian Mirror Pool
  if (matId == 5) {
    float r1 = sin(radialDist * 3.8 - uTime * 3.2) * 0.018 + cos(vWorldPos.x * 2.4 + uTime * 1.6) * sin(vWorldPos.z * 2.4 - uTime * 1.3) * 0.013;
    float r2 = sin(vWorldPos.x * 5.3 - vWorldPos.z * 4.7 + uTime * 2.4) * 0.008;
    vec3 waterN = normalize(vec3(r1 + r2, 1.0, -r1 + r2));
    vec3 R = reflect(-V, waterN);

    vec3 toCoreRefl = normalize(uCorePos - vWorldPos);
    float coreSpec = pow(max(dot(R, toCoreRefl), 0.0), 18.0);
    float coreTight = pow(max(dot(R, toCoreRefl), 0.0), 110.0);
    float sunSpec = pow(max(dot(R, sunDir), 0.0), 96.0);
    float fres = 0.08 + 0.92 * pow(1.0 - max(dot(waterN, V), 0.0), 4.0);
    float shoreTint = smoothstep(6.5, 10.6, radialDist);

    vec3 skyRefl = mix(vec3(0.03, 0.06, 0.11), vec3(0.15, 0.125, 0.15), smoothstep(0.4, 0.0, max(R.y, 0.0)));
    vec3 deepCol = mix(vec3(0.009, 0.018, 0.032), vec3(0.025, 0.045, 0.065), shoreTint);
    vec3 col = mix(deepCol, skyRefl, fres);
    col += vec3(0.18, 1.15, 1.75) * coreSpec * 0.88;
    col += vec3(1.65, 1.15, 0.55) * coreTight * 1.6;
    col += vec3(2.4, 1.5, 0.75) * sunSpec * 1.4;
    col += vec3(0.14, 0.92, 1.45) * shockRing * 0.95;
    col += vec3(0.15, 0.95, 1.45) * exp(-pow((radialDist - 9.8) * 2.2, 2.0)) * 0.82;

    float distFog = 1.0 - exp(-dist * dist * 0.00008);
    col = mix(col, vec3(0.028, 0.052, 0.092), clamp(distFog * 0.65, 0.0, 0.9));
    fragColor = vec4(col, 1.0);
    return;
  }

  float rockMicro = sin(vWorldPos.x * 2.9 + vWorldPos.z * 2.3) * cos(vWorldPos.z * 3.1 - vWorldPos.y * 2.7);
  if (matId == 0) {
    N = normalize(N + vec3(rockMicro * 0.055, 0.0, -rockMicro * 0.055));
  }

  vec3 albedo = vec3(0.08, 0.095, 0.12);
  float metallic = 0.12;
  float roughness = 0.62;
  vec3 emissive = vec3(0.0);

  if (matId == 0) {
    float slope = 1.0 - clamp(N.y, 0.0, 1.0);
    albedo = mix(vec3(0.048, 0.058, 0.078), vec3(0.11, 0.118, 0.14), smoothstep(-2.0, 6.0, vWorldPos.y));
    albedo = mix(albedo, vec3(0.032, 0.038, 0.052), smoothstep(0.22, 0.68, slope));
    roughness = mix(0.36, 0.78, smoothstep(0.1, 0.65, slope) * 0.6 + 0.35 * (0.5 + 0.5 * rockMicro));
    metallic = 0.18;
    float pulseWave = 0.55 + 0.45 * sin(radialDist * 0.55 - uTime * 2.4);
    emissive = vec3(0.08, 0.85, 1.38) * emMask * (0.52 + 0.88 * pulseWave) + vec3(0.10, 0.72, 1.15) * shockRing * 0.34;
  } else if (matId == 1) {
    albedo = vec3(0.06, 0.075, 0.105);
    metallic = 0.86;
    roughness = 0.19;
    emissive = vec3(0.12, 0.85, 1.45) * emMask * (0.7 + 0.3 * sin(uTime * 2.4 + seed));
  } else if (matId == 2) {
    albedo = vec3(0.48, 0.54, 0.62);
    metallic = 0.92;
    roughness = 0.22;
    emissive = vec3(1.55, 0.84, 0.25) * emMask * 1.45;
  } else if (matId == 3) {
    float fres = pow(1.0 - clamp(dot(N, V), 0.0, 1.0), 2.4);
    float plasma = 0.5 + 0.5 * sin(vWorldPos.y * 2.4 + uTime * 2.8 + sin(vWorldPos.x * 2.1 - uTime * 1.9));
    albedo = vec3(0.12, 0.18, 0.26);
    metallic = 0.5;
    roughness = 0.18;
    emissive = mix(vec3(0.22, 1.48, 2.3), vec3(2.4, 1.18, 0.32), fres * 0.72 + plasma * 0.28) * (1.28 + 0.45 * fres);
  } else if (matId == 4) {
    albedo = vec3(0.075, 0.085, 0.11);
    metallic = 0.46;
    roughness = 0.36;
    vec3 beaconCol = fract(seed * 0.17) > 0.45 ? vec3(0.18, 1.25, 1.95) : vec3(1.95, 0.95, 0.28);
    emissive = beaconCol * emMask * (0.72 + 0.28 * sin(uTime * 1.6 + vWorldPos.x * 0.3)) * 1.35;
  } else if (matId == 7) {
    // Playable RPG Character Obsidian-Titanium Armor + Cyan Reactor/Visor
    albedo = vec3(0.14, 0.17, 0.23);
    metallic = 0.78;
    roughness = 0.25;
    vec3 accent = mix(vec3(0.25, 1.65, 2.45), vec3(2.35, 1.25, 0.35), uSprint * 0.45);
    emissive = accent * emMask * (1.15 + uSprint * 0.55);
  } else if (matId == 8) {
    // Playable Character Energy Cape
    albedo = vec3(0.035, 0.055, 0.10);
    metallic = 0.25;
    roughness = 0.55;
    float hem = smoothstep(0.62, 1.0, vUv.y);
    float seam = exp(-pow(abs(vUv.x - 0.5) * 14.0, 2.0)) * 0.55;
    vec3 capeCol = mix(vec3(0.16, 1.28, 2.15), vec3(2.25, 1.12, 0.32), uSprint * 0.55);
    emissive = capeCol * (hem * 0.95 + seam) * (0.85 + uSprint * 0.65);
  }

  float specAO = clamp(pow(max(dot(N, V), 0.0) + ao, 2.0) - 1.0 + ao, 0.0, 1.0);
  vec3 Lo = evalPBR(N, V, sunDir, vec3(2.65, 1.65, 0.92), albedo, metallic, roughness, specAO);

  vec3 toCore = uCorePos - vWorldPos;
  float coreDist = length(toCore);
  vec3 Lcore = toCore / max(coreDist, 0.001);
  float coreAtten = 1.0 / (1.0 + 0.015 * coreDist + 0.0028 * coreDist * coreDist);
  if (matId != 3) {
    Lo += evalPBR(N, V, Lcore, vec3(0.45, 2.35, 3.35) * coreAtten * 7.2 * (0.9 + 0.12 * sin(uTime * 2.5)), albedo, metallic, roughness, specAO);
  }

  vec3 skyAmb = mix(vec3(0.06, 0.07, 0.10), vec3(0.11, 0.20, 0.34), N.y * 0.5 + 0.5);
  vec3 warmBounce = vec3(0.14, 0.08, 0.04) * max(dot(N, normalize(vec3(-sunDir.x, 0.25, -sunDir.z))), 0.0);
  vec3 coreIndirectGI = vec3(0.04, 0.28, 0.45) * exp(-coreDist * 0.038) * (0.45 + 0.55 * max(dot(N, Lcore), 0.0));
  vec3 ambient = (skyAmb + warmBounce + coreIndirectGI) * albedo * ao;

  float rim = pow(1.0 - max(dot(N, V), 0.0), 4.0) * specAO;
  vec3 rimLight = mix(vec3(0.15, 0.65, 1.1), vec3(1.1, 0.62, 0.25), max(dot(V, -sunDir), 0.0)) * rim * 0.24 * (1.0 - roughness * 0.5);

  vec3 color = ambient + Lo + emissive + rimLight;

  // Height + Mie Scattering Fog tuned for 240m open world
  float heightFog = exp(-max(vWorldPos.y + 4.5, 0.0) * 0.12);
  float distFog = 1.0 - exp(-dist * dist * 0.000072);
  float fogAmt = clamp(distFog * (0.62 + 0.45 * heightFog), 0.0, 0.92);
  vec3 fogColor = mix(vec3(0.030, 0.056, 0.098), vec3(0.24, 0.16, 0.145), pow(max(dot(-V, sunDir), 0.0), 4.0) * 0.65)
                + vec3(0.03, 0.18, 0.30) * exp(-coreDist * 0.045);

  fragColor = vec4(mix(color, fogColor, fogAmt), 1.0);
}
`;

/**
 * GPU-Instanced Article Monoliths (72 instances in 1 draw call)
 */
export const MONOLITH_VERT = `#version 300 es
precision highp float;

layout(location = 0) in vec3 aPosition;
layout(location = 1) in vec3 aNormal;
layout(location = 2) in vec2 aUv;
layout(location = 3) in vec4 aMeta; // x=partId (0=pedestal,1=crystal,2=halo), z=emissiveMask, w=ao

layout(location = 4) in vec4 aInstPosScale; // xyz=worldPos, w=scale
layout(location = 5) in vec4 aInstStyle;    // x=zoneId (0..5), y=seed, z=beamHeight, w=yaw
layout(location = 6) in vec4 aInstState;    // x=proximity, y=readState, z=focused, w=pulseTime

uniform mat4 uViewProj;
uniform float uTime;

out vec3 vWorldPos;
out vec3 vNormal;
out vec4 vMeta;
out vec4 vStyle;
out vec4 vState;

mat3 rotY(float a) {
  float c = cos(a), s = sin(a);
  return mat3(c, 0.0, -s, 0.0, 1.0, 0.0, s, 0.0, c);
}

void main() {
  int partId = int(aMeta.x + 0.5);
  float seed = aInstStyle.y;
  float prox = aInstState.x;
  float readSt = aInstState.y;
  float focused = aInstState.z;

  vec3 pos = aPosition;
  vec3 norm = aNormal;

  if (partId == 1) {
    float spin = uTime * (0.65 + prox * 1.5 + focused * 1.1) + seed * 6.2831;
    float bob = sin(uTime * 1.9 + seed * 6.2831) * (0.18 + prox * 0.14);
    float sc = 1.0 + prox * 0.14 + focused * 0.10;
    mat3 R = rotY(spin);
    pos = R * (pos * sc) + vec3(0.0, 2.25 + bob, 0.0);
    norm = R * norm;
  } else if (partId == 2) {
    if (readSt < 0.5) {
      gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
      vWorldPos = vec3(0.0); vNormal = vec3(0.0, 1.0, 0.0); vMeta = aMeta; vStyle = aInstStyle; vState = aInstState;
      return;
    }
    float bob = sin(uTime * 1.9 + seed * 6.2831) * 0.10;
    mat3 R = rotY(-uTime * 0.9 + seed * 6.2831);
    // Subtle 12-deg tilt
    float ct = 0.978, st = 0.208;
    vec3 tilted = vec3(pos.x, pos.y * ct - pos.z * st, pos.y * st + pos.z * ct);
    vec3 tiltedN = vec3(norm.x, norm.y * ct - norm.z * st, norm.y * st + norm.z * ct);
    pos = R * tilted + vec3(0.0, 3.65 + bob, 0.0);
    norm = R * tiltedN;
  } else {
    mat3 R = rotY(aInstStyle.w);
    pos = R * pos;
    norm = R * norm;
  }

  vec3 worldPos = aInstPosScale.xyz + pos * aInstPosScale.w;
  vWorldPos = worldPos;
  vNormal = normalize(norm);
  vMeta = aMeta;
  vStyle = aInstStyle;
  vState = aInstState;

  gl_Position = uViewProj * vec4(worldPos, 1.0);
}
`;

export const MONOLITH_FRAG = `#version 300 es
precision highp float;

in vec3 vWorldPos;
in vec3 vNormal;
in vec4 vMeta;
in vec4 vStyle;
in vec4 vState;

out vec4 fragColor;

uniform vec3 uCameraPos;
uniform vec3 uSunDir;
uniform float uTime;

const vec3 ZONE_COLORS[6] = vec3[6](
  vec3(2.25, 1.35, 0.22), // 0: Center Sanctuary Gold
  vec3(2.25, 0.55, 0.72), // 1: C++ Fortress Molten Rose-Amber
  vec3(0.22, 1.50, 2.35), // 2: STL Corridor Titanium Cyan
  vec3(0.22, 1.95, 0.98), // 3: ACM/Algo Emerald Matrix
  vec3(1.55, 0.62, 2.35), // 4: Essays Nebula Violet
  vec3(0.42, 1.05, 2.35)  // 5: Systems/Go Cobalt Indigo
);

void main() {
  int partId = int(vMeta.x + 0.5);
  int zoneId = clamp(int(vStyle.x + 0.5), 0, 5);
  float emMask = vMeta.z;
  float ao = vMeta.w;
  float prox = vState.x;
  float readSt = vState.y;
  float focused = vState.z;

  vec3 N = normalize(vNormal);
  vec3 V = normalize(uCameraPos - vWorldPos);
  vec3 L = normalize(uSunDir);
  float dist = length(uCameraPos - vWorldPos);

  vec3 zCol = ZONE_COLORS[zoneId];
  float fres = pow(1.0 - clamp(dot(N, V), 0.0, 1.0), 2.5);
  float diff = 0.25 + 0.75 * max(dot(N, L), 0.0);

  vec3 col = vec3(0.0);
  if (partId == 2) {
    // Already-read golden halo
    col = vec3(2.35, 1.72, 0.42) * (0.85 + 0.45 * fres);
  } else if (partId == 1) {
    // Floating Article Crystal
    float resWave = 0.5 + 0.5 * sin(vWorldPos.y * 4.5 - uTime * 6.5);
    float readAtten = mix(1.0, 0.55, readSt);
    float boost = (0.75 + prox * (0.85 + 0.75 * resWave) + focused * 0.85) * readAtten;
    vec3 baseRock = vec3(0.05, 0.07, 0.11) * diff;
    col = baseRock + zCol * (0.45 + 0.85 * fres) * boost * emMask;
  } else {
    // Pedestal
    vec3 base = vec3(0.06, 0.075, 0.10) * diff * ao;
    col = base + zCol * emMask * (0.55 + prox * 1.1 + focused * 0.6);
  }

  float distFog = 1.0 - exp(-dist * dist * 0.000072);
  col = mix(col, vec3(0.032, 0.058, 0.10), clamp(distFog * 0.85, 0.0, 0.92));
  fragColor = vec4(col, 1.0);
}
`;

/**
 * GPU-Instanced Additive Sky-Beams (72 beams in 1 draw call)
 */
export const BEAM_VERT = `#version 300 es
precision highp float;

layout(location = 0) in vec3 aPosition;
layout(location = 2) in vec2 aUv;
layout(location = 4) in vec4 aInstPosScale;
layout(location = 5) in vec4 aInstStyle; // x=zoneId, y=seed, z=beamHeight
layout(location = 6) in vec4 aInstState; // x=prox, y=readSt, z=focused

uniform mat4 uViewProj;

out vec2 vUv;
out vec4 vStyle;
out vec4 vState;
out float vDist;

void main() {
  float prox = aInstState.x;
  float focused = aInstState.z;
  float radiusScale = 1.0 + prox * 0.45 + focused * 0.35;
  float h = aInstStyle.z * (1.0 + focused * 0.25);

  vec3 pos = vec3(aPosition.x * radiusScale, aPosition.y * h + 0.5, aPosition.z * radiusScale);
  vec3 worldPos = aInstPosScale.xyz + pos;
  vec4 clip = uViewProj * vec4(worldPos, 1.0);
  gl_Position = clip;
  vUv = aUv;
  vStyle = aInstStyle;
  vState = aInstState;
  vDist = clip.w;
}
`;

export const BEAM_FRAG = `#version 300 es
precision highp float;

in vec2 vUv;
in vec4 vStyle;
in vec4 vState;
in float vDist;
out vec4 fragColor;

uniform float uTime;

const vec3 ZONE_COLORS[6] = vec3[6](
  vec3(1.65, 1.05, 0.20),
  vec3(1.75, 0.45, 0.62),
  vec3(0.20, 1.25, 1.95),
  vec3(0.20, 1.55, 0.82),
  vec3(1.25, 0.52, 1.95),
  vec3(0.36, 0.88, 1.95)
);

void main() {
  int zoneId = clamp(int(vStyle.x + 0.5), 0, 5);
  float seed = vStyle.y;
  float prox = vState.x;
  float readSt = vState.y;
  float focused = vState.z;

  float vFade = pow(max(1.0 - vUv.y, 0.0), 1.85) * smoothstep(0.0, 0.08, vUv.y);
  float pulse = 0.72 + 0.28 * sin(vUv.y * 14.0 - uTime * (2.6 + prox * 3.5) + seed * 6.28);
  float distAtten = smoothstep(230.0, 28.0, vDist) * smoothstep(1.2, 5.5, vDist);
  float intensity = mix(0.24, 0.09, readSt) + prox * 0.24 + focused * 0.28;

  vec3 col = ZONE_COLORS[zoneId] * vFade * pulse * intensity * distAtten;
  fragColor = vec4(col, 1.0);
}
`;

export const SHADOW_VERT = `#version 300 es
precision highp float;
layout(location = 0) in vec3 aPosition;
layout(location = 1) in vec2 aUv;
uniform mat4 uModel;
uniform mat4 uViewProj;
out vec2 vUv;
void main() {
  vUv = aUv;
  gl_Position = uViewProj * uModel * vec4(aPosition, 1.0);
}
`;

export const SHADOW_FRAG = `#version 300 es
precision highp float;
in vec2 vUv;
out vec4 fragColor;
uniform float uShadowStrength;
void main() {
  vec2 p = vUv * 2.0 - 1.0;
  float r2 = dot(p, p);
  if (r2 > 1.0) discard;
  float a = exp(-r2 * 4.2) * uShadowStrength;
  fragColor = vec4(0.004, 0.008, 0.016, a);
}
`;

export const TRAIL_VERT = `#version 300 es
precision highp float;
layout(location = 0) in vec3 aPosition;
layout(location = 1) in vec2 aUv; // x=side (0..1), y=age (0..1)
uniform mat4 uViewProj;
out vec2 vUv;
void main() {
  vUv = aUv;
  gl_Position = uViewProj * vec4(aPosition, 1.0);
}
`;

export const TRAIL_FRAG = `#version 300 es
precision highp float;
in vec2 vUv;
out vec4 fragColor;
uniform float uSprint;
void main() {
  float edge = sin(vUv.x * 3.14159265);
  float fade = pow(max(1.0 - vUv.y, 0.0), 1.9) * edge;
  vec3 col = mix(vec3(0.18, 1.15, 1.95), vec3(2.25, 1.15, 0.30), uSprint);
  fragColor = vec4(col * fade * (0.28 + 0.72 * uSprint), 1.0);
}
`;

export const NIAGARA_VERT = `#version 300 es
precision highp float;

layout(location = 0) in vec4 aSeed;

uniform mat4 uViewProj;
uniform vec3 uCorePos;
uniform vec2 uPointer;
uniform float uTime;
uniform float uPixelRatio;
uniform float uDensityScale;

out float vKind;
out float vAlpha;

void main() {
  if (float(gl_VertexID) / 3600.0 > uDensityScale) {
    gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
    gl_PointSize = 0.0;
    vAlpha = 0.0;
    vKind = 0.0;
    return;
  }

  float r = aSeed.x;
  float ang = aSeed.y + uTime * (0.04 + 0.45 / (r + 2.0)) * (aSeed.w > 0.5 ? 1.0 : -0.7);
  float y = mod(aSeed.z + uTime * (0.35 + aSeed.w * 0.95) + 4.0, 24.0) - 3.0;

  float swirlX = sin(uTime * 0.7 + aSeed.y * 3.0 + y * 0.35) * 0.95 + uPointer.x * 1.1;
  float swirlZ = cos(uTime * 0.6 + aSeed.x * 0.5 + y * 0.25) * 0.95 + uPointer.y * 1.1;
  vec3 pos = vec3(cos(ang) * r + swirlX, y, sin(ang) * r + swirlZ);

  if (r < 11.0) {
    pos.y = uCorePos.y + sin(uTime * 0.9 + aSeed.y * 4.0) * 3.8 + (aSeed.z - 6.5) * 0.55;
  }

  vec4 clip = uViewProj * vec4(pos, 1.0);
  gl_Position = clip;
  float depth = max(clip.w, 1.0);
  gl_PointSize = clamp((mix(14.0, 34.0, fract(aSeed.w * 13.7)) * uPixelRatio) / depth, 1.5, 16.0);

  vAlpha = smoothstep(-3.0, 0.4, pos.y) * smoothstep(20.5, 13.0, pos.y) * smoothstep(130.0, 16.0, depth)
         * (0.45 + 0.55 * sin(uTime * 2.5 + aSeed.w * 31.4));
  vKind = aSeed.w;
}
`;

export const NIAGARA_FRAG = `#version 300 es
precision highp float;
in float vKind;
in float vAlpha;
out vec4 fragColor;

void main() {
  vec2 p = gl_PointCoord * 2.0 - 1.0;
  float d2 = dot(p, p);
  if (d2 > 1.0) discard;
  float core = exp(-d2 * 5.2);
  float halo = pow(1.0 - d2, 2.2) * 0.55;
  vec3 col = mix(vec3(0.28, 1.15, 1.85), vec3(1.95, 1.05, 0.34), smoothstep(0.55, 0.85, vKind)) + vec3(0.65) * core;
  float a = (core + halo) * vAlpha * 0.72;
  fragColor = vec4(col * a, a);
}
`;

export const BRIGHTPASS_FRAG = `#version 300 es
precision highp float;
in vec2 vUv;
out vec4 fragColor;
uniform sampler2D uScene;
uniform float uThreshold;

void main() {
  vec3 c = texture(uScene, vUv).rgb;
  float luma = dot(c, vec3(0.2126, 0.7152, 0.0722));
  float knee = 0.35;
  float soft = clamp((luma - uThreshold + knee) / (2.0 * knee), 0.0, 1.0);
  soft = soft * soft * knee;
  float contrib = max(luma - uThreshold, soft) / max(luma, 0.0001);
  fragColor = vec4(c * contrib, 1.0);
}
`;

export const BLUR_FRAG = `#version 300 es
precision highp float;
in vec2 vUv;
out vec4 fragColor;
uniform sampler2D uTex;
uniform vec2 uDirection;
uniform vec2 uTexelSize;

void main() {
  const float W[5] = float[5](0.227027, 0.1945946, 0.1216216, 0.054054, 0.016216);
  vec3 res = texture(uTex, vUv).rgb * W[0];
  vec2 stepUv = uDirection * uTexelSize * 1.65;
  for (int i = 1; i < 5; i++) {
    vec2 off = stepUv * float(i);
    res += texture(uTex, vUv + off).rgb * W[i];
    res += texture(uTex, vUv - off).rgb * W[i];
  }
  fragColor = vec4(res, 1.0);
}
`;

export const COMPOSITE_FRAG = `#version 300 es
precision highp float;
in vec2 vUv;
out vec4 fragColor;

uniform sampler2D uScene;
uniform sampler2D uBloom;
uniform float uBloomIntensity;
uniform float uExposure;
uniform float uTime;

vec3 acesFilm(vec3 x) {
  return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0);
}

float hash12(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}

void main() {
  vec2 center = vUv - 0.5;
  float r2 = dot(center, center);

  vec2 caOffset = center * (0.0028 * r2);
  vec3 sceneCol = vec3(
    texture(uScene, vUv + caOffset).r,
    texture(uScene, vUv).g,
    texture(uScene, vUv - caOffset).b
  );

  vec3 bloom = texture(uBloom, vUv).rgb;
  vec3 streak = (
    texture(uBloom, vUv + vec2(0.022, 0.0)).rgb +
    texture(uBloom, vUv - vec2(0.022, 0.0)).rgb +
    texture(uBloom, vUv + vec2(0.048, 0.0)).rgb * 0.5 +
    texture(uBloom, vUv - vec2(0.048, 0.0)).rgb * 0.5
  ) * 0.28;

  vec3 hdr = sceneCol + (bloom + streak * vec3(0.75, 0.92, 1.15)) * uBloomIntensity;
  vec3 mapped = pow(acesFilm(hdr * uExposure), vec3(1.0 / 2.2));
  mapped *= clamp(1.0 - r2 * 0.50, 0.54, 1.0);
  mapped = clamp(mapped + (hash12(gl_FragCoord.xy + fract(uTime) * 100.0) - 0.5) * 0.012, 0.0, 1.0);

  fragColor = vec4(mapped, 1.0);
}
`;
