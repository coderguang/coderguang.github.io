/**
 * Custom GLSL ES 3.00 Shaders for the UE5 Real-Time Multi-Pass Pipeline
 * Includes:
 *  - Volumetric Sky, Lumen Sun & God Rays
 *  - Cook-Torrance GGX PBR + Lumen GI Bounce + Reflective Obsidian Mirror Pool + Expanding Shockwave + Live RPC Conduits
 *  - 5 UE5 Viewport Modes (Lit / Nanite Clusters / Wireframe / Detail Lighting / Lumen GI)
 *  - Niagara GPU Particles + HDR Bloom + Anamorphic Flare + ACES Filmic Composite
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
uniform int uViewMode;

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

  if (uViewMode == 1) {
    fragColor = vec4(mix(vec3(0.04, 0.045, 0.06), vec3(0.015, 0.018, 0.025), smoothstep(-0.2, 0.6, rd.y)), 1.0);
    return;
  }
  if (uViewMode == 2) {
    fragColor = vec4(mix(vec3(0.01, 0.035, 0.06), vec3(0.005, 0.01, 0.02), smoothstep(-0.2, 0.7, rd.y)), 1.0);
    return;
  }
  if (uViewMode == 3) {
    fragColor = vec4(mix(vec3(0.18, 0.20, 0.23), vec3(0.06, 0.07, 0.09), smoothstep(-0.15, 0.65, rd.y)), 1.0);
    return;
  }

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

    float rayAngle = atan(rd.y - sunDir.y, dot(rd.xz, vec2(-sunDir.z, sunDir.x)));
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

  if (uViewMode == 4) {
    sky = sky * 0.35 + vec3(0.02, 0.12, 0.18) * (0.4 + coreGlow * 1.4) + vec3(0.32, 0.14, 0.04) * pow(sunDot, 6.0);
  }

  fragColor = vec4(sky, 1.0);
}
`;

export const SCENE_VERT = `#version 300 es
precision highp float;

layout(location = 0) in vec3 aPosition;
layout(location = 1) in vec3 aNormal;
layout(location = 2) in vec3 aBarycentric;
layout(location = 3) in vec4 aMeta; // x=clusterId, y=materialId, z=emissiveMask/t, w=cavityAO

uniform mat4 uModel;
uniform mat4 uViewProj;
uniform float uTime;

out vec3 vWorldPos;
out vec3 vNormal;
out vec3 vBarycentric;
out vec4 vMeta;

void main() {
  vec3 localPos = aPosition;
  vec3 localNorm = aNormal;

  if (aMeta.y > 2.5 && aMeta.y < 3.5) {
    float wave = sin(localPos.x * 3.1 + uTime * 2.1) * cos(localPos.y * 3.3 - uTime * 1.7) * sin(localPos.z * 2.9 + uTime * 1.4);
    localPos *= 1.0 + wave * 0.075 + sin(uTime * 2.6) * 0.025;
    localNorm = normalize(localNorm + vec3(wave * 0.25));
  }

  vec4 worldPos = uModel * vec4(localPos, 1.0);
  vWorldPos = worldPos.xyz;
  vNormal = normalize(mat3(uModel) * localNorm);
  vBarycentric = aBarycentric;
  vMeta = aMeta;

  gl_Position = uViewProj * worldPos;
}
`;

export const SCENE_FRAG = `#version 300 es
precision highp float;

in vec3 vWorldPos;
in vec3 vNormal;
in vec3 vBarycentric;
in vec4 vMeta;

out vec4 fragColor;

uniform vec3 uCameraPos;
uniform vec3 uSunDir;
uniform vec3 uCorePos;
uniform float uTime;
uniform int uViewMode;

const float PI = 3.14159265359;

float hash31(vec3 p) {
  p = fract(p * 0.1031);
  p += dot(p, p.yzx + 33.33);
  return fract((p.x + p.y) * p.z);
}

vec3 naniteColor(float clusterId) {
  float h = fract(sin(clusterId * 12.9898 + 4.1414) * 43758.5453);
  float s = 0.62 + 0.28 * fract(clusterId * 0.371);
  float l = 0.52 + 0.16 * fract(clusterId * 0.719);
  vec3 rgb = clamp(abs(mod(h * 6.0 + vec3(0.0, 4.0, 2.0), 6.0) - 3.0) - 1.0, 0.0, 1.0);
  return l + s * (rgb - 0.5) * (1.0 - abs(2.0 * l - 1.0));
}

float wireEdgeFactor(vec3 bary, float width) {
  vec3 d = fwidth(bary);
  vec3 a3 = smoothstep(vec3(0.0), d * width, bary);
  return 1.0 - min(min(a3.x, a3.y), a3.z);
}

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

vec3 evalPBR(vec3 N, vec3 V, vec3 L, vec3 radiance, vec3 albedo, float metallic, float roughness) {
  vec3 H = normalize(V + L);
  vec3 F0 = mix(vec3(0.04), albedo, metallic);
  float NDF = distributionGGX(N, H, roughness);
  float G = geometrySmith(N, V, L, roughness);
  vec3 F = fresnelSchlick(max(dot(H, V), 0.0), F0);
  vec3 spec = (NDF * G * F) / max(4.0 * max(dot(N, V), 0.0) * max(dot(N, L), 0.0), 0.001);
  vec3 kD = (vec3(1.0) - F) * (1.0 - metallic);
  return (kD * albedo / PI + spec) * radiance * max(dot(N, L), 0.0);
}

void main() {
  vec3 N = normalize(vNormal);
  vec3 V = normalize(uCameraPos - vWorldPos);
  vec3 sunDir = normalize(uSunDir);
  float dist = length(uCameraPos - vWorldPos);

  float clusterId = vMeta.x;
  int matId = int(vMeta.y + 0.5);
  float emMask = vMeta.z;
  float ao = vMeta.w;

  // --- VIEW MODE 1: UNREAL ENGINE 5 NANITE CLUSTERS ---
  if (uViewMode == 1) {
    vec3 cCol = naniteColor(clusterId);
    float triShade = 0.84 + 0.24 * hash31(floor(vWorldPos * 3.5) + vec3(clusterId * 0.13));
    float lambert = 0.45 + 0.55 * max(dot(N, sunDir), 0.0);
    float edge = wireEdgeFactor(vBarycentric, 0.75);
    vec3 col = mix(cCol * triShade * lambert * (0.7 + 0.3 * ao), vec3(0.08), edge * 0.32);
    col = mix(col, vec3(0.03, 0.035, 0.05), 1.0 - exp(-dist * dist * 0.00018));
    fragColor = vec4(col, 1.0);
    return;
  }

  // --- VIEW MODE 2: ARCHITECTURAL GPU WIREFRAME ---
  if (uViewMode == 2) {
    float edge = wireEdgeFactor(vBarycentric, 1.25);
    vec3 wireColor = matId == 3 || matId == 6
      ? vec3(1.6, 0.95, 0.35)
      : (matId == 2 || matId == 5 ? vec3(0.35, 1.35, 1.85) : vec3(0.14, 0.78, 1.15));
    vec3 baseFill = vec3(0.012, 0.022, 0.038) * (0.6 + 0.4 * max(dot(N, V), 0.0));
    vec3 col = mix(baseFill, wireColor * (0.45 + 0.85 * exp(-dist * 0.015)), edge);
    col += wireColor * (matId == 6 ? 0.85 : emMask * 0.45);
    fragColor = vec4(col, 1.0);
    return;
  }

  // --- MATERIAL 6: LIVE 3D RPC ENERGY CONDUITS ---
  if (matId == 6) {
    float t = emMask; // 0 at Core -> 1 at Satellite
    float pulseOut = exp(-pow(fract(t - uTime * 0.75 + clusterId * 0.13) * 5.0 - 0.5, 2.0));
    float pulseIn  = exp(-pow(fract(t + uTime * 0.55 + clusterId * 0.21) * 5.5 - 0.5, 2.0));
    vec3 col = vec3(0.08, 0.48, 0.78) * 0.55
             + vec3(0.28, 1.75, 2.65) * pulseOut * 1.4
             + vec3(2.35, 1.22, 0.32) * pulseIn * 1.15;
    fragColor = vec4(col, 1.0);
    return;
  }

  // Expanding Lumen Shockwave Ring sweeping outward across the canyon every 4.5s
  float radialDist = length(vWorldPos.xz);
  float shockR = mod(uTime * 7.8, 38.0);
  float shockRing = exp(-pow((radialDist - shockR) * 0.85, 2.0)) * smoothstep(38.0, 4.0, shockR);

  // --- MATERIAL 5: LUMEN REFLECTIVE OBSIDIAN MIRROR POOL ---
  if (matId == 5) {
    float rRipple = sin(radialDist * 3.8 - uTime * 3.2) * 0.018 + cos(vWorldPos.x * 2.4 + uTime * 1.6) * sin(vWorldPos.z * 2.4 - uTime * 1.3) * 0.014;
    vec3 waterN = normalize(vec3(rRipple, 1.0, -rRipple));
    vec3 R = reflect(-V, waterN);

    // Analytical reflection of the levitating Server Core & Horizon Sun
    vec3 toCoreRefl = normalize(uCorePos - vWorldPos);
    float coreSpec = pow(max(dot(R, toCoreRefl), 0.0), 18.0);
    float coreTight = pow(max(dot(R, toCoreRefl), 0.0), 110.0);
    float sunSpec = pow(max(dot(R, sunDir), 0.0), 96.0);
    float fres = 0.08 + 0.92 * pow(1.0 - max(dot(waterN, V), 0.0), 4.0);

    vec3 skyRefl = mix(vec3(0.03, 0.06, 0.11), vec3(0.14, 0.12, 0.15), smoothstep(0.4, 0.0, max(R.y, 0.0)));
    vec3 col = mix(vec3(0.012, 0.02, 0.035), skyRefl, fres);
    col += vec3(0.18, 1.15, 1.75) * coreSpec * 0.85;
    col += vec3(1.65, 1.15, 0.55) * coreTight * 1.6;
    col += vec3(2.4, 1.5, 0.75) * sunSpec * 1.4;
    col += vec3(0.14, 0.92, 1.45) * shockRing * 0.95;

    // Luminous cyan energy ring framing the water edge
    float edgeGlow = exp(-pow((radialDist - 9.4) * 2.2, 2.0));
    col += vec3(0.15, 0.95, 1.45) * edgeGlow * 0.75;

    if (uViewMode == 3) col = vec3(0.32, 0.34, 0.38) + vec3(0.45) * sunSpec;
    if (uViewMode == 4) col = vec3(0.08, 0.45, 0.72) * (0.4 + coreSpec + shockRing);

    float distFog = 1.0 - exp(-dist * dist * 0.00024);
    col = mix(col, vec3(0.028, 0.052, 0.092), clamp(distFog * 0.6, 0.0, 0.9));
    fragColor = vec4(col, 1.0);
    return;
  }

  // Micro-detail normal variation on basalt terrain
  float rockMicro = sin(vWorldPos.x * 2.9 + vWorldPos.z * 2.3) * cos(vWorldPos.z * 3.1 - vWorldPos.y * 2.7);
  if (matId == 0) {
    N = normalize(N + vec3(rockMicro * 0.06, 0.0, -rockMicro * 0.06));
  }

  vec3 albedo = vec3(0.08, 0.095, 0.12);
  float metallic = 0.12;
  float roughness = 0.62;
  vec3 emissive = vec3(0.0);

  if (matId == 0) {
    float slope = 1.0 - clamp(N.y, 0.0, 1.0);
    albedo = mix(vec3(0.045, 0.055, 0.075), vec3(0.11, 0.115, 0.135), smoothstep(0.0, 5.5, vWorldPos.y));
    albedo = mix(albedo, vec3(0.03, 0.035, 0.048), smoothstep(0.25, 0.7, slope));
    roughness = mix(0.36, 0.78, smoothstep(0.1, 0.65, slope) * 0.6 + 0.35 * (0.5 + 0.5 * rockMicro));
    metallic = 0.18;
    float pulseWave = 0.55 + 0.45 * sin(radialDist * 0.9 - uTime * 2.8);
    emissive = vec3(0.08, 0.85, 1.35) * emMask * (0.55 + 0.95 * pulseWave) + vec3(0.10, 0.72, 1.15) * shockRing * 0.38;
  } else if (matId == 1) {
    albedo = vec3(0.06, 0.075, 0.105);
    metallic = 0.86;
    roughness = 0.19;
    emissive = vec3(0.12, 0.85, 1.45) * emMask * (0.7 + 0.3 * sin(uTime * 2.4 + clusterId));
  } else if (matId == 2) {
    albedo = vec3(0.48, 0.54, 0.62);
    metallic = 0.92;
    roughness = 0.22;
    emissive = vec3(1.55, 0.84, 0.25) * emMask * 1.45;
  } else if (matId == 3) {
    float fres = pow(1.0 - max(dot(N, V), 0.0), 2.4);
    float plasma = 0.5 + 0.5 * sin(vWorldPos.y * 2.4 + uTime * 2.8 + sin(vWorldPos.x * 2.1 - uTime * 1.9));
    albedo = vec3(0.12, 0.18, 0.26);
    metallic = 0.5;
    roughness = 0.18;
    emissive = mix(vec3(0.22, 1.48, 2.3), vec3(2.4, 1.18, 0.32), fres * 0.72 + plasma * 0.28) * (1.28 + 0.45 * fres);
  } else if (matId == 4) {
    albedo = vec3(0.07, 0.08, 0.10);
    metallic = 0.46;
    roughness = 0.36;
    vec3 beaconCol = fract(clusterId * 0.17) > 0.45 ? vec3(0.18, 1.25, 1.95) : vec3(1.95, 0.95, 0.28);
    emissive = beaconCol * emMask * (0.72 + 0.28 * sin(uTime * 1.6 + vWorldPos.x * 0.3)) * 1.35;
  }

  if (uViewMode == 3) {
    albedo = vec3(0.52, 0.53, 0.56);
    metallic = matId == 2 ? 0.35 : 0.05;
    roughness = matId == 1 || matId == 2 ? 0.28 : 0.58;
    emissive *= 0.12;
  }

  vec3 Lo = evalPBR(N, V, sunDir, vec3(2.65, 1.65, 0.92), albedo, metallic, roughness);

  vec3 toCore = uCorePos - vWorldPos;
  float coreDist = length(toCore);
  vec3 Lcore = toCore / max(coreDist, 0.001);
  float coreAtten = 1.0 / (1.0 + 0.018 * coreDist + 0.0055 * coreDist * coreDist);
  if (matId != 3) {
    Lo += evalPBR(N, V, Lcore, vec3(0.45, 2.35, 3.35) * coreAtten * 6.5 * (0.9 + 0.12 * sin(uTime * 2.5)), albedo, metallic, roughness);
  }

  vec3 skyAmb = mix(vec3(0.05, 0.06, 0.09), vec3(0.10, 0.19, 0.32), N.y * 0.5 + 0.5);
  vec3 warmBounce = vec3(0.14, 0.08, 0.04) * max(dot(N, normalize(vec3(-sunDir.x, 0.25, -sunDir.z))), 0.0);
  vec3 coreIndirectGI = vec3(0.04, 0.28, 0.45) * exp(-coreDist * 0.062) * (0.45 + 0.55 * max(dot(N, Lcore), 0.0));
  vec3 ambient = (skyAmb + warmBounce + coreIndirectGI) * albedo * ao;

  float rim = pow(1.0 - max(dot(N, V), 0.0), 4.0);
  vec3 rimLight = mix(vec3(0.15, 0.65, 1.1), vec3(1.1, 0.62, 0.25), max(dot(V, -sunDir), 0.0)) * rim * 0.22 * (1.0 - roughness * 0.5);

  vec3 color = ambient + Lo + emissive + rimLight;

  if (uViewMode == 4) {
    vec3 gi = coreIndirectGI * 4.5 + warmBounce * 3.0 + emissive * 0.85 + vec3(0.02, 0.09, 0.16) * ao;
    color = gi * (0.7 + 0.3 * sin(coreDist * 0.6 - uTime * 3.0)) + vec3(0.02, 0.04, 0.07);
  }

  float heightFog = exp(-max(vWorldPos.y + 4.5, 0.0) * 0.14);
  float distFog = 1.0 - exp(-dist * dist * 0.00024);
  float fogAmt = clamp(distFog * (0.65 + 0.45 * heightFog), 0.0, 0.94);
  vec3 fogColor = uViewMode == 3
    ? vec3(0.14, 0.16, 0.19)
    : mix(vec3(0.028, 0.052, 0.092), vec3(0.24, 0.16, 0.14), pow(max(dot(-V, sunDir), 0.0), 4.0) * 0.65);

  fragColor = vec4(mix(color, fogColor, fogAmt), 1.0);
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
  float ang = aSeed.y + uTime * (0.08 + 0.55 / (r + 1.5)) * (aSeed.w > 0.5 ? 1.0 : -0.7);
  float y = mod(aSeed.z + uTime * (0.35 + aSeed.w * 0.95) + 4.0, 22.0) - 3.2;

  float swirlX = sin(uTime * 0.7 + aSeed.y * 3.0 + y * 0.35) * 0.85 + uPointer.x * 1.1;
  float swirlZ = cos(uTime * 0.6 + aSeed.x * 0.5 + y * 0.25) * 0.85 + uPointer.y * 1.1;
  vec3 pos = vec3(cos(ang) * r + swirlX, y, sin(ang) * r + swirlZ);

  if (r < 9.0) {
    pos.y = uCorePos.y + sin(uTime * 0.9 + aSeed.y * 4.0) * 3.8 + (aSeed.z - 6.5) * 0.55;
  }

  vec4 clip = uViewProj * vec4(pos, 1.0);
  gl_Position = clip;
  float depth = max(clip.w, 1.0);
  gl_PointSize = clamp((mix(14.0, 34.0, fract(aSeed.w * 13.7)) * uPixelRatio) / depth, 1.5, 16.0);

  vAlpha = smoothstep(-3.2, 0.2, pos.y) * smoothstep(18.5, 12.0, pos.y) * smoothstep(75.0, 12.0, depth)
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
uniform int uViewMode;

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

  float caStrength = (uViewMode == 0 || uViewMode == 4) ? 0.0028 * r2 : 0.0;
  vec2 caOffset = center * caStrength;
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

  float bloomMult = uViewMode == 0 ? uBloomIntensity : (uViewMode == 4 ? uBloomIntensity * 1.15 : uBloomIntensity * 0.25);
  vec3 hdr = sceneCol + (bloom + streak * vec3(0.75, 0.92, 1.15)) * bloomMult;
  vec3 mapped = pow(acesFilm(hdr * uExposure), vec3(1.0 / 2.2));
  mapped *= clamp(1.0 - r2 * 0.52, 0.52, 1.0);
  mapped = clamp(mapped + (hash12(gl_FragCoord.xy + fract(uTime) * 100.0) - 0.5) * 0.012, 0.0, 1.0);

  fragColor = vec4(mapped, 1.0);
}
`;
