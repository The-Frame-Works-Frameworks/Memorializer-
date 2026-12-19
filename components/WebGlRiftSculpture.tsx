import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import type { SpeechSpectralBands } from './SpacetimeRiftAvatar';

export interface WebGlRiftSculptureProps {
  fftBinsRef?: React.MutableRefObject<Float32Array>;
  speechEnergy: number;
  micEnergy?: number;
  ttsVolume: number;
  speechBands: SpeechSpectralBands;
  micBands?: SpeechSpectralBands;
  isSpeaking: boolean;
  isListening?: boolean;
  isThinking: boolean;
  coreHex: string;
  midHex: string;
  emberHex: string;
  userColorHex: string;
  sizePx?: number;
  onWebGlFallback?: () => void;
}

const CORE_VERTEX_SHADER = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

// Volumetric Egg-Rift aperture + FBM plasma + 64-bin FFT coronal fissure
const CORE_FRAGMENT_SHADER = /* glsl */ `
  precision highp float;
  varying vec2 vUv;

  uniform float uTime;
  uniform float uSpeak;
  uniform float uListen;
  uniform float uThink;
  uniform float uLow;
  uniform float uMid;
  uniform float uHigh;
  uniform vec3 uCoreColor;
  uniform vec3 uMidColor;
  uniform vec3 uEmberColor;
  uniform vec3 uListenColor;
  uniform sampler2D uFftTex;

  vec3 mod289(vec3 x) { return x - floor(x * (1.0 / 289.0)) * 289.0; }
  vec4 mod289(vec4 x) { return x - floor(x * (1.0 / 289.0)) * 289.0; }
  vec4 permute(vec4 x) { return mod289(((x * 34.0) + 1.0) * x); }
  vec4 taylorInvSqrt(vec4 r) { return 1.79284291400159 - 0.85373472095314 * r; }

  float snoise(vec3 v) {
    const vec2 C = vec2(1.0 / 6.0, 1.0 / 3.0);
    const vec4 D = vec4(0.0, 0.5, 1.0, 2.0);
    vec3 i = floor(v + dot(v, C.yyy));
    vec3 x0 = v - i + dot(i, C.xxx);
    vec3 g = step(x0.yzx, x0.xyz);
    vec3 l = 1.0 - g;
    vec3 i1 = min(g.xyz, l.zxy);
    vec3 i2 = max(g.xyz, l.zxy);
    vec3 x1 = x0 - i1 + C.xxx;
    vec3 x2 = x0 - i2 + C.yyy;
    vec3 x3 = x0 - D.yyy;
    i = mod289(i);
    vec4 p = permute(permute(permute(
              i.z + vec4(0.0, i1.z, i2.z, 1.0))
            + i.y + vec4(0.0, i1.y, i2.y, 1.0))
            + i.x + vec4(0.0, i1.x, i2.x, 1.0));
    float n_ = 0.142857142857;
    vec3 ns = n_ * D.wyz - D.xzx;
    vec4 j = p - 49.0 * floor(p * ns.z * ns.z);
    vec4 x_ = floor(j * ns.z);
    vec4 y_ = floor(j - 7.0 * x_);
    vec4 x = x_ * ns.x + ns.yyyy;
    vec4 y = y_ * ns.x + ns.yyyy;
    vec4 h = 1.0 - abs(x) - abs(y);
    vec4 b0 = vec4(x.xy, y.xy);
    vec4 b1 = vec4(x.zw, y.zw);
    vec4 s0 = floor(b0) * 2.0 + 1.0;
    vec4 s1 = floor(b1) * 2.0 + 1.0;
    vec4 sh = -step(h, vec4(0.0));
    vec4 a0 = b0.xzyw + s0.xzyw * sh.xxyy;
    vec4 a1 = b1.xzyw + s1.xzyw * sh.zzww;
    vec3 p0 = vec3(a0.xy, h.x);
    vec3 p1 = vec3(a0.zw, h.y);
    vec3 p2 = vec3(a1.xy, h.z);
    vec3 p3 = vec3(a1.zw, h.w);
    vec4 norm = taylorInvSqrt(vec4(dot(p0, p0), dot(p1, p1), dot(p2, p2), dot(p3, p3)));
    p0 *= norm.x; p1 *= norm.y; p2 *= norm.z; p3 *= norm.w;
    vec4 m = max(0.6 - vec4(dot(x0, x0), dot(x1, x1), dot(x2, x2), dot(x3, x3)), 0.0);
    m = m * m;
    return 42.0 * dot(m * m, vec4(dot(p0, x0), dot(p1, x1), dot(p2, x2), dot(p3, x3)));
  }

  float fbm(vec3 p) {
    float v = 0.0;
    float a = 0.5;
    for (int i = 0; i < 4; i++) {
      v += a * snoise(p);
      p = p * 2.05 + vec3(0.0, 0.35, -0.2);
      a *= 0.5;
    }
    return v;
  }

  void main() {
    vec2 p = (vUv - 0.5) * 2.0;

    // Sample 64-bin live FFT contour along vertical coordinate
    float fftSample = texture2D(uFftTex, vec2(clamp(abs(p.y), 0.0, 1.0), 0.5)).r;
    float activeEnergy = clamp(max(uSpeak, uListen * 0.92), 0.0, 1.2);

    // Subtle egg-rift geometry silhouette (tall oval opening along vertical axis)
    float eggRadius = length(vec2(p.x * 1.48, p.y * 0.92));
    float flowDir = mix(1.0, -1.0, smoothstep(0.05, 0.4, uListen) * (1.0 - smoothstep(0.05, 0.3, uSpeak)));
    float n1 = fbm(vec3(p * 2.8, uTime * (0.45 + activeEnergy * 0.7) * flowDir));
    float n2 = fbm(vec3(p * 5.2 + n1 * 0.85, -uTime * 0.65));

    // Hairline curved vertical fissure spine modulated by vocal harmonics
    float spineWarp = sin(p.y * 8.5 + uTime * 2.6) * (0.012 + uMid * 0.032) + n2 * (0.025 + uHigh * 0.045);
    float slitWidth = mix(0.014, 0.075, clamp(activeEnergy + uThink * 0.35, 0.0, 1.0)) * (1.0 + fftSample * 0.7);
    float vertMask = smoothstep(0.74, 0.14, abs(p.y));
    float slitDist = abs(p.x - spineWarp);
    float fissureCore = exp(-pow(slitDist / max(0.008, slitWidth), 1.65)) * vertMask;

    // Surrounding Egg-Rift inner plasma aura
    float auraMask = smoothstep(0.95, 0.1, eggRadius + n1 * 0.16);
    float shockRipple = sin(eggRadius * (18.0 - uLow * 6.0) - uTime * (4.5 * flowDir + uSpeak * 5.0));
    float waveMask = (0.5 + 0.5 * shockRipple) * auraMask * (0.28 + activeEnergy * 0.95 + fftSample * 0.6);

    vec3 speakPalette = mix(uEmberColor, uMidColor, clamp(auraMask + n2 * 0.4, 0.0, 1.0));
    speakPalette = mix(speakPalette, uCoreColor, clamp(fissureCore * 1.15, 0.0, 1.0));

    vec3 listenPalette = mix(uMidColor, uListenColor, clamp(0.45 + uListen * 0.65, 0.0, 1.0));
    listenPalette = mix(listenPalette, vec3(0.94, 0.98, 1.0), clamp(fissureCore, 0.0, 1.0));

    vec3 baseCol = mix(speakPalette, listenPalette, smoothstep(0.04, 0.35, uListen) * (1.0 - smoothstep(0.04, 0.25, uSpeak)));

    float intensity = fissureCore * (1.85 + activeEnergy * 1.45 + fftSample * 0.85) + waveMask * 0.72;
    vec3 finalRgb = baseCol * intensity;
    float alpha = clamp(fissureCore * 1.1 + auraMask * (0.18 + activeEnergy * 0.55) + waveMask * 0.35, 0.0, 1.0);
    // Clean radial vignette edge so no square quad seam ever appears
    alpha *= smoothstep(1.0, 0.66, length(p));

    gl_FragColor = vec4(finalRgb, alpha);
  }
`;

const HALO_VERTEX_SHADER = /* glsl */ `
  uniform float uTime;
  uniform float uEnergy;
  uniform float uListen;
  uniform float uHaloIndex;
  uniform sampler2D uFftTex;

  attribute float aAngleNorm;
  varying float vFft;
  varying float vRim;

  void main() {
    float fft = texture2D(uFftTex, vec2(aAngleNorm, 0.5)).r;
    vFft = fft;

    vec3 pos = position;
    float wavePhase = aAngleNorm * 6.2831853 * (3.0 + uHaloIndex) - uTime * (2.2 + uHaloIndex * 0.6);
    float radialExpand = 1.0 + uEnergy * (0.12 + fft * 0.18) - uListen * 0.04;
    float standingWave = sin(wavePhase) * (0.015 + uEnergy * 0.055 + fft * 0.07);

    pos.xy *= radialExpand + standingWave;
    pos.z += cos(wavePhase * 0.5 + uTime) * (0.04 + uEnergy * 0.09);

    vRim = 0.55 + 0.45 * fft;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
  }
`;

const HALO_FRAGMENT_SHADER = /* glsl */ `
  precision highp float;
  uniform vec3 uColorPrimary;
  uniform vec3 uColorSecondary;
  uniform float uEnergy;
  uniform float uAlpha;

  varying float vFft;
  varying float vRim;

  void main() {
    vec3 col = mix(uColorPrimary, uColorSecondary, clamp(vFft * 1.25, 0.0, 1.0));
    float glow = 1.05 + uEnergy * 1.1 + vFft * 0.95;
    gl_FragColor = vec4(col * glow, clamp(uAlpha * vRim, 0.18, 0.98));
  }
`;

const PARTICLE_VERTEX_SHADER = /* glsl */ `
  uniform float uTime;
  uniform float uSpeak;
  uniform float uListen;
  uniform float uThink;
  uniform float uPixelRatio;

  attribute float aSeed;
  attribute float aLayer;

  varying float vAlpha;
  varying float vMix;

  void main() {
    vec3 p = position;
    float angle = atan(p.y, p.x);
    float rad = length(p.xy);

    float spinSpeed = 0.25 + uThink * 0.8 + uSpeak * 0.55 + uListen * 0.65;
    float rot = uTime * spinSpeed * (0.6 + aSeed * 0.7) * (aLayer > 0.5 ? 1.0 : -1.0);
    float c = cos(rot);
    float s = sin(rot);
    vec2 spun = vec2(p.x * c - p.y * s, p.x * s + p.y * c);

    // Outward breath during A.D.A.M. speech; inward orbital pull during user voice listening
    float breath = sin(uTime * 2.2 + aSeed * 12.56) * 0.06;
    float speakPush = uSpeak * (0.12 + 0.24 * fract(aSeed * 7.3 + uTime * 0.35));
    float listenPull = -uListen * (0.18 + 0.16 * aSeed);
    float radialScale = max(0.32, 1.0 + breath + speakPush + listenPull);

    vec3 finalPos = vec3(spun.x * radialScale * 0.85, spun.y * radialScale * 1.08, p.z + sin(angle * 3.0 + uTime) * 0.08);
    vec4 mvPos = modelViewMatrix * vec4(finalPos, 1.0);
    gl_Position = projectionMatrix * mvPos;

    float baseSize = (1.6 + aSeed * 2.8 + uSpeak * 2.2 + uListen * 1.4) * uPixelRatio;
    gl_PointSize = clamp(baseSize * (2.6 / max(0.8, -mvPos.z)), 1.5, 11.0);

    vAlpha = clamp((0.28 + 0.55 * aSeed + uSpeak * 0.4 + uListen * 0.35) * smoothstep(2.4, 0.2, rad), 0.08, 0.95);
    vMix = fract(aSeed + uTime * 0.08);
  }
`;

const PARTICLE_FRAGMENT_SHADER = /* glsl */ `
  precision highp float;
  uniform vec3 uWarmColor;
  uniform vec3 uCoolColor;
  uniform float uListen;
  uniform float uSpeak;

  varying float vAlpha;
  varying float vMix;

  void main() {
    vec2 d = gl_PointCoord - vec2(0.5);
    float dist = length(d);
    if (dist > 0.5) discard;
    float soft = pow(max(0.0, 1.0 - dist * 2.0), 1.85);
    vec3 col = mix(uWarmColor, uCoolColor, clamp(vMix * 0.5 + uListen * 0.75 - uSpeak * 0.25, 0.0, 1.0));
    gl_FragColor = vec4(col * 1.35, soft * vAlpha);
  }
`;

export const WebGlRiftSculpture: React.FC<WebGlRiftSculptureProps> = ({
  fftBinsRef,
  speechEnergy,
  micEnergy = 0,
  ttsVolume,
  speechBands,
  micBands,
  isSpeaking,
  isListening = false,
  isThinking,
  coreHex,
  midHex,
  emberHex,
  userColorHex,
  sizePx = 310,
  onWebGlFallback,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [contextLost, setContextLost] = useState(false);

  const liveRef = useRef({
    speechEnergy,
    micEnergy,
    ttsVolume,
    speechBands,
    micBands: micBands || { low: 0, mid: 0, high: 0 },
    isSpeaking,
    isListening,
    isThinking,
    coreHex,
    midHex,
    emberHex,
    userColorHex,
  });

  liveRef.current = {
    speechEnergy,
    micEnergy,
    ttsVolume,
    speechBands,
    micBands: micBands || { low: 0, mid: 0, high: 0 },
    isSpeaking,
    isListening,
    isThinking,
    coreHex,
    midHex,
    emberHex,
    userColorHex,
  };

  useEffect(() => {
    const mount = containerRef.current;
    if (!mount) return;

    let renderer: THREE.WebGLRenderer | null = null;
    let composer: EffectComposer | null = null;
    let rafId = 0;

    try {
      const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
      const width = Math.max(200, sizePx);
      const height = Math.max(200, sizePx);

      renderer = new THREE.WebGLRenderer({
        antialias: true,
        alpha: true,
        powerPreference: 'high-performance',
      });
      renderer.setPixelRatio(dpr);
      renderer.setSize(width, height, false);
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.15;
      renderer.setClearColor(0x000000, 0);

      const canvasEl = renderer.domElement;
      canvasEl.style.width = '100%';
      canvasEl.style.height = '100%';
      canvasEl.style.display = 'block';
      mount.innerHTML = '';
      mount.appendChild(canvasEl);

      const handleContextLost = (e: Event) => {
        e.preventDefault();
        setContextLost(true);
        onWebGlFallback?.();
      };
      canvasEl.addEventListener('webglcontextlost', handleContextLost, false);

      const scene = new THREE.Scene();
      const camera = new THREE.PerspectiveCamera(36, width / height, 0.1, 20);
      camera.position.set(0, 0, 3.6);

      // Shared 64-bin live FFT DataTexture (UnsignedByteType for universal WebGL2 hardware compatibility)
      const fftData = new Uint8Array(64);
      const fftTex = new THREE.DataTexture(fftData, 64, 1, THREE.RedFormat, THREE.UnsignedByteType);
      fftTex.minFilter = THREE.LinearFilter;
      fftTex.magFilter = THREE.LinearFilter;
      fftTex.wrapS = THREE.ClampToEdgeWrapping;
      fftTex.needsUpdate = true;

      // 1. Volumetric Raymarched Egg-Rift Fissure Core Plane
      const coreGeo = new THREE.PlaneGeometry(2.25, 2.55, 1, 1);
      const coreUniforms = {
        uTime: { value: 0 },
        uSpeak: { value: 0 },
        uListen: { value: 0 },
        uThink: { value: 0 },
        uLow: { value: 0 },
        uMid: { value: 0 },
        uHigh: { value: 0 },
        uCoreColor: { value: new THREE.Color(coreHex) },
        uMidColor: { value: new THREE.Color(midHex) },
        uEmberColor: { value: new THREE.Color(emberHex) },
        uListenColor: { value: new THREE.Color('#38BDF8') },
        uFftTex: { value: fftTex },
      };
      const coreMat = new THREE.ShaderMaterial({
        vertexShader: CORE_VERTEX_SHADER,
        fragmentShader: CORE_FRAGMENT_SHADER,
        uniforms: coreUniforms,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      });
      const coreMesh = new THREE.Mesh(coreGeo, coreMat);
      scene.add(coreMesh);

      // 2. Three Hopf-Linked Geodesic Halo Ribbons
      const haloGroup = new THREE.Group();
      scene.add(haloGroup);

      const haloConfigs = [
        { rx: 0.72, ry: 0.34, yOffset: 0.32, tiltX: 0.32, tiltZ: -0.08, idx: 0 },
        { rx: 0.92, ry: 0.42, yOffset: 0.0, tiltX: -0.22, tiltZ: 0.05, idx: 1 },
        { rx: 0.72, ry: 0.34, yOffset: -0.32, tiltX: 0.28, tiltZ: 0.08, idx: 2 },
      ];

      const haloMaterials: THREE.ShaderMaterial[] = [];
      const haloGeometries: THREE.BufferGeometry[] = [];
      const haloMeshes: THREE.LineLoop[] = [];

      const SEGMENTS = 192;
      for (const cfg of haloConfigs) {
        const positions = new Float32Array(SEGMENTS * 3);
        const angleNorm = new Float32Array(SEGMENTS);
        for (let i = 0; i < SEGMENTS; i++) {
          const t = (i / SEGMENTS) * Math.PI * 2;
          positions[i * 3] = Math.cos(t) * cfg.rx;
          positions[i * 3 + 1] = Math.sin(t) * cfg.ry + cfg.yOffset;
          positions[i * 3 + 2] = Math.sin(t * 2) * 0.06;
          angleNorm[i] = i / SEGMENTS;
        }
        const geo = new THREE.BufferGeometry();
        geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
        geo.setAttribute('aAngleNorm', new THREE.BufferAttribute(angleNorm, 1));
        haloGeometries.push(geo);

        const mat = new THREE.ShaderMaterial({
          vertexShader: HALO_VERTEX_SHADER,
          fragmentShader: HALO_FRAGMENT_SHADER,
          uniforms: {
            uTime: { value: 0 },
            uEnergy: { value: 0 },
            uListen: { value: 0 },
            uHaloIndex: { value: cfg.idx },
            uFftTex: { value: fftTex },
            uColorPrimary: { value: new THREE.Color(cfg.idx === 1 ? midHex : coreHex) },
            uColorSecondary: { value: new THREE.Color(cfg.idx === 0 ? '#38BDF8' : emberHex) },
            uAlpha: { value: cfg.idx === 1 ? 0.92 : 0.72 },
          },
          transparent: true,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
        });
        haloMaterials.push(mat);

        const loop = new THREE.LineLoop(geo, mat);
        loop.rotation.set(cfg.tiltX, 0, cfg.tiltZ);
        haloGroup.add(loop);
        haloMeshes.push(loop);
      }

      // 3. 2,000-Particle GPU Streamline Ember Field
      const PARTICLE_COUNT = 2000;
      const pPos = new Float32Array(PARTICLE_COUNT * 3);
      const pSeed = new Float32Array(PARTICLE_COUNT);
      const pLayer = new Float32Array(PARTICLE_COUNT);
      for (let i = 0; i < PARTICLE_COUNT; i++) {
        // Deterministic quasi-random distribution on elliptical shell around the Egg-Rift
        const u = ((i * 0.6180339887) % 1) * Math.PI * 2;
        const v = (((i * 0.3819660113) % 1) - 0.5) * 2.0;
        const ring = 0.28 + ((i * 0.75487766) % 1) * 0.95;
        pPos[i * 3] = Math.cos(u) * ring * 0.85;
        pPos[i * 3 + 1] = Math.sin(u) * ring * 1.15 + v * 0.14;
        pPos[i * 3 + 2] = v * 0.45;
        pSeed[i] = (i * 0.2928932188) % 1;
        pLayer[i] = i % 2 === 0 ? 1.0 : 0.0;
      }
      const pGeo = new THREE.BufferGeometry();
      pGeo.setAttribute('position', new THREE.BufferAttribute(pPos, 3));
      pGeo.setAttribute('aSeed', new THREE.BufferAttribute(pSeed, 1));
      pGeo.setAttribute('aLayer', new THREE.BufferAttribute(pLayer, 1));

      const pUniforms = {
        uTime: { value: 0 },
        uSpeak: { value: 0 },
        uListen: { value: 0 },
        uThink: { value: 0 },
        uPixelRatio: { value: dpr },
        uWarmColor: { value: new THREE.Color(coreHex) },
        uCoolColor: { value: new THREE.Color('#38BDF8') },
      };
      const pMat = new THREE.ShaderMaterial({
        vertexShader: PARTICLE_VERTEX_SHADER,
        fragmentShader: PARTICLE_FRAGMENT_SHADER,
        uniforms: pUniforms,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      });
      const particles = new THREE.Points(pGeo, pMat);
      scene.add(particles);

      // 4. HDR EffectComposer + UnrealBloomPass + OutputPass
      const renderTarget = new THREE.WebGLRenderTarget(
        Math.round(width * dpr),
        Math.round(height * dpr),
        {
          type: THREE.HalfFloatType,
          format: THREE.RGBAFormat,
          colorSpace: THREE.SRGBColorSpace,
        }
      );
      composer = new EffectComposer(renderer, renderTarget);
      composer.setPixelRatio(dpr);
      composer.setSize(width, height);
      composer.addPass(new RenderPass(scene, camera));
      const bloomPass = new UnrealBloomPass(
        new THREE.Vector2(width, height),
        0.72,
        0.52,
        0.22
      );
      composer.addPass(bloomPass);
      composer.addPass(new OutputPass());

      let smoothSpeak = 0;
      let smoothListen = 0;
      let smoothThink = 0;
      let lastTs = performance.now();

      const animate = (now: number) => {
        const dt = Math.min(0.05, Math.max(0.004, (now - lastTs) / 1000));
        lastTs = now;
        const tSec = now * 0.001;
        const s = liveRef.current;

        const targetSpeak = s.isSpeaking ? Math.max(0.28, s.speechEnergy * s.ttsVolume) : 0;
        const targetListen = !s.isSpeaking && s.isListening ? Math.max(0.18, s.micEnergy * 0.95) : 0;
        const targetThink = s.isThinking ? 0.6 : 0;

        smoothSpeak += (targetSpeak - smoothSpeak) * 0.16;
        smoothListen += (targetListen - smoothListen) * 0.16;
        smoothThink += (targetThink - smoothThink) * 0.12;

        // Upload 64-bin live FFT bins into GPU DataTexture
        const sourceBins = fftBinsRef?.current;
        for (let i = 0; i < 64; i++) {
          let v = sourceBins ? sourceBins[i] || 0 : 0;
          if (!sourceBins || (smoothSpeak < 0.02 && smoothListen < 0.02)) {
            v =
              0.08 +
              0.07 * Math.sin(tSec * 2.1 + i * 0.28) +
              (smoothThink * 0.22 * (0.5 + 0.5 * Math.cos(tSec * 3.8 + i * 0.4)));
          }
          fftData[i] = Math.max(0, Math.min(255, Math.round(v * 255)));
        }
        fftTex.needsUpdate = true;

        coreUniforms.uTime.value = tSec;
        coreUniforms.uSpeak.value = smoothSpeak;
        coreUniforms.uListen.value = smoothListen;
        coreUniforms.uThink.value = smoothThink;
        coreUniforms.uLow.value = s.isSpeaking ? s.speechBands.low : s.micBands.low;
        coreUniforms.uMid.value = s.isSpeaking ? s.speechBands.mid : s.micBands.mid;
        coreUniforms.uHigh.value = s.isSpeaking ? s.speechBands.high : s.micBands.high;
        coreUniforms.uCoreColor.value.set(s.coreHex);
        coreUniforms.uMidColor.value.set(s.midHex);
        coreUniforms.uEmberColor.value.set(s.emberHex);
        coreUniforms.uListenColor.value.set(s.userColorHex || '#38BDF8');

        haloGroup.rotation.y = Math.sin(tSec * 0.42) * 0.24;
        haloGroup.rotation.x = Math.cos(tSec * 0.35) * 0.12;

        const combinedEnergy = Math.max(smoothSpeak, smoothListen * 0.85, smoothThink * 0.35);
        haloMaterials.forEach((mat, i) => {
          mat.uniforms.uTime.value = tSec;
          mat.uniforms.uEnergy.value = combinedEnergy;
          mat.uniforms.uListen.value = smoothListen;
          mat.uniforms.uColorPrimary.value.set(
            smoothListen > 0.12 && !s.isSpeaking
              ? '#38BDF8'
              : i === 1
              ? s.midHex
              : s.coreHex
          );
          mat.uniforms.uColorSecondary.value.set(s.isSpeaking ? s.emberHex : '#38BDF8');
          haloMeshes[i].rotation.y = tSec * (0.14 + combinedEnergy * 0.35) * (i % 2 === 0 ? 1 : -1);
        });

        pUniforms.uTime.value = tSec;
        pUniforms.uSpeak.value = smoothSpeak;
        pUniforms.uListen.value = smoothListen;
        pUniforms.uThink.value = smoothThink;
        pUniforms.uWarmColor.value.set(s.coreHex);

        bloomPass.strength = 0.62 + combinedEnergy * 0.58 + smoothThink * 0.2;
        composer?.render(dt);

        rafId = requestAnimationFrame(animate);
      };

      rafId = requestAnimationFrame(animate);

      return () => {
        cancelAnimationFrame(rafId);
        canvasEl.removeEventListener('webglcontextlost', handleContextLost);
        coreGeo.dispose();
        coreMat.dispose();
        haloGeometries.forEach((g) => g.dispose());
        haloMaterials.forEach((m) => m.dispose());
        pGeo.dispose();
        pMat.dispose();
        fftTex.dispose();
        renderTarget.dispose();
        composer?.dispose();
        renderer?.dispose();
        mount.innerHTML = '';
      };
    } catch {
      setContextLost(true);
      onWebGlFallback?.();
      return () => {
        if (rafId) cancelAnimationFrame(rafId);
        renderer?.dispose();
      };
    }
  }, [fftBinsRef, sizePx, onWebGlFallback, coreHex, midHex, emberHex]);

  if (contextLost) return null;

  return (
    <div
      ref={containerRef}
      style={{ width: `${sizePx}px`, height: `${sizePx}px` }}
      className="pointer-events-none select-none"
    />
  );
};
