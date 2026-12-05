import * as THREE from 'three';

export interface CampusSceneController {
  setProgress: (progress: number, pointerX?: number, pointerY?: number) => void;
  resize: (width: number, height: number) => void;
  renderFrame: (elapsedSeconds: number) => void;
  dispose: () => void;
}

const PLATE_URLS = [
  '/assets/landing/plates/plate-1.webp',
  '/assets/landing/plates/plate-2.webp',
  '/assets/landing/plates/plate-3.webp',
  '/assets/landing/plates/plate-4.webp',
  '/assets/landing/plates/plate-5.webp',
];

// Anchors aligned with LANDING_CHAPTERS so each chapter rests cleanly on its hero plate
const ANCHORS = [0.0, 0.27, 0.51, 0.74, 0.96];
const WATER_MASK = [1.0, 0.0, 1.0, 0.0, 0.0];

const VERTEX_SHADER = `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }
`;

const FRAGMENT_SHADER = `
  precision highp float;

  varying vec2 vUv;

  uniform sampler2D uTexA;
  uniform sampler2D uTexB;
  uniform float uBlend;
  uniform float uZoomA;
  uniform float uZoomB;
  uniform float uWaterA;
  uniform float uWaterB;
  uniform vec2 uResolution;
  uniform float uImageAspect;
  uniform vec2 uPointer;
  uniform float uTime;

  vec2 coverUv(vec2 uv, float viewAspect, float imgAspect) {
    vec2 centered = uv - 0.5;
    if (viewAspect > imgAspect) {
      centered.y *= imgAspect / viewAspect;
    } else {
      centered.x *= viewAspect / imgAspect;
    }
    return centered + 0.5;
  }

  vec2 applyDolly(vec2 uv, float zoom, vec2 pointer) {
    // Anchor camera zoom onto the architectural portal vanishing point
    vec2 focus = vec2(0.5, 0.49);
    vec2 shifted = uv - focus;
    shifted /= zoom;
    // Subtle optical pointer parallax
    shifted += pointer * vec2(-0.011, 0.007) * (1.0 / zoom);
    return clamp(shifted + focus, 0.001, 0.999);
  }

  vec3 sampleWithWater(sampler2D tex, vec2 uv, float waterMask) {
    vec2 sampleUv = uv;
    if (waterMask > 0.01) {
      // Softly confined to the central foreground reflecting pool area
      float poolY = smoothstep(0.35, 0.25, uv.y) * smoothstep(0.02, 0.09, uv.y);
      float poolX = smoothstep(0.27, 0.16, abs(uv.x - 0.5));
      float mask = poolX * poolY * waterMask;
      float ripple =
        sin(uv.y * 165.0 + uTime * 1.9 + uv.x * 24.0) * 0.00075 +
        cos(uv.y * 95.0 - uTime * 1.4 - uv.x * 18.0) * 0.00055;
      sampleUv.x += ripple * mask;
      sampleUv.y += ripple * 0.45 * mask;
    }
    return texture2D(tex, clamp(sampleUv, 0.001, 0.999)).rgb;
  }

  void main() {
    float viewAspect = uResolution.x / max(1.0, uResolution.y);
    vec2 baseUv = coverUv(vUv, viewAspect, uImageAspect);

    vec2 uvA = applyDolly(baseUv, uZoomA, uPointer);
    vec2 uvB = applyDolly(baseUv, uZoomB, uPointer);

    vec3 colA = sampleWithWater(uTexA, uvA, uWaterA);
    vec3 colB = sampleWithWater(uTexB, uvB, uWaterB);

    // Radial architectural portal dissolve from the doorway/archway outward
    vec2 portalPos = baseUv - vec2(0.5, 0.48);
    portalPos.x *= 0.85;
    float r = length(portalPos);
    float portalWave = smoothstep(0.0, 1.0, clamp(uBlend * 1.55 - r * 0.52, 0.0, 1.0));
    float mixFactor = mix(smoothstep(0.0, 1.0, uBlend), portalWave, 0.42);

    vec3 finalCol = mix(colA, colB, mixFactor);

    // Subtle warm golden atmospheric lift during mid-transition
    float transPeak = sin(uBlend * 3.14159265) * 0.045;
    finalCol += vec3(1.0, 0.72, 0.36) * transPeak;

    gl_FragColor = vec4(finalCol, 1.0);
  }
`;

function createGlowTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d');
  if (ctx) {
    const g = ctx.createRadialGradient(64, 64, 1, 64, 64, 64);
    g.addColorStop(0, 'rgba(255, 240, 200, 1)');
    g.addColorStop(0.28, 'rgba(255, 188, 92, 0.55)');
    g.addColorStop(0.7, 'rgba(220, 120, 35, 0.12)');
    g.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 128, 128);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createDsuCampusScene(
  canvas: HTMLCanvasElement,
  initialWidth: number,
  initialHeight: number,
  onReady?: () => void,
): CampusSceneController {
  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: true,
    powerPreference: 'high-performance',
    alpha: false,
  });
  const pixelRatio = Math.min(window.devicePixelRatio || 1, 2);
  renderer.setPixelRatio(pixelRatio);
  renderer.setSize(initialWidth, initialHeight, false);
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  const scene = new THREE.Scene();
  const orthoCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 10);
  orthoCam.position.z = 1;

  const maxAniso = Math.min(renderer.capabilities.getMaxAnisotropy(), 16);
  const loader = new THREE.TextureLoader();

  // Initialize placeholder 1x1 dark dusk texture until plates stream in
  const fallbackData = new Uint8Array([14, 11, 9, 255]);
  const fallbackTex = new THREE.DataTexture(fallbackData, 1, 1);
  fallbackTex.needsUpdate = true;

  const textures: THREE.Texture[] = PLATE_URLS.map(() => fallbackTex);
  let disposed = false;

  const configurePlate = (tex: THREE.Texture) => {
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.minFilter = THREE.LinearMipmapLinearFilter;
    tex.magFilter = THREE.LinearFilter;
    tex.anisotropy = maxAniso;
    tex.wrapS = THREE.ClampToEdgeWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
    tex.generateMipmaps = true;
    tex.needsUpdate = true;
  };

  // Load Plate 1 first for instant transition, then remaining plates immediately in parallel
  loader.load(PLATE_URLS[0], (tex0) => {
    if (disposed) {
      tex0.dispose();
      return;
    }
    configurePlate(tex0);
    textures[0] = tex0;
    onReady?.();

    for (let i = 1; i < PLATE_URLS.length; i++) {
      const idx = i;
      loader.load(PLATE_URLS[idx], (texN) => {
        if (disposed) {
          texN.dispose();
          return;
        }
        configurePlate(texN);
        textures[idx] = texN;
      });
    }
  });

  const uniforms = {
    uTexA: { value: fallbackTex as THREE.Texture },
    uTexB: { value: fallbackTex as THREE.Texture },
    uBlend: { value: 0.0 },
    uZoomA: { value: 1.0 },
    uZoomB: { value: 1.0 },
    uWaterA: { value: 1.0 },
    uWaterB: { value: 0.0 },
    uResolution: { value: new THREE.Vector2(initialWidth * pixelRatio, initialHeight * pixelRatio) },
    uImageAspect: { value: 16 / 9 },
    uPointer: { value: new THREE.Vector2(0, 0) },
    uTime: { value: 0 },
  };

  const quadGeo = new THREE.PlaneGeometry(2, 2);
  const shaderMat = new THREE.ShaderMaterial({
    vertexShader: VERTEX_SHADER,
    fragmentShader: FRAGMENT_SHADER,
    uniforms,
    depthTest: false,
    depthWrite: false,
  });
  const quad = new THREE.Mesh(quadGeo, shaderMat);
  scene.add(quad);

  // Subtle floating warm golden evening dust motes layered over the architectural plate
  const moteCount = 95;
  const moteGeo = new THREE.BufferGeometry();
  const motePos = new Float32Array(moteCount * 3);
  for (let i = 0; i < moteCount; i++) {
    motePos[i * 3] = Math.sin(i * 17.31) * 0.95;
    motePos[i * 3 + 1] = Math.cos(i * 9.73) * 0.85;
    motePos[i * 3 + 2] = 0.2;
  }
  moteGeo.setAttribute('position', new THREE.BufferAttribute(motePos, 3));
  const glowTex = createGlowTexture();
  const moteMat = new THREE.PointsMaterial({
    size: 10 * pixelRatio,
    sizeAttenuation: false,
    map: glowTex,
    color: '#ffd694',
    transparent: true,
    opacity: 0.36,
    blending: THREE.AdditiveBlending,
    depthTest: false,
    depthWrite: false,
  });
  const motes = new THREE.Points(moteGeo, moteMat);
  scene.add(motes);

  let currentProgress = 0;
  let pointerX = 0;
  let pointerY = 0;

  const updateUniforms = (elapsedSeconds: number) => {
    const p = THREE.MathUtils.clamp(currentProgress, 0, 1);

    let seg = 0;
    for (let i = 0; i < ANCHORS.length - 1; i++) {
      if (p >= ANCHORS[i]) seg = i;
    }
    const startA = ANCHORS[seg];
    const endA = ANCHORS[seg + 1];
    const localS = THREE.MathUtils.clamp((p - startA) / Math.max(0.001, endA - startA), 0, 1);
    const easedS = localS * localS * (3 - 2 * localS);

    const texA = textures[seg] === fallbackTex ? textures[0] : textures[seg];
    const texB = textures[seg + 1] === fallbackTex ? texA : textures[seg + 1];

    uniforms.uTexA.value = texA;
    uniforms.uTexB.value = texB;
    uniforms.uBlend.value = textures[seg + 1] === fallbackTex ? 0.0 : easedS;
    // Gentle forward dolly push into each architectural portal without blurry over-zoom
    uniforms.uZoomA.value = 1.0 + easedS * 0.36;
    uniforms.uZoomB.value = 0.88 + easedS * 0.12;
    uniforms.uWaterA.value = WATER_MASK[seg];
    uniforms.uWaterB.value = WATER_MASK[seg + 1];
    uniforms.uPointer.value.set(pointerX, pointerY);
    uniforms.uTime.value = elapsedSeconds;

    motes.position.x = Math.sin(elapsedSeconds * 0.18) * 0.015 + pointerX * 0.012;
    motes.position.y = Math.cos(elapsedSeconds * 0.22) * 0.018 + pointerY * 0.01;
  };

  return {
    setProgress: (progress: number, px = 0, py = 0) => {
      currentProgress = progress;
      pointerX = px;
      pointerY = py;
    },
    resize: (width: number, height: number) => {
      const safeW = Math.max(1, width);
      const safeH = Math.max(1, height);
      renderer.setSize(safeW, safeH, false);
      uniforms.uResolution.value.set(safeW * pixelRatio, safeH * pixelRatio);
    },
    renderFrame: (elapsedSeconds: number) => {
      updateUniforms(elapsedSeconds);
      renderer.render(scene, orthoCam);
    },
    dispose: () => {
      disposed = true;
      textures.forEach((t) => {
        if (t !== fallbackTex) t.dispose();
      });
      fallbackTex.dispose();
      glowTex.dispose();
      quadGeo.dispose();
      shaderMat.dispose();
      moteGeo.dispose();
      moteMat.dispose();
      renderer.dispose();
    },
  };
}
