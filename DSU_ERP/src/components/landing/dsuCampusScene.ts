import * as THREE from 'three';
import { Reflector } from 'three/examples/jsm/objects/Reflector.js';
import { createArchitecturalTextures, type ProceduralTextureSet } from './proceduralTextures';

export interface CampusSceneController {
  setProgress: (progress: number, pointerX?: number, pointerY?: number) => void;
  resize: (width: number, height: number) => void;
  renderFrame: (elapsedSeconds: number) => void;
  dispose: () => void;
}

const SKY_VERTEX_SHADER = `
  varying vec3 vWorldPos;
  void main() {
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorldPos = wp.xyz;
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const SKY_FRAGMENT_SHADER = `
  varying vec3 vWorldPos;
  uniform float uSunsetMix;
  uniform vec3 uSunDir;

  void main() {
    vec3 dir = normalize(vWorldPos);
    float h = clamp(dir.y * 0.5 + 0.5, 0.0, 1.0);
    float horizon = pow(1.0 - abs(dir.y), 4.6);

    // Chapter I twilight palette (deep dusk purple-indigo matching campus-twilight.webp)
    vec3 zenithTwilight = vec3(0.065, 0.06, 0.125);
    vec3 midTwilight = vec3(0.21, 0.16, 0.27);
    vec3 horizonTwilight = vec3(0.56, 0.34, 0.25);

    // Chapter V warm golden horizon palette (soft amber sunset matching Rann Mahal video)
    vec3 zenithSunset = vec3(0.08, 0.06, 0.055);
    vec3 midSunset = vec3(0.32, 0.18, 0.11);
    vec3 horizonSunset = vec3(0.84, 0.52, 0.26);

    vec3 zenith = mix(zenithTwilight, zenithSunset, uSunsetMix);
    vec3 mid = mix(midTwilight, midSunset, uSunsetMix);
    vec3 horiz = mix(horizonTwilight, horizonSunset, uSunsetMix);

    float upFactor = smoothstep(0.46, 0.88, h);
    vec3 col = mix(mid, zenith, upFactor);
    col = mix(col, horiz, horizon * (0.65 + 0.35 * uSunsetMix));

    // Soft atmospheric solar glow (restrained so it never blows out into harsh yellow)
    float sunDot = max(dot(dir, normalize(uSunDir)), 0.0);
    float sunHalo = pow(sunDot, 5.5) * (0.28 + 0.45 * uSunsetMix);
    float sunCore = pow(sunDot, 72.0) * (0.12 + 0.52 * uSunsetMix);
    col += vec3(0.95, 0.62, 0.30) * sunHalo;
    col += vec3(1.0, 0.86, 0.62) * sunCore;

    gl_FragColor = vec4(col, 1.0);
  }
`;

function createPedimentGeometry(width: number, height: number, depth: number): THREE.ExtrudeGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(-width / 2, 0);
  shape.lineTo(width / 2, 0);
  shape.lineTo(0, height);
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: true,
    bevelThickness: 0.12,
    bevelSize: 0.1,
    bevelSegments: 2,
  });
  geo.translate(0, 0, -depth / 2);
  return geo;
}

function createArchFrameGeometry(
  totalW: number,
  totalH: number,
  openW: number,
  springY: number,
  archRadius: number,
  depth: number,
): THREE.ExtrudeGeometry {
  const outer = new THREE.Shape();
  outer.moveTo(-totalW / 2, 0);
  outer.lineTo(totalW / 2, 0);
  outer.lineTo(totalW / 2, totalH);
  outer.lineTo(-totalW / 2, totalH);
  outer.closePath();

  const hole = new THREE.Path();
  const halfOpen = openW / 2;
  hole.moveTo(-halfOpen, 0);
  hole.lineTo(halfOpen, 0);
  hole.lineTo(halfOpen, springY);
  hole.absarc(0, springY, archRadius, 0, Math.PI, false);
  hole.lineTo(-halfOpen, 0);
  outer.holes.push(hole);

  const geo = new THREE.ExtrudeGeometry(outer, {
    depth,
    bevelEnabled: true,
    bevelThickness: 0.08,
    bevelSize: 0.06,
    bevelSegments: 2,
    curveSegments: 28,
  });
  geo.translate(0, 0, -depth / 2);
  return geo;
}

function createMultiArchWallGeometry(
  totalW: number,
  totalH: number,
  archCenters: number[],
  openW: number,
  springY: number,
  archRadius: number,
  depth: number,
): THREE.ExtrudeGeometry {
  const outer = new THREE.Shape();
  outer.moveTo(-totalW / 2, 0);
  outer.lineTo(totalW / 2, 0);
  outer.lineTo(totalW / 2, totalH);
  outer.lineTo(-totalW / 2, totalH);
  outer.closePath();

  for (const cx of archCenters) {
    const hole = new THREE.Path();
    const halfOpen = openW / 2;
    hole.moveTo(cx - halfOpen, 0);
    hole.lineTo(cx + halfOpen, 0);
    hole.lineTo(cx + halfOpen, springY);
    hole.absarc(cx, springY, archRadius, 0, Math.PI, false);
    hole.lineTo(cx - halfOpen, 0);
    outer.holes.push(hole);
  }

  const geo = new THREE.ExtrudeGeometry(outer, {
    depth,
    bevelEnabled: true,
    bevelThickness: 0.06,
    bevelSize: 0.05,
    bevelSegments: 2,
    curveSegments: 22,
  });
  geo.translate(0, 0, -depth / 2);
  return geo;
}

export function createDsuCampusScene(
  canvas: HTMLCanvasElement,
  initialWidth: number,
  initialHeight: number,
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
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.12;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  const scene = new THREE.Scene();
  const twilightFog = new THREE.Color('#18131d');
  const sunsetFog = new THREE.Color('#301f15');
  const fog = new THREE.FogExp2(twilightFog.getHex(), 0.0046);
  scene.fog = fog;

  const camera = new THREE.PerspectiveCamera(45, initialWidth / Math.max(1, initialHeight), 0.25, 650);

  // Build PMREM Environment Map so bronze, brass, glass, marble, and water catch warm specular highlights
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envScene = new THREE.Scene();
  envScene.add(new THREE.HemisphereLight('#ffb86b', '#2b1e1a', 2.4));
  const envBox = new THREE.Mesh(
    new THREE.SphereGeometry(20, 16, 12),
    new THREE.MeshBasicMaterial({ color: '#4c3424', side: THREE.BackSide }),
  );
  envScene.add(envBox);
  const envRT = pmrem.fromScene(envScene, 0.04);
  scene.environment = envRT.texture;
  pmrem.dispose();
  envBox.geometry.dispose();
  (envBox.material as THREE.Material).dispose();

  const maxAniso = renderer.capabilities.getMaxAnisotropy();
  const tex: ProceduralTextureSet = createArchitecturalTextures(maxAniso);

  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];
  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    geometries.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    materials.push(m);
    return m;
  };

  // --- Shared PBR Materials ---
  const stoneMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#ebd9b9',
      map: tex.sandstoneMap,
      bumpMap: tex.sandstoneBump,
      bumpScale: 0.14,
      roughness: 0.78,
      metalness: 0.05,
    }),
  );

  const warmTrimMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#f5ead4',
      map: tex.sandstoneMap,
      bumpMap: tex.sandstoneBump,
      bumpScale: 0.08,
      roughness: 0.64,
      metalness: 0.06,
    }),
  );

  const columnMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#f6ede0',
      roughness: 0.52,
      metalness: 0.08,
    }),
  );

  const paverMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#d8c5a8',
      map: tex.paverMap,
      bumpMap: tex.paverBump,
      bumpScale: 0.1,
      roughness: 0.6,
      metalness: 0.08,
    }),
  );

  const darkSlateMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#2e2620',
      roughness: 0.7,
      metalness: 0.14,
    }),
  );

  const terracottaMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#a85130',
      roughness: 0.65,
      metalness: 0.08,
    }),
  );

  const bronzeMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#cfa052',
      roughness: 0.28,
      metalness: 0.85,
    }),
  );

  const ironMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#1b1714',
      roughness: 0.45,
      metalness: 0.72,
    }),
  );

  const grassMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#34472c',
      map: tex.grassMap,
      roughness: 0.94,
      metalness: 0.0,
    }),
  );

  const hedgeMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#1f331b',
      map: tex.grassMap,
      roughness: 0.88,
      metalness: 0.0,
    }),
  );

  const windowMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#ffe2b3',
      map: tex.windowAtlasMap,
      emissive: new THREE.Color('#ffad4d'),
      emissiveMap: tex.windowEmissiveMap,
      emissiveIntensity: 1.65,
      roughness: 0.16,
      metalness: 0.25,
    }),
  );

  const lanternCoreMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: '#fff0cc',
    }),
  );

  const doorMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#8e5a36',
      map: tex.teakDoorMap,
      bumpMap: tex.teakDoorBump,
      bumpScale: 0.24,
      roughness: 0.46,
      metalness: 0.22,
    }),
  );

  const glowSpriteMat = trackMat(
    new THREE.SpriteMaterial({
      map: tex.glowSpriteMap,
      color: new THREE.Color('#ffbc61'),
      transparent: true,
      opacity: 0.72,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );

  const uplightHaloMat = trackMat(
    new THREE.SpriteMaterial({
      map: tex.glowSpriteMap,
      color: new THREE.Color('#ffb34d'),
      transparent: true,
      opacity: 0.44,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      depthTest: true,
    }),
  );

  // --- Sky Dome ---
  const skyUniforms = {
    uSunsetMix: { value: 0.0 },
    uSunDir: { value: new THREE.Vector3(0.06, 0.04, -1.0).normalize() },
  };
  const skyMat = trackMat(
    new THREE.ShaderMaterial({
      vertexShader: SKY_VERTEX_SHADER,
      fragmentShader: SKY_FRAGMENT_SHADER,
      uniforms: skyUniforms,
      side: THREE.BackSide,
      depthWrite: false,
    }),
  );
  const skyDome = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(420, 44, 28)), skyMat);
  scene.add(skyDome);

  // Low, subtle distant horizon hills hugging the twilight horizon (never blocking sunset sky)
  const hillGroup = new THREE.Group();
  const hillMatFar = trackMat(new THREE.MeshStandardMaterial({ color: '#2b1d17', roughness: 1, metalness: 0 }));
  const hillMatNear = trackMat(new THREE.MeshStandardMaterial({ color: '#36241a', roughness: 1, metalness: 0 }));
  for (let i = 0; i < 22; i++) {
    const angle = (i / 22) * Math.PI * 2;
    const dist = 250 + (i % 4) * 35;
    const ridge = new THREE.Mesh(
      trackGeo(new THREE.SphereGeometry(44 + (i % 3) * 14, 20, 12, 0, Math.PI * 2, 0, Math.PI * 0.5)),
      i % 2 === 0 ? hillMatFar : hillMatNear,
    );
    ridge.position.set(Math.sin(angle) * dist, -1.5, Math.cos(angle) * dist);
    ridge.scale.set(2.8, 0.11 + (i % 3) * 0.035, 1.4);
    hillGroup.add(ridge);
  }
  scene.add(hillGroup);

  // --- Global & Facade Illumination ---
  const hemiLight = new THREE.HemisphereLight('#9482ad', '#422c1b', 1.15);
  scene.add(hemiLight);

  // Warm golden dusk key light from horizon
  const sunLight = new THREE.DirectionalLight('#ffbe73', 1.6);
  sunLight.position.set(22, 34, -110);
  sunLight.castShadow = true;
  sunLight.shadow.mapSize.set(2048, 2048);
  sunLight.shadow.camera.near = 10;
  sunLight.shadow.camera.far = 260;
  sunLight.shadow.camera.left = -85;
  sunLight.shadow.camera.right = 85;
  sunLight.shadow.camera.top = 70;
  sunLight.shadow.camera.bottom = -40;
  sunLight.shadow.bias = -0.0005;
  scene.add(sunLight);

  // Warm front architectural flood fill illuminating the front neoclassical facade & pediments
  const frontWarmFill = new THREE.DirectionalLight('#ffcf91', 1.25);
  frontWarmFill.position.set(-28, 22, 82);
  scene.add(frontWarmFill);

  // Cool twilight sky bounce from high front-right
  const twilightFill = new THREE.DirectionalLight('#6b77b5', 0.65);
  twilightFill.position.set(45, 55, 75);
  scene.add(twilightFill);

  // Helper to attach warm optical lantern fixture
  const addLantern = (
    parent: THREE.Object3D,
    x: number,
    y: number,
    z: number,
    scale = 1,
    withHalo = true,
  ) => {
    const post = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.09 * scale, 0.13 * scale, 0.55 * scale, 10)),
      bronzeMat,
    );
    post.position.set(x, y + 0.27 * scale, z);
    parent.add(post);

    const globe = new THREE.Mesh(
      trackGeo(new THREE.SphereGeometry(0.22 * scale, 14, 12)),
      lanternCoreMat,
    );
    globe.position.set(x, y + 0.66 * scale, z);
    parent.add(globe);

    if (withHalo) {
      const sprite = new THREE.Sprite(glowSpriteMat);
      sprite.position.set(x, y + 0.66 * scale, z);
      sprite.scale.set(2.9 * scale, 2.9 * scale, 1);
      parent.add(sprite);
    }
  };

  // --- Ground Plane, Approach Boulevard & Perimeter Trees ---
  const lawn = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(540, 540)), grassMat);
  lawn.rotation.x = -Math.PI / 2;
  lawn.position.y = -0.04;
  lawn.receiveShadow = true;
  scene.add(lawn);

  // Grand approach boulevard from Z=+110 to Z=+24
  const approachRoad = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(13, 0.18, 92)), paverMat);
  approachRoad.position.set(0, 0.05, 67);
  approachRoad.receiveShadow = true;
  scene.add(approachRoad);

  // Stepped sandstone entrance plinth (Z=+24 to Z=+14)
  for (let s = 0; s < 5; s++) {
    const step = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(30 - s * 1.1, 0.21, 14 - s * 1.4)),
      warmTrimMat,
    );
    step.position.set(0, 0.1 + s * 0.2, 21 - s * 0.4);
    step.receiveShadow = true;
    scene.add(step);
  }

  // Main campus podium terrace slab: TOP AT Y = 1.00m so Courtyard Water Mirror (Y = 1.05m) sits ABOVE it!
  const campusPlinth = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(136, 1.04, 114)), paverMat);
  campusPlinth.position.set(0, 0.48, -36);
  campusPlinth.receiveShadow = true;
  scene.add(campusPlinth);

  // Perimeter wrought-iron railing, lampposts & dusk foliage clusters (matches campus-twilight.webp)
  const fenceGroup = new THREE.Group();
  const railGeo = trackGeo(new THREE.BoxGeometry(120, 0.12, 0.12));
  const railLeft = new THREE.Mesh(railGeo, ironMat);
  railLeft.position.set(-66, 1.15, 42);
  fenceGroup.add(railLeft);
  const railRight = new THREE.Mesh(railGeo, ironMat);
  railRight.position.set(66, 1.15, 42);
  fenceGroup.add(railRight);

  for (const z of [86, 74, 62, 50, 38, 28]) {
    for (const side of [-1, 1]) {
      const lampPost = new THREE.Mesh(
        trackGeo(new THREE.CylinderGeometry(0.11, 0.16, 3.2, 10)),
        ironMat,
      );
      lampPost.position.set(side * 7.2, 1.6, z);
      fenceGroup.add(lampPost);
      addLantern(fenceGroup, side * 7.2, 2.9, z, 1.15, true);
    }
  }
  // Campus flanking twilight trees along left & right lawn
  for (let t = 0; t < 16; t++) {
    const side = t % 2 === 0 ? -1 : 1;
    const tx = side * (62 + (t % 5) * 9);
    const tz = 30 - (t % 7) * 9;
    const canopy = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(3.8 + (t % 3) * 1.4, 10, 8)), hedgeMat);
    canopy.position.set(tx, 5.2, tz);
    canopy.scale.set(1.1, 1.35, 1.1);
    fenceGroup.add(canopy);
  }
  scene.add(fenceGroup);

  // --- Shared Instanced Arrays for Facade Details (Windows, Columns, Bases, Capitals, Pediments) ---
  const windowTransforms: THREE.Matrix4[] = [];
  const columnTransforms: THREE.Matrix4[] = [];
  const colCapTransforms: THREE.Matrix4[] = [];
  const pedimentTransforms: { x: number; y: number; z: number; rotY: number; scale: number }[] = [];
  const uplightPositions: THREE.Vector3[] = [];
  const dummy = new THREE.Object3D();

  const registerWindow = (x: number, y: number, z: number, rotY = 0, w = 1.68, h = 2.55) => {
    dummy.position.set(x, y, z);
    dummy.rotation.set(0, rotY, 0);
    dummy.scale.set(w, h, 1);
    dummy.updateMatrix();
    windowTransforms.push(dummy.matrix.clone());
  };

  const registerColumn = (x: number, yBottom: number, z: number, height: number, radius = 0.42) => {
    dummy.position.set(x, yBottom + height / 2, z);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(radius, height, radius);
    dummy.updateMatrix();
    columnTransforms.push(dummy.matrix.clone());

    // Plinth base & classical Corinthian capital block
    dummy.position.set(x, yBottom + 0.25, z);
    dummy.scale.set(radius * 2.7, 0.5, radius * 2.7);
    dummy.updateMatrix();
    colCapTransforms.push(dummy.matrix.clone());

    dummy.position.set(x, yBottom + height - 0.22, z);
    dummy.scale.set(radius * 2.85, 0.46, radius * 2.85);
    dummy.updateMatrix();
    colCapTransforms.push(dummy.matrix.clone());
  };

  // --- Helper: Build a Multi-Story Neoclassical Wing ---
  const buildNeoclassicalWing = (
    centerX: number,
    centerZ: number,
    rotY: number,
    bays: number,
    bayW: number,
    stories: number,
    depth: number,
    yBase = 1.0,
  ) => {
    const wing = new THREE.Group();
    wing.position.set(centerX, yBase, centerZ);
    wing.rotation.y = rotY;

    const totalW = bays * bayW;
    const storyH = 4.2;
    const totalH = stories * storyH;

    // Main masonry mass
    const body = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(totalW, totalH, depth)), stoneMat);
    body.position.set(0, totalH / 2, 0);
    body.castShadow = true;
    body.receiveShadow = true;
    wing.add(body);

    // Intermediate string-course horizontal moldings between floors
    for (let st = 1; st < stories; st++) {
      const belt = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(totalW + 0.3, 0.28, depth + 0.3)),
        warmTrimMat,
      );
      belt.position.set(0, st * storyH, 0);
      wing.add(belt);
    }

    // Cornice bands & roof parapet
    const cornice = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(totalW + 0.95, 0.78, depth + 0.95)),
      warmTrimMat,
    );
    cornice.position.set(0, totalH + 0.35, 0);
    wing.add(cornice);

    const parapet = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(totalW + 0.4, 1.1, depth + 0.4)),
      stoneMat,
    );
    parapet.position.set(0, totalH + 1.25, 0);
    wing.add(parapet);

    const roof = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(totalW - 0.6, 0.4, depth - 0.6)),
      darkSlateMat,
    );
    roof.position.set(0, totalH + 0.9, 0);
    wing.add(roof);

    // Register world transforms for pilasters, golden uplights & illuminated windows
    wing.updateMatrixWorld(true);
    const localPos = new THREE.Vector3();
    for (let b = 0; b <= bays; b++) {
      const lx = -totalW / 2 + b * bayW;
      localPos.set(lx, 0, depth / 2 + 0.22).applyMatrix4(wing.matrixWorld);
      registerColumn(localPos.x, localPos.y, localPos.z, totalH - 0.1, 0.38);

      // Architectural golden uplight halo washing upward along every pilaster
      uplightPositions.push(new THREE.Vector3(localPos.x, localPos.y + 3.2, localPos.z + 0.3));

      if (b < bays) {
        const bx = lx + bayW / 2;
        for (let st = 0; st < stories; st++) {
          const ly = st * storyH + 2.15;
          localPos.set(bx, ly, depth / 2 + 0.08).applyMatrix4(wing.matrixWorld);
          registerWindow(localPos.x, localPos.y, localPos.z, rotY, 1.68, 2.5);
        }
        // Upper window pediment every 2 bays
        if (b % 2 === 1) {
          localPos.set(bx, totalH - 0.2, depth / 2 + 0.25).applyMatrix4(wing.matrixWorld);
          pedimentTransforms.push({ x: localPos.x, y: localPos.y, z: localPos.z, rotY, scale: 0.38 });
        }
      }
    }

    scene.add(wing);
  };

  // --- 1. MAIN FRONT FACADE (Z = +16.5) ---
  buildNeoclassicalWing(-35.5, 16.5, 0, 12, 3.8, 4, 9.5);
  buildNeoclassicalWing(35.5, 16.5, 0, 12, 3.8, 4, 9.5);
  buildNeoclassicalWing(-61.5, 15.2, 0, 2, 4.2, 4, 11.5);
  buildNeoclassicalWing(61.5, 15.2, 0, 2, 4.2, 4, 11.5);

  // --- 2. CENTRAL GRAND PORTICO PAVILION (Open Archway & Carved Teak Doors) ---
  const porticoGroup = new THREE.Group();
  porticoGroup.position.set(0, 1.0, 16.5);

  const portalArchGeo = trackGeo(createArchFrameGeometry(25.4, 10.8, 6.4, 5.2, 3.2, 7.6));
  const portalBase = new THREE.Mesh(portalArchGeo, stoneMat);
  portalBase.castShadow = true;
  portalBase.receiveShadow = true;
  porticoGroup.add(portalBase);

  const upperPavilion = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(24.6, 12.2, 8.2)), stoneMat);
  upperPavilion.position.set(0, 16.9, 0);
  upperPavilion.castShadow = true;
  upperPavilion.receiveShadow = true;
  porticoGroup.add(upperPavilion);

  // Molded cornice under top pediment
  const upperCornice = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(25.4, 0.85, 9.0)), warmTrimMat);
  upperCornice.position.set(0, 22.9, 0);
  porticoGroup.add(upperCornice);

  // Crowned Top Triangular Pediment (5th-story crest)
  const upperPediment = new THREE.Mesh(trackGeo(createPedimentGeometry(23.5, 4.4, 8.8)), warmTrimMat);
  upperPediment.position.set(0, 23.3, 0);
  upperPediment.castShadow = true;
  porticoGroup.add(upperPediment);

  // Projecting Front Monumental Portico Porch (Z = +5.1)
  const lowerPediment = new THREE.Mesh(trackGeo(createPedimentGeometry(17.2, 3.4, 4.6)), warmTrimMat);
  lowerPediment.position.set(0, 10.8, 5.1);
  lowerPediment.castShadow = true;
  porticoGroup.add(lowerPediment);

  const entablature = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(17.8, 0.95, 5.0)), warmTrimMat);
  entablature.position.set(0, 10.35, 5.1);
  porticoGroup.add(entablature);

  // Colossal Paired Portico Columns supporting the pediment
  for (const cx of [-7.2, -5.0, 5.0, 7.2]) {
    registerColumn(cx, 1.0, 16.5 + 6.7, 9.2, 0.56);
    uplightPositions.push(new THREE.Vector3(cx, 3.4, 16.5 + 7.4));
  }
  // Upper Pavilion pilasters
  for (const cx of [-9.5, -5.6, -1.9, 1.9, 5.6, 9.5]) {
    registerColumn(cx, 11.8, 16.5 + 4.2, 11.1, 0.36);
  }

  // Side recessed arches & illuminated oculus rosettes on Central Portico
  for (const sx of [-8.8, 8.8]) {
    const oculus = new THREE.Mesh(trackGeo(new THREE.RingGeometry(0.68, 0.98, 24)), warmTrimMat);
    oculus.position.set(sx, 7.6, 3.88);
    porticoGroup.add(oculus);

    const oculusGlass = new THREE.Mesh(trackGeo(new THREE.CircleGeometry(0.68, 24)), windowMat);
    oculusGlass.position.set(sx, 7.6, 3.85);
    porticoGroup.add(oculusGlass);
  }
  for (const wy of [13.5, 17.6, 20.8]) {
    for (const wx of [-7.5, -3.8, 0, 3.8, 7.5]) {
      registerWindow(wx, 1.0 + wy, 16.5 + 4.18, 0, 1.72, 2.45);
    }
  }
  // Pediment bronze emblem crest (catches warm gold specular via scene.environment!)
  const crest = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(1.15, 1.15, 0.32, 28)), bronzeMat);
  crest.rotation.x = Math.PI / 2;
  crest.position.set(0, 12.25, 7.38);
  porticoGroup.add(crest);

  // Warm upward pediment wash lights
  const upperPedLight = new THREE.PointLight('#ffbb66', 42, 34, 1.5);
  upperPedLight.position.set(0, 22.8, 16.5 + 6.8);
  scene.add(upperPedLight);
  const lowerPedLight = new THREE.PointLight('#ffbe6b', 36, 26, 1.5);
  lowerPedLight.position.set(0, 10.6, 16.5 + 9.2);
  scene.add(lowerPedLight);

  // --- ANIMATED CARVED TEAK & BRONZE DOUBLE DOORS ---
  const doorHeight = 7.4;
  const doorWidth = 3.16;
  const doorThickness = 0.28;

  const leftDoorPivot = new THREE.Group();
  leftDoorPivot.position.set(-3.16, 1.0, 17.2);
  const leftLeaf = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(doorWidth, doorHeight, doorThickness)),
    doorMat,
  );
  leftLeaf.position.set(doorWidth / 2, doorHeight / 2, 0);
  leftLeaf.castShadow = true;
  leftDoorPivot.add(leftLeaf);

  const leftRing = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(0.22, 0.045, 12, 24)), bronzeMat);
  leftRing.position.set(doorWidth - 0.45, 2.3, 0.19);
  leftDoorPivot.add(leftRing);
  scene.add(leftDoorPivot);

  const rightDoorPivot = new THREE.Group();
  rightDoorPivot.position.set(3.16, 1.0, 17.2);
  const rightLeaf = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(doorWidth, doorHeight, doorThickness)),
    doorMat,
  );
  rightLeaf.position.set(-doorWidth / 2, doorHeight / 2, 0);
  rightLeaf.castShadow = true;
  rightDoorPivot.add(rightLeaf);

  const rightRing = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(0.22, 0.045, 12, 24)), bronzeMat);
  rightRing.position.set(-doorWidth + 0.45, 2.3, 0.19);
  rightDoorPivot.add(rightRing);
  scene.add(rightDoorPivot);

  addLantern(scene, -4.1, 3.5, 20.5, 1.1, true);
  addLantern(scene, 4.1, 3.5, 20.5, 1.1, true);
  const gateLight = new THREE.PointLight('#ffbd6b', 38, 32, 1.5);
  gateLight.position.set(0, 6.4, 21.8);
  scene.add(gateLight);
  const doorwayInteriorLight = new THREE.PointLight('#ffba62', 26, 20, 1.5);
  doorwayInteriorLight.position.set(0, 5.2, 15.2);
  scene.add(doorwayInteriorLight);

  scene.add(porticoGroup);

  // --- 3. SYMMETRICAL INNER COURTYARD & TWIN SPIRE CLOCK TOWERS ---
  buildNeoclassicalWing(-27.5, -14, Math.PI / 2 - 0.12, 10, 4.2, 4, 8.2);
  buildNeoclassicalWing(27.5, -14, -Math.PI / 2 + 0.12, 10, 4.2, 4, 8.2);

  // Twin Terracotta-Spired Clock Towers at far courtyard corners
  for (const side of [-1, 1]) {
    const tower = new THREE.Group();
    tower.position.set(side * 20.5, 1.0, -39.5);

    const shaft = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(6.8, 22.5, 6.8)), stoneMat);
    shaft.position.y = 11.25;
    shaft.castShadow = true;
    tower.add(shaft);

    const towerCornice = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(7.6, 0.9, 7.6)), warmTrimMat);
    towerCornice.position.y = 22.5;
    tower.add(towerCornice);

    const dial = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(1.5, 1.5, 0.25, 24)), windowMat);
    dial.rotation.x = Math.PI / 2;
    dial.position.set(0, 19.6, 3.45);
    tower.add(dial);

    const spire = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(4.6, 8.2, 4)), terracottaMat);
    spire.rotation.y = Math.PI / 4;
    spire.position.y = 27.1;
    spire.castShadow = true;
    tower.add(spire);

    const finial = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.45, 12, 10)), bronzeMat);
    finial.position.y = 31.3;
    tower.add(finial);

    scene.add(tower);
  }

  // Real-Time Planar Reflecting Water Pool (above campusPlinth Y=1.00!)
  const poolW = 14.4;
  const poolLen = 37;
  const poolCenterZ = -15.5;

  const reflectorRes = Math.min(Math.round(initialWidth * pixelRatio * 0.65), 1280);
  const waterMirror = new Reflector(trackGeo(new THREE.PlaneGeometry(poolW, poolLen)), {
    clipBias: 0.003,
    textureWidth: reflectorRes,
    textureHeight: reflectorRes,
    color: 0x526473,
  });
  waterMirror.rotation.x = -Math.PI / 2;
  waterMirror.position.set(0, 1.05, poolCenterZ);
  scene.add(waterMirror);

  // Rippled translucent water skin over mirror
  const waterSurfaceMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#1b2c36',
      normalMap: tex.waterNormalMap,
      normalScale: new THREE.Vector2(0.14, 0.14),
      roughness: 0.06,
      metalness: 0.65,
      transparent: true,
      opacity: 0.28,
    }),
  );
  const waterSurface = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(poolW, poolLen)), waterSurfaceMat);
  waterSurface.rotation.x = -Math.PI / 2;
  waterSurface.position.set(0, 1.08, poolCenterZ);
  scene.add(waterSurface);

  // Carved stone pool coping rim
  const rimLRGeo = trackGeo(new THREE.BoxGeometry(0.65, 0.36, poolLen + 1.2));
  const rimFBGeo = trackGeo(new THREE.BoxGeometry(poolW + 1.3, 0.36, 0.65));
  for (const side of [-1, 1]) {
    const rim = new THREE.Mesh(rimLRGeo, warmTrimMat);
    rim.position.set(side * (poolW / 2 + 0.32), 1.18, poolCenterZ);
    scene.add(rim);
  }
  for (const endZ of [poolCenterZ + poolLen / 2 + 0.32, poolCenterZ - poolLen / 2 - 0.32]) {
    const rim = new THREE.Mesh(rimFBGeo, warmTrimMat);
    rim.position.set(0, 1.18, endZ);
    scene.add(rim);
  }

  // Central Illuminated Sandstone Fountain Basin (X=0, Z=-15.5)
  const fountainBase = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(2.1, 2.4, 0.55, 24)), warmTrimMat);
  fountainBase.position.set(0, 1.25, poolCenterZ);
  scene.add(fountainBase);
  const fountainBowl = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(1.55, 0.7, 0.5, 24)), stoneMat);
  fountainBowl.position.set(0, 1.72, poolCenterZ);
  scene.add(fountainBowl);
  const fountainFlame = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.28, 12, 10)), lanternCoreMat);
  fountainFlame.position.set(0, 2.02, poolCenterZ);
  scene.add(fountainFlame);
  const fountainSprite = new THREE.Sprite(glowSpriteMat);
  fountainSprite.position.set(0, 2.15, poolCenterZ);
  fountainSprite.scale.set(4.5, 4.5, 1);
  scene.add(fountainSprite);

  // Manicured Geometric Hedges & Poolside Brass Lanterns
  const hedgeGeo = trackGeo(new THREE.BoxGeometry(3.8, 0.85, 5.2));
  for (let z = 1.5; z >= -32; z -= 6.7) {
    for (const side of [-1, 1]) {
      const hedge = new THREE.Mesh(hedgeGeo, hedgeMat);
      hedge.position.set(side * 12.8, 1.44, z);
      hedge.castShadow = true;
      hedge.receiveShadow = true;
      scene.add(hedge);

      addLantern(scene, side * 8.4, 1.12, z, 0.92, true);
    }
  }

  const courtyardLight = new THREE.PointLight('#ffbd6b', 55, 65, 1.35);
  courtyardLight.position.set(0, 12.5, -16);
  scene.add(courtyardLight);

  // --- 4. THE GRAND COLONNADE HALL (Z = -44 to -72) ---
  // Grand 3-arch colonnade entry facade at Z = -44 (central 8.8m portal flanked by 4.6m arches, matches video 00:06!)
  const colonnadeEntryArch = new THREE.Mesh(
    trackGeo(createMultiArchWallGeometry(34, 12.6, [-10.5, 0, 10.5], 6.4, 5.8, 3.2, 2.2)),
    stoneMat,
  );
  colonnadeEntryArch.position.set(0, 1.0, -44);
  colonnadeEntryArch.castShadow = true;
  scene.add(colonnadeEntryArch);

  // Upper cornice & classical balustrade across the colonnade courtyard facade
  const colFacadeCornice = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(35, 0.9, 2.8)), warmTrimMat);
  colFacadeCornice.position.set(0, 13.7, -44);
  scene.add(colFacadeCornice);
  for (const cx of [-14.2, -6.4, -4.4, 4.4, 6.4, 14.2]) {
    registerColumn(cx, 1.0, -42.6, 12.3, 0.44);
    uplightPositions.push(new THREE.Vector3(cx, 2.4, -42.2));
  }

  const colonnadeExitArch = new THREE.Mesh(
    trackGeo(createMultiArchWallGeometry(34, 12.6, [-10.5, 0, 10.5], 6.8, 6.0, 3.4, 2.0)),
    stoneMat,
  );
  colonnadeExitArch.position.set(0, 1.0, -72);
  colonnadeExitArch.castShadow = true;
  scene.add(colonnadeExitArch);

  const colonnadeRoof = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(34, 1.4, 30)), stoneMat);
  colonnadeRoof.position.set(0, 14.0, -58);
  colonnadeRoof.castShadow = true;
  scene.add(colonnadeRoof);

  for (const side of [-1, 1]) {
    const sideWall = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.6, 12.6, 28)), stoneMat);
    sideWall.position.set(side * 15.2, 7.3, -58);
    scene.add(sideWall);
    // Illuminated arched windows & wall sconces along colonnade gallery walls
    for (const wz of [-49.5, -55.0, -60.5, -66.0]) {
      registerWindow(side * 14.2, 6.2, wz, side > 0 ? -Math.PI / 2 : Math.PI / 2, 2.6, 4.4);
      addLantern(scene, side * 13.6, 4.2, wz, 0.78, true);
    }
  }

  // Double row of monumental fluted colonnade pillars + hanging brass pendant lanterns
  for (let z = -47; z >= -69; z -= 5.5) {
    for (const cx of [-6.0, -10.8, 6.0, 10.8]) {
      registerColumn(cx, 1.0, z, 12.1, 0.5);
      // Place halo slightly inward toward center aisle so it never clips cylinder shaft
      uplightPositions.push(new THREE.Vector3(cx - Math.sign(cx) * 0.62, 2.3, z));
    }
    const beam = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(30, 0.85, 0.85)), warmTrimMat);
    beam.position.set(0, 13.0, z);
    scene.add(beam);

    if (z === -47 || z === -58 || z === -69) {
      const chain = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.035, 0.035, 3.6, 8)), bronzeMat);
      chain.position.set(0, 11.2, z);
      scene.add(chain);
      addLantern(scene, 0, 8.7, z, 1.25, true);
    }
  }

  const colonnadeLight = new THREE.PointLight('#ffbd6b', 48, 48, 1.35);
  colonnadeLight.position.set(0, 9.6, -58);
  scene.add(colonnadeLight);

  // --- 5. SUNSET TERRACE & HORIZON OVERLOOK (Z = -72 to -90) ---
  const terraceBalustrade = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(36, 0.35, 0.65)), warmTrimMat);
  terraceBalustrade.position.set(0, 1.9, -88);
  scene.add(terraceBalustrade);
  for (let bx = -16; bx <= 16; bx += 2.0) {
    const baluster = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.13, 0.17, 0.85, 8)), warmTrimMat);
    baluster.position.set(bx, 1.4, -88);
    scene.add(baluster);
  }
  for (const lx of [-10.5, -4.5, 4.5, 10.5]) {
    addLantern(scene, lx, 1.0, -86.5, 0.95, true);
  }
  const bench = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(4.8, 0.65, 1.4)), darkSlateMat);
  bench.position.set(0, 1.35, -83.8);
  scene.add(bench);

  // --- Instantiate All Batched Meshes (Columns, Capitals/Bases, Windows, Pediments, Uplights) ---
  const colGeo = trackGeo(new THREE.CylinderGeometry(0.88, 1.0, 1.0, 16));
  const colInst = new THREE.InstancedMesh(colGeo, columnMat, columnTransforms.length);
  colInst.castShadow = true;
  colInst.receiveShadow = true;
  columnTransforms.forEach((m, idx) => colInst.setMatrixAt(idx, m));
  colInst.instanceMatrix.needsUpdate = true;
  scene.add(colInst);

  const capGeo = trackGeo(new THREE.BoxGeometry(1, 1, 1));
  const capInst = new THREE.InstancedMesh(capGeo, warmTrimMat, colCapTransforms.length);
  colCapTransforms.forEach((m, idx) => capInst.setMatrixAt(idx, m));
  capInst.instanceMatrix.needsUpdate = true;
  scene.add(capInst);

  const winGeo = trackGeo(new THREE.PlaneGeometry(1, 1));
  const winInst = new THREE.InstancedMesh(winGeo, windowMat, windowTransforms.length);
  windowTransforms.forEach((m, idx) => winInst.setMatrixAt(idx, m));
  winInst.instanceMatrix.needsUpdate = true;
  scene.add(winInst);

  if (pedimentTransforms.length > 0) {
    const pedGeo = trackGeo(createPedimentGeometry(6.8, 1.9, 0.9));
    const pedInst = new THREE.InstancedMesh(pedGeo, warmTrimMat, pedimentTransforms.length);
    pedimentTransforms.forEach((p, idx) => {
      dummy.position.set(p.x, p.y, p.z);
      dummy.rotation.set(0, p.rotY, 0);
      dummy.scale.set(p.scale, p.scale, p.scale);
      dummy.updateMatrix();
      pedInst.setMatrixAt(idx, dummy.matrix);
    });
    pedInst.instanceMatrix.needsUpdate = true;
    scene.add(pedInst);
  }

  uplightPositions.forEach((pos, idx) => {
    if (idx % 2 === 0) {
      const halo = new THREE.Sprite(uplightHaloMat);
      halo.position.copy(pos);
      halo.scale.set(3.8, 6.4, 1);
      scene.add(halo);
    }
  });

  // --- Floating Warm Evening Dust Motes ---
  const moteCount = 190;
  const moteGeo = trackGeo(new THREE.BufferGeometry());
  const motePositions = new Float32Array(moteCount * 3);
  for (let i = 0; i < moteCount; i++) {
    motePositions[i * 3] = Math.sin(i * 12.9898) * 22;
    motePositions[i * 3 + 1] = 1.6 + ((i * 7.23) % 14);
    motePositions[i * 3 + 2] = 36 - ((i * 19.37) % 124);
  }
  moteGeo.setAttribute('position', new THREE.BufferAttribute(motePositions, 3));
  const moteMat = trackMat(
    new THREE.PointsMaterial({
      size: 0.4,
      map: tex.glowSpriteMap,
      color: '#ffd185',
      transparent: true,
      opacity: 0.5,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );
  const motes = new THREE.Points(moteGeo, moteMat);
  scene.add(motes);

  // --- Camera Position & LookAt Splines ---
  const cameraPath = new THREE.CatmullRomCurve3(
    [
      new THREE.Vector3(-17, 17.5, 92), // 0.00: Grand twilight aerial establishing shot
      new THREE.Vector3(-4.5, 6.4, 48), // 0.16: Swooping down the boulevard
      new THREE.Vector3(0, 4.1, 27.2),  // 0.30: Approaching the Grand Portico & opening doors
      new THREE.Vector3(0, 3.8, 11.5),  // 0.44: Crossing threshold into Courtyard
      new THREE.Vector3(0, 3.85, -3.5), // 0.58: Gliding over real-time reflecting pool & fountain
      new THREE.Vector3(0, 3.55, -29.0),// 0.72: Approaching the Colonnade 3-arch portal
      new THREE.Vector3(0, 3.8, -54.0), // 0.85: Moving through illuminated Colonnade hall
      new THREE.Vector3(0, 3.65, -66.0),// 1.00: Framed by Terrace archway looking out to golden horizon
    ],
    false,
    'catmullrom',
    0.45,
  );

  const lookPath = new THREE.CatmullRomCurve3(
    [
      new THREE.Vector3(4, 9.5, 14),    // 0.00: Wide campus framing
      new THREE.Vector3(0, 6.2, 16),    // 0.16: Grand Portico focus
      new THREE.Vector3(0, 4.5, 4),     // 0.30: Through opening doors into courtyard
      new THREE.Vector3(0, 3.3, -22),   // 0.44: Water court & reflecting pool
      new THREE.Vector3(0, 4.2, -48),   // 0.58: 3-arch colonnade & clock spires
      new THREE.Vector3(0, 4.4, -68),   // 0.72: Colonnade interior chandeliers
      new THREE.Vector3(0, 4.3, -95),   // 0.85: Terrace & sunset horizon
      new THREE.Vector3(0, 4.4, -145),  // 1.00: Archway framing terrace & sunset glow
    ],
    false,
    'catmullrom',
    0.45,
  );

  const camPos = new THREE.Vector3();
  const targetPos = new THREE.Vector3();
  let currentProgress = 0;
  let currentPointerX = 0;
  let currentPointerY = 0;

  const updateCameraAndEnv = (p: number, elapsedSeconds: number) => {
    const t = THREE.MathUtils.clamp(p, 0, 1);

    cameraPath.getPointAt(t, camPos);
    lookPath.getPointAt(t, targetPos);

    camPos.x += currentPointerX * 0.65;
    camPos.y += currentPointerY * 0.35;
    targetPos.x += currentPointerX * 1.1;
    targetPos.y += currentPointerY * 0.6;

    camera.position.copy(camPos);
    camera.lookAt(targetPos);

    const fov = 45 + Math.sin(t * Math.PI) * 6.0;
    if (Math.abs(camera.fov - fov) > 0.05) {
      camera.fov = fov;
      camera.updateProjectionMatrix();
    }

    const doorT = THREE.MathUtils.smoothstep(t, 0.15, 0.36);
    const doorAngle = doorT * (Math.PI * 0.47);
    leftDoorPivot.rotation.y = doorAngle;
    rightDoorPivot.rotation.y = -doorAngle;

    const sunsetMix = THREE.MathUtils.smoothstep(t, 0.48, 0.96);
    skyUniforms.uSunsetMix.value = sunsetMix;
    fog.color.copy(twilightFog).lerp(sunsetFog, sunsetMix);
    sunLight.intensity = 1.55 + sunsetMix * 1.05;

    tex.waterNormalMap.offset.x = elapsedSeconds * 0.012;
    tex.waterNormalMap.offset.y = elapsedSeconds * 0.018;
    motes.position.y = Math.sin(elapsedSeconds * 0.45) * 0.18;
    fountainSprite.scale.setScalar(4.4 + Math.sin(elapsedSeconds * 2.2) * 0.25);
  };

  updateCameraAndEnv(0, 0);

  return {
    setProgress: (progress: number, pointerX = 0, pointerY = 0) => {
      currentProgress = progress;
      currentPointerX = pointerX;
      currentPointerY = pointerY;
    },
    resize: (width: number, height: number) => {
      const safeW = Math.max(1, width);
      const safeH = Math.max(1, height);
      renderer.setSize(safeW, safeH, false);
      camera.aspect = safeW / safeH;
      camera.updateProjectionMatrix();
    },
    renderFrame: (elapsedSeconds: number) => {
      updateCameraAndEnv(currentProgress, elapsedSeconds);
      renderer.render(scene, camera);
    },
    dispose: () => {
      waterMirror.dispose();
      envRT.dispose();
      tex.dispose();
      geometries.forEach((g) => g.dispose());
      materials.forEach((m) => m.dispose());
      renderer.dispose();
    },
  };
}
