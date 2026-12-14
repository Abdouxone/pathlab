import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { currencies, signed } from './currency.js';
import { equivalentCapital, formatDistance, stepSubPhase } from './simulationEvents.js';
import { placeSceneLabels } from './sceneLabels.js';

const PODIUM_POSITIONS = [
  new THREE.Vector3(-3.35, 0, 1.15), // EUR — left
  new THREE.Vector3(0, 0, -2.55),    // USD — upper-middle
  new THREE.Vector3(3.35, 0, 1.15),  // GBP — right
];

const DEFAULT_CAMERA = {
  position: new THREE.Vector3(0, 7.6, 15.8),
  target: new THREE.Vector3(0, 1.05, -0.25),
};

const COIN_BASE_Y = 1.76;

const CURRENCY_PALETTES = [
  { // EUR — warm satin champagne gold
    metal: 0xcab07a,
    rim: 0xd4bc88,
    collar: 0xc4a66a,
    faceBg: '#d8c59b',
    faceEdge: '#baa271',
    ink: '#5e4c28',
    highlight: '#efe3c5',
  },
  { // USD — brushed sterling silver
    metal: 0xc4ccd4,
    rim: 0xd0d7df,
    collar: 0xb6c0ca,
    faceBg: '#d5dce3',
    faceEdge: '#b7c0ca',
    ink: '#46525e',
    highlight: '#eef2f6',
  },
  { // GBP — refined architectural pewter-platinum with subtle warm slate sheen
    metal: 0xb2b7c0,
    rim: 0xbeb9b3,
    collar: 0xa69f98,
    faceBg: '#c8cdd4',
    faceEdge: '#a8aeb8',
    ink: '#434b56',
    highlight: '#e7eaee',
  },
];

const COLORS = {
  bg: 0xf3f5f8,
  idle: new THREE.Color(0xa6b3c0),
  active: new THREE.Color(0x2b6cb0),
  improved: new THREE.Color(0x1b8763),
  path: new THREE.Color(0x1b8763),
  cycle: new THREE.Color(0xc8423c),
  cycleAlert: new THREE.Color(0xc8423c),
  kept: new THREE.Color(0x7c8e9f),
  unreachable: new THREE.Color(0x98a4b0),
  selected: new THREE.Color(0x4b7499),
  shuffle: new THREE.Color(0x2b6cb0),
  white: new THREE.Color(0xffffff),
};

function createCoinTextures(currency, index) {
  const palette = CURRENCY_PALETTES[index];
  const size = 768;
  const cx = size / 2;
  const cy = size / 2;

  // Color / Albedo canvas
  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = colorCanvas.height = size;
  const ctx = colorCanvas.getContext('2d');

  const grad = ctx.createRadialGradient(cx - 90, cy - 110, 40, cx, cy, 384);
  grad.addColorStop(0, palette.highlight);
  grad.addColorStop(0.55, palette.faceBg);
  grad.addColorStop(1, palette.faceEdge);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  // Subtle brushed radial lathe lines
  ctx.strokeStyle = 'rgba(255,255,255,0.16)';
  for (let r = 240; r < 362; r += 5) {
    ctx.lineWidth = 0.8;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Outer engraved double bezel rings
  ctx.strokeStyle = 'rgba(40,46,54,0.22)';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(cx, cy, 340, 0, Math.PI * 2);
  ctx.stroke();

  ctx.strokeStyle = 'rgba(255,255,255,0.55)';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.arc(cx, cy, 333, 0, Math.PI * 2);
  ctx.stroke();

  // Micro bead ring around perimeter
  ctx.fillStyle = 'rgba(60,66,74,0.28)';
  const beads = 72;
  for (let i = 0; i < beads; i++) {
    const a = (i / beads) * Math.PI * 2;
    ctx.beginPath();
    ctx.arc(cx + Math.cos(a) * 314, cy + Math.sin(a) * 314, 3.2, 0, Math.PI * 2);
    ctx.fill();
  }

  // Subtle inner recessed ring
  ctx.strokeStyle = 'rgba(40,46,54,0.14)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(cx, cy, 272, 0, Math.PI * 2);
  ctx.stroke();

  // Subtle embossed highlight offset + dark recessed symbol
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '500 318px -apple-system, BlinkMacSystemFont, "SF Pro Display", "Segoe UI", Arial, sans-serif';
  ctx.fillStyle = 'rgba(255,255,255,0.48)';
  ctx.fillText(currency.symbol, cx - 3, cy - 19);
  ctx.fillStyle = palette.ink;
  ctx.fillText(currency.symbol, cx, cy - 16);

  ctx.font = '600 34px -apple-system, BlinkMacSystemFont, "SF Pro Text", "Segoe UI", Arial, sans-serif';
  ctx.fillStyle = palette.ink;
  ctx.fillText(currency.code, cx, 578);

  ctx.font = '500 18px -apple-system, BlinkMacSystemFont, "SF Pro Text", "Segoe UI", Arial, sans-serif';
  ctx.fillStyle = 'rgba(65,73,82,0.62)';
  ctx.fillText('P A T H L A B   ·   E X C H A N G E', cx, 186);

  const colorTexture = new THREE.CanvasTexture(colorCanvas);
  colorTexture.colorSpace = THREE.SRGBColorSpace;
  colorTexture.anisotropy = 4;

  // Height / Bump canvas for genuine 3D metallic relief under studio light
  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = bumpCanvas.height = size;
  const bctx = bumpCanvas.getContext('2d');
  bctx.fillStyle = '#787878';
  bctx.fillRect(0, 0, size, size);

  // Raised outer rim & beadwork
  bctx.strokeStyle = '#ececec';
  bctx.lineWidth = 10;
  bctx.beginPath();
  bctx.arc(cx, cy, 340, 0, Math.PI * 2);
  bctx.stroke();

  bctx.fillStyle = '#e0e0e0';
  for (let i = 0; i < beads; i++) {
    const a = (i / beads) * Math.PI * 2;
    bctx.beginPath();
    bctx.arc(cx + Math.cos(a) * 314, cy + Math.sin(a) * 314, 4, 0, Math.PI * 2);
    bctx.fill();
  }

  // Embossed central currency symbol with soft bevel edge
  bctx.textAlign = 'center';
  bctx.textBaseline = 'middle';
  bctx.shadowColor = '#ffffff';
  bctx.shadowBlur = 10;
  bctx.fillStyle = '#f5f5f5';
  bctx.font = '500 318px -apple-system, BlinkMacSystemFont, "SF Pro Display", "Segoe UI", Arial, sans-serif';
  bctx.fillText(currency.symbol, cx, cy - 16);

  bctx.shadowBlur = 4;
  bctx.font = '600 34px -apple-system, BlinkMacSystemFont, "SF Pro Text", "Segoe UI", Arial, sans-serif';
  bctx.fillText(currency.code, cx, 578);

  const bumpTexture = new THREE.CanvasTexture(bumpCanvas);
  bumpTexture.anisotropy = 4;

  return { colorTexture, bumpTexture };
}

function createSoftShadowTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 256;
  const ctx = canvas.getContext('2d');
  const grad = ctx.createRadialGradient(128, 128, 18, 128, 128, 124);
  grad.addColorStop(0, 'rgba(30, 42, 54, 0.24)');
  grad.addColorStop(0.55, 'rgba(30, 42, 54, 0.09)');
  grad.addColorStop(1, 'rgba(30, 42, 54, 0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);
  const texture = new THREE.CanvasTexture(canvas);
  return texture;
}

function createPodiumGeometry() {
  // Architectural stepped circular podium with chamfered base, shadow groove, and beveled stage
  const pts = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(1.48, 0.0),
    new THREE.Vector2(1.48, 0.11),
    new THREE.Vector2(1.42, 0.16),
    new THREE.Vector2(1.31, 0.16),
    new THREE.Vector2(1.31, 0.23),
    new THREE.Vector2(1.39, 0.27),
    new THREE.Vector2(1.39, 0.56),
    new THREE.Vector2(1.33, 0.62),
    new THREE.Vector2(1.13, 0.62),
    new THREE.Vector2(1.09, 0.595),
    new THREE.Vector2(0.0, 0.595),
  ];
  return new THREE.LatheGeometry(pts, 72);
}

function createCoinBlankGeometry() {
  // Sculpted beveled coin profile rotated around Y, then rotated into vertical X/Y plane
  const pts = [
    new THREE.Vector2(0.0, -0.072),
    new THREE.Vector2(0.80, -0.072),
    new THREE.Vector2(0.835, -0.090),
    new THREE.Vector2(0.875, -0.090),
    new THREE.Vector2(0.895, -0.068),
    new THREE.Vector2(0.895, 0.068),
    new THREE.Vector2(0.875, 0.090),
    new THREE.Vector2(0.835, 0.090),
    new THREE.Vector2(0.80, 0.072),
    new THREE.Vector2(0.0, 0.072),
  ];
  const geo = new THREE.LatheGeometry(pts, 72);
  geo.rotateX(Math.PI / 2);
  return geo;
}

function buildCurvedPath(fromPos, toPos, center, options = {}) {
  const startBase = fromPos.clone().setY(0.54);
  const endBase = toPos.clone().setY(0.54);
  const chord = endBase.clone().sub(startBase);
  const dir = chord.clone().normalize();
  const start = startBase.clone().addScaledVector(dir, 1.38);
  const end = endBase.clone().addScaledVector(dir, -1.38);

  const mid = start.clone().lerp(end, 0.5);
  // Bow outward (positive) or inward (negative) relative to triangle center, arching cleanly in 3D space
  const outward = mid.clone().sub(center).setY(0).normalize();
  const bow = options.bow ?? 0.58;
  const archHeight = options.archHeight ?? 1.36;

  const ctrl1 = start.clone().lerp(end, 0.30).addScaledVector(outward, bow * 0.85);
  ctrl1.y = archHeight;
  const ctrl2 = start.clone().lerp(end, 0.70).addScaledVector(outward, bow * 0.85);
  ctrl2.y = archHeight;

  return new THREE.CubicBezierCurve3(start, ctrl1, ctrl2, end);
}

const EDGE_SPECS = [
  { id: 'eur-usd', u: 0, v: 1, bow: 0.58, archHeight: 1.36, labelOffsetY: -14 },
  { id: 'usd-gbp', u: 1, v: 2, bow: 0.58, archHeight: 1.36, labelOffsetY: -14 },
  { id: 'gbp-eur', u: 2, v: 0, bow: 0.72, archHeight: 1.14, labelOffsetY: 32 },
  { id: 'eur-gbp', u: 0, v: 2, bow: -0.78, archHeight: 1.56, labelOffsetY: -16 },
];

function StudioScene({
  model,
  state,
  stepProgress = 1,
  stepProgressRef,
  stepSettled = true,
  stepDescriptor,
  order,
  kind,
  playing,
  shuffleToken,
  selected,
  resetSignal,
  reducedMotion,
  visible,
  highlightMode,
  previewEdges = null,
  onSelect,
}) {
  const mountRef = useRef(null);
  const labelRefs = useRef({});
  const latestRef = useRef(null);
  const [webglFailed, setWebglFailed] = useState(false);

  latestRef.current = {
    model,
    state,
    stepProgress,
    stepProgressRef,
    stepSettled,
    stepDescriptor,
    order,
    kind,
    playing,
    shuffleToken,
    selected,
    resetSignal,
    reducedMotion,
    visible,
    highlightMode,
    previewEdges,
    onSelect,
  };

  useEffect(() => {
    if (webglFailed) return;
    const container = mountRef.current;
    if (!container) return;

    let renderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: true,
        alpha: false,
        powerPreference: 'high-performance',
      });
    } catch {
      setWebglFailed(true);
      return;
    }

    const coarsePointer = window.matchMedia('(pointer: coarse)').matches;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, coarsePointer ? 1.3 : 1.75));
    renderer.setClearColor(COLORS.bg);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.12;
    container.prepend(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(COLORS.bg);
    scene.fog = new THREE.Fog(COLORS.bg, 22, 46);

    const camera = new THREE.PerspectiveCamera(36, 1, 0.1, 80);
    camera.position.copy(DEFAULT_CAMERA.position);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = !reducedMotion;
    controls.dampingFactor = 0.075;
    controls.enablePan = true;
    controls.screenSpacePanning = true;
    controls.panSpeed = 0.65;
    controls.rotateSpeed = 0.72;
    controls.zoomSpeed = 0.85;
    controls.minDistance = 6.2;
    controls.maxDistance = 23.0;
    controls.minPolarAngle = 0.22;
    controls.maxPolarAngle = 1.46;
    controls.target.copy(DEFAULT_CAMERA.target);
    controls.update();

    if (coarsePointer) {
      renderer.domElement.style.touchAction = 'pan-y pinch-zoom';
    }

    // Studio IBL environment
    const pmrem = new THREE.PMREMGenerator(renderer);
    const roomEnv = new RoomEnvironment();
    const envRT = pmrem.fromScene(roomEnv, 0.04);
    scene.environment = envRT.texture;
    roomEnv.dispose();
    pmrem.dispose();

    // Balanced gallery three-point lighting
    const hemi = new THREE.HemisphereLight(0xffffff, 0xcbd3dc, 1.35);
    scene.add(hemi);

    const keyLight = new THREE.DirectionalLight(0xfffcf5, 2.85);
    keyLight.position.set(-5.2, 11.5, 6.8);
    keyLight.castShadow = true;
    const shadowSize = coarsePointer ? 1024 : 2048;
    keyLight.shadow.mapSize.set(shadowSize, shadowSize);
    Object.assign(keyLight.shadow.camera, {
      left: -8,
      right: 8,
      top: 7,
      bottom: -7,
      near: 1,
      far: 32,
    });
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.normalBias = 0.02;
    keyLight.shadow.radius = 4;
    scene.add(keyLight);

    const fillLight = new THREE.DirectionalLight(0xd9e7f5, 1.35);
    fillLight.position.set(7.0, 6.2, -5.0);
    scene.add(fillLight);

    const rimLight = new THREE.DirectionalLight(0xf6f8fc, 0.85);
    rimLight.position.set(0.5, 5.5, -9.5);
    scene.add(rimLight);

    // Infinite soft studio floor
    const floorMat = new THREE.MeshStandardMaterial({
      color: COLORS.bg,
      roughness: 0.94,
      metalness: 0.02,
    });
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(140, 140), floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    scene.add(floor);

    // Subtle architectural floor ring connecting the three podiums softly
    const studioRing = new THREE.Mesh(
      new THREE.RingGeometry(4.35, 4.41, 96),
      new THREE.MeshBasicMaterial({
        color: 0xdce3ea,
        transparent: true,
        opacity: 0.55,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
    );
    studioRing.rotation.x = -Math.PI / 2;
    studioRing.position.set(0, 0.004, -0.08);
    scene.add(studioRing);

    const softShadowTexture = createSoftShadowTexture();
    const podiumGeometry = createPodiumGeometry();
    const coinBlankGeometry = createCoinBlankGeometry();
    const ridgeGeometry = new THREE.BoxGeometry(0.015, 0.034, 0.142);

    const interactiveMeshes = [];
    const platforms = [];

    currencies.forEach((currency, index) => {
      const pos = PODIUM_POSITIONS[index];
      const palette = CURRENCY_PALETTES[index];
      const platformGroup = new THREE.Group();
      platformGroup.position.copy(pos);
      scene.add(platformGroup);

      // Soft ambient contact shadow under podium
      const groundShadow = new THREE.Mesh(
        new THREE.CircleGeometry(1.76, 48),
        new THREE.MeshBasicMaterial({
          map: softShadowTexture,
          transparent: true,
          opacity: 0.9,
          depthWrite: false,
        }),
      );
      groundShadow.rotation.x = -Math.PI / 2;
      groundShadow.position.y = 0.005;
      platformGroup.add(groundShadow);

      // Architectural stepped podium plinth
      const podiumMat = new THREE.MeshStandardMaterial({
        color: 0xf4f6f8,
        roughness: 0.42,
        metalness: 0.06,
      });
      const podiumMesh = new THREE.Mesh(podiumGeometry, podiumMat);
      podiumMesh.castShadow = true;
      podiumMesh.receiveShadow = true;
      podiumMesh.userData.currencyIndex = index;
      platformGroup.add(podiumMesh);
      interactiveMeshes.push(podiumMesh);

      // Metallic recessed collar band on podium waist
      const collarMat = new THREE.MeshStandardMaterial({
        color: palette.collar,
        metalness: 0.85,
        roughness: 0.28,
      });
      const collarMesh = new THREE.Mesh(
        new THREE.CylinderGeometry(1.335, 1.335, 0.065, 64, 1, true),
        collarMat,
      );
      collarMesh.position.y = 0.195;
      platformGroup.add(collarMesh);

      // Brushed top inlay disc
      const inlayMat = new THREE.MeshStandardMaterial({
        color: 0xebeff3,
        metalness: 0.22,
        roughness: 0.36,
      });
      const inlayDisc = new THREE.Mesh(new THREE.CircleGeometry(1.08, 64), inlayMat);
      inlayDisc.rotation.x = -Math.PI / 2;
      inlayDisc.position.y = 0.60;
      inlayDisc.receiveShadow = true;
      platformGroup.add(inlayDisc);

      // Status halo ring embedded around top rim
      const statusRingMat = new THREE.MeshStandardMaterial({
        color: palette.rim,
        emissive: new THREE.Color(0x000000),
        emissiveIntensity: 0,
        metalness: 0.72,
        roughness: 0.26,
      });
      const statusRing = new THREE.Mesh(
        new THREE.TorusGeometry(1.22, 0.024, 16, 72),
        statusRingMat,
      );
      statusRing.rotation.x = Math.PI / 2;
      statusRing.position.y = 0.625;
      platformGroup.add(statusRing);

      // Dynamic expanding decision ripple ring (update / kept / cycle)
      const rippleMat = new THREE.MeshBasicMaterial({
        color: COLORS.improved,
        transparent: true,
        opacity: 0,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      const rippleRing = new THREE.Mesh(new THREE.RingGeometry(1.06, 1.24, 64), rippleMat);
      rippleRing.rotation.x = -Math.PI / 2;
      rippleRing.position.y = 0.638;
      rippleRing.visible = false;
      platformGroup.add(rippleRing);

      // Hover shadow cast by floating coin onto podium top
      const coinShadowMat = new THREE.MeshBasicMaterial({
        map: softShadowTexture,
        transparent: true,
        opacity: 0.42,
        depthWrite: false,
      });
      const coinShadow = new THREE.Mesh(new THREE.CircleGeometry(0.84, 36), coinShadowMat);
      coinShadow.rotation.x = -Math.PI / 2;
      coinShadow.position.y = 0.604;
      platformGroup.add(coinShadow);

      // Floating 3D dual-sided embossed coin
      const coinGroup = new THREE.Group();
      coinGroup.position.set(0, COIN_BASE_Y, 0);
      platformGroup.add(coinGroup);

      const coinMetalMat = new THREE.MeshStandardMaterial({
        color: palette.metal,
        metalness: 0.88,
        roughness: 0.24,
        emissive: new THREE.Color(0x000000),
        emissiveIntensity: 0,
      });
      const coinBlank = new THREE.Mesh(coinBlankGeometry, coinMetalMat);
      coinBlank.castShadow = true;
      coinBlank.receiveShadow = true;
      coinBlank.userData.currencyIndex = index;
      coinGroup.add(coinBlank);
      interactiveMeshes.push(coinBlank);

      const { colorTexture, bumpTexture } = createCoinTextures(currency, index);
      const faceMat = new THREE.MeshStandardMaterial({
        map: colorTexture,
        bumpMap: bumpTexture,
        bumpScale: 0.036,
        metalness: 0.72,
        roughness: 0.31,
        emissive: new THREE.Color(0x000000),
        emissiveIntensity: 0,
      });
      const faceGeo = new THREE.CircleGeometry(0.815, 72);
      const frontFace = new THREE.Mesh(faceGeo, faceMat);
      frontFace.position.z = 0.075;
      frontFace.userData.currencyIndex = index;
      coinGroup.add(frontFace);
      interactiveMeshes.push(frontFace);

      const backFace = new THREE.Mesh(faceGeo, faceMat);
      backFace.position.z = -0.075;
      backFace.rotation.y = Math.PI;
      backFace.userData.currencyIndex = index;
      coinGroup.add(backFace);
      interactiveMeshes.push(backFace);

      // 96 instanced edge reeding ridges around coin circumference
      const ridges = new THREE.InstancedMesh(ridgeGeometry, coinMetalMat, 96);
      const dummy = new THREE.Object3D();
      for (let i = 0; i < 96; i++) {
        const a = (i / 96) * Math.PI * 2;
        dummy.position.set(Math.sin(a) * 0.892, Math.cos(a) * 0.892, 0);
        dummy.rotation.set(0, 0, -a);
        dummy.updateMatrix();
        ridges.setMatrixAt(i, dummy.matrix);
      }
      ridges.instanceMatrix.needsUpdate = true;
      coinGroup.add(ridges);

      platforms.push({
        index,
        group: platformGroup,
        coinGroup,
        coinMetalMat,
        faceMat,
        statusRing,
        statusRingMat,
        baseRimColor: new THREE.Color(palette.rim),
        rippleRing,
        rippleMat,
        coinShadow,
        coinShadowMat,
        baseAngleY: index === 0 ? 0.24 : index === 2 ? -0.24 : 0,
        spinAngle: index === 0 ? 0.24 : index === 2 ? -0.24 : 0,
      });
    });

    // Centroid for bowing 3D curved paths gracefully outward
    const centroid = new THREE.Vector3(
      (PODIUM_POSITIONS[0].x + PODIUM_POSITIONS[1].x + PODIUM_POSITIONS[2].x) / 3,
      0,
      (PODIUM_POSITIONS[0].z + PODIUM_POSITIONS[1].z + PODIUM_POSITIONS[2].z) / 3,
    );

    const cometSphereGeo = new THREE.SphereGeometry(1, 18, 14);
    const ambientOrbGeo = new THREE.SphereGeometry(0.056, 14, 10);
    const upVec = new THREE.Vector3(0, 1, 0);

    const edgeConnections = EDGE_SPECS.map((spec, i) => {
      const { id, u, v, bow, archHeight, labelOffsetY } = spec;
      const curve = buildCurvedPath(PODIUM_POSITIONS[u], PODIUM_POSITIONS[v], centroid, { bow, archHeight });

      // Subtle architectural guide rail underneath
      const railGeo = new THREE.TubeGeometry(curve, 56, 0.022, 10, false);
      const railMat = new THREE.MeshStandardMaterial({
        color: 0xd0d8e0,
        roughness: 0.55,
        metalness: 0.35,
        transparent: true,
        opacity: 1,
      });
      const rail = new THREE.Mesh(railGeo, railMat);
      rail.position.y = -0.055;
      scene.add(rail);

      // Primary 3D curved path tube
      const tubeGeo = new THREE.TubeGeometry(curve, 64, 0.044, 14, false);
      const tubeMat = new THREE.MeshStandardMaterial({
        color: COLORS.idle.clone(),
        emissive: new THREE.Color(0x000000),
        emissiveIntensity: 0,
        roughness: 0.34,
        metalness: 0.48,
        transparent: true,
        opacity: 1,
      });
      const tube = new THREE.Mesh(tubeGeo, tubeMat);
      tube.castShadow = true;
      scene.add(tube);

      // Sculpted directional 3D arrowhead along tangent near destination podium
      const arrowGroup = new THREE.Group();
      const coneGeo = new THREE.ConeGeometry(0.118, 0.29, 22);
      const arrowMat = new THREE.MeshStandardMaterial({
        color: COLORS.idle.clone(),
        emissive: new THREE.Color(0x000000),
        emissiveIntensity: 0,
        roughness: 0.30,
        metalness: 0.52,
        transparent: true,
        opacity: 1,
      });
      const cone = new THREE.Mesh(coneGeo, arrowMat);
      arrowGroup.add(cone);
      const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.068, 0.04, 16), arrowMat);
      collar.position.y = -0.145;
      arrowGroup.add(collar);

      const arrowT = 0.87;
      arrowGroup.position.copy(curve.getPoint(arrowT));
      arrowGroup.quaternion.setFromUnitVectors(upVec, curve.getTangent(arrowT).normalize());
      scene.add(arrowGroup);

      // Relaxation particle comet (head + 6 fading trail spheres)
      const cometNodes = Array.from({ length: 7 }, (_, k) => {
        const radius = k === 0 ? 0.105 : 0.088 * Math.pow(0.79, k);
        const mat = new THREE.MeshStandardMaterial({
          color: COLORS.active.clone(),
          emissive: COLORS.active.clone(),
          emissiveIntensity: k === 0 ? 0.65 : 0.42,
          roughness: 0.22,
          metalness: 0.25,
          transparent: true,
          opacity: k === 0 ? 1 : Math.max(0.15, 0.85 - k * 0.12),
        });
        const mesh = new THREE.Mesh(cometSphereGeo, mat);
        mesh.scale.setScalar(radius);
        mesh.visible = false;
        scene.add(mesh);
        return { mesh, mat, radius, lag: k * 0.036 };
      });

      // Continuous directional wave orbs (for shortest-path tree & negative-cycle loop)
      const flowOrbs = Array.from({ length: 3 }, () => {
        const mat = new THREE.MeshStandardMaterial({
          color: COLORS.cycle.clone(),
          emissive: COLORS.cycle.clone(),
          emissiveIntensity: 0.55,
          roughness: 0.2,
          metalness: 0.2,
          transparent: true,
          opacity: 0.9,
        });
        const mesh = new THREE.Mesh(ambientOrbGeo, mat);
        mesh.visible = false;
        scene.add(mesh);
        return { mesh, mat };
      });

      const labelPoint = curve.getPoint(0.5);
      labelPoint.y += id === 'eur-gbp' ? 0.28 : 0.52;

      return {
        index: i,
        id,
        u,
        v,
        labelOffsetY,
        curve,
        rail,
        railMat,
        tube,
        tubeMat,
        arrowGroup,
        arrowMat,
        cometNodes,
        flowOrbs,
        labelPoint,
      };
    });

    // Camera transition state
    let width = 1;
    let height = 1;
    let cameraGoalPos = null;
    let cameraGoalTarget = null;
    let prevSelected = latestRef.current.selected;
    let prevResetSignal = latestRef.current.resetSignal;
    let prevShuffleToken = latestRef.current.shuffleToken;
    let shuffleStartMs = -10000;
    let needsRender = true;

    const computeCameraGoalForSelection = sel => {
      if (sel >= 0 && sel < 3) {
        const p = PODIUM_POSITIONS[sel];
        const radial = p.clone().setY(0).normalize();
        if (radial.lengthSq() < 0.01) radial.set(0, 0, 1);
        const target = new THREE.Vector3(p.x * 0.82, 1.35, p.z * 0.82);
        const pos = new THREE.Vector3(
          p.x + (sel === 0 ? -0.9 : sel === 2 ? 0.9 : 0),
          4.4,
          p.z + (sel === 1 ? 7.2 : 6.6),
        );
        return { pos, target };
      }
      const scale = camera.aspect < 1.2 ? 1.24 : camera.aspect < 1.55 ? 1.08 : 1;
      return {
        pos: DEFAULT_CAMERA.position.clone().multiplyScalar(scale),
        target: DEFAULT_CAMERA.target.clone(),
      };
    };

    const resize = () => {
      width = container.clientWidth;
      height = container.clientHeight;
      if (!width || !height) return;
      renderer.setSize(width, height);
      camera.aspect = width / height;
      const aspectScale = Math.min(1, camera.aspect / 1.58);
      camera.fov = THREE.MathUtils.clamp(37 / aspectScale, 37, 66);
      if (!cameraGoalPos && latestRef.current.selected < 0) {
        const scale = camera.aspect < 1.2 ? 1.24 : camera.aspect < 1.55 ? 1.08 : 1;
        camera.position.copy(DEFAULT_CAMERA.position).multiplyScalar(scale);
        controls.target.copy(DEFAULT_CAMERA.target);
      }
      camera.updateProjectionMatrix();
      needsRender = true;
    };

    const resizeObserver = new ResizeObserver(resize);
    resizeObserver.observe(container);
    resize();

    const clampPanTarget = () => {
      controls.target.x = THREE.MathUtils.clamp(controls.target.x, -4.8, 4.8);
      controls.target.y = THREE.MathUtils.clamp(controls.target.y, 0.1, 3.6);
      controls.target.z = THREE.MathUtils.clamp(controls.target.z, -4.4, 4.4);
    };

    const onControlStart = () => {
      cameraGoalPos = null;
      cameraGoalTarget = null;
      needsRender = true;
    };
    const onControlChange = () => {
      clampPanTarget();
      needsRender = true;
    };
    controls.addEventListener('start', onControlStart);
    controls.addEventListener('change', onControlChange);

    // Raycasting for clicking coins or podiums to inspect
    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    let pointerDownPos = null;

    const onPointerDown = event => {
      pointerDownPos = [event.clientX, event.clientY];
    };
    const onPointerUp = event => {
      if (!pointerDownPos) return;
      const dist = Math.hypot(event.clientX - pointerDownPos[0], event.clientY - pointerDownPos[1]);
      pointerDownPos = null;
      if (dist > 6) return;
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.set(
        ((event.clientX - rect.left) / rect.width) * 2 - 1,
        -((event.clientY - rect.top) / rect.height) * 2 + 1,
      );
      raycaster.setFromCamera(pointer, camera);
      const hit = raycaster.intersectObjects(interactiveMeshes, false)[0];
      if (hit && hit.object.userData.currencyIndex !== undefined) {
        latestRef.current.onSelect?.(hit.object.userData.currencyIndex);
      }
    };
    const onDoubleClick = () => {
      const goal = computeCameraGoalForSelection(-1);
      cameraGoalPos = goal.pos;
      cameraGoalTarget = goal.target;
      if (latestRef.current.selected !== -1) {
        latestRef.current.onSelect?.(-1);
      }
      needsRender = true;
    };
    const onContextLost = event => {
      event.preventDefault();
      setWebglFailed(true);
    };

    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    renderer.domElement.addEventListener('pointerup', onPointerUp);
    renderer.domElement.addEventListener('dblclick', onDoubleClick);
    renderer.domElement.addEventListener('webglcontextlost', onContextLost);

    const projected = new THREE.Vector3();
    const screenLabels = [];
    const tempColor = new THREE.Color();
    const labelPoint = new THREE.Vector3();

    const projectLabel = (worldPoint, key, offsetY = 0) => {
      const el = labelRefs.current[key];
      if (!el || !el.offsetWidth || !el.offsetHeight) return;
      projected.copy(worldPoint).project(camera);
      screenLabels.push({
        key,
        element: el,
        width: el.offsetWidth,
        height: el.offsetHeight,
        x: (projected.x * 0.5 + 0.5) * width,
        y: (-projected.y * 0.5 + 0.5) * height + offsetY,
        visible: projected.z < 1,
      });
    };

    let rafId = 0;
    let lastTime = performance.now();
    let lastDrawMs = 0;
    let prevPropsSignature = '';

    const renderFrame = now => {
      rafId = requestAnimationFrame(renderFrame);
      const data = latestRef.current;
      if (!data.visible || document.hidden) return;

      const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
      lastTime = now;

      // Detect prop transitions cleanly
      if (data.selected !== prevSelected) {
        prevSelected = data.selected;
        const goal = computeCameraGoalForSelection(data.selected);
        cameraGoalPos = goal.pos;
        cameraGoalTarget = goal.target;
        needsRender = true;
      }
      if (data.resetSignal !== prevResetSignal) {
        prevResetSignal = data.resetSignal;
        const goal = computeCameraGoalForSelection(-1);
        cameraGoalPos = goal.pos;
        cameraGoalTarget = goal.target;
        needsRender = true;
      }
      if (data.shuffleToken !== prevShuffleToken) {
        prevShuffleToken = data.shuffleToken;
        shuffleStartMs = now;
        needsRender = true;
      }

      const step = data.state;
      const liveProgress = data.stepProgressRef ? data.stepProgressRef.current : data.stepProgress;
      const isCycleComplete = Boolean(step.negativeCycle && step.done);
      const isRelaxing = (step.eventType === 'relax' || step.eventType === 'cycle-check') && liveProgress < 0.999;
      const shuffleElapsed = (now - shuffleStartMs) / 1000;
      const isShuffling = shuffleElapsed >= 0 && shuffleElapsed < 1.35;
      const hasParentFlow = (step.parents || []).some(Boolean) && !data.reducedMotion;

      const previewKey = data.previewEdges ? data.previewEdges.join(',') : '';
      const propsSig = `${step.phase}|${step.edge}|${step.changed}|${step.pass}|${step.attempts}|${step.cycleChecks}|${liveProgress.toFixed(3)}|${data.order.join('')}|${data.kind}|${data.selected}|${data.model.edges.length}|${data.model.weightSum.toFixed(6)}|${data.highlightMode}|${previewKey}`;
      if (propsSig !== prevPropsSignature) {
        prevPropsSignature = propsSig;
        needsRender = true;
      }

      // Smooth camera transition
      if (cameraGoalPos && cameraGoalTarget) {
        const lerpAlpha = data.reducedMotion ? 1 : 1 - Math.exp(-dt * 6.5);
        camera.position.lerp(cameraGoalPos, lerpAlpha);
        controls.target.lerp(cameraGoalTarget, lerpAlpha);
        if (
          camera.position.distanceTo(cameraGoalPos) < 0.015 &&
          controls.target.distanceTo(cameraGoalTarget) < 0.015
        ) {
          camera.position.copy(cameraGoalPos);
          controls.target.copy(cameraGoalTarget);
          cameraGoalPos = null;
          cameraGoalTarget = null;
        }
        needsRender = true;
      }

      const dampingChanged = controls.update();
      if (dampingChanged) needsRender = true;

      // Under reduced-motion, strictly render on demand (zero idle GPU work)
      const activeMotion = isRelaxing || isShuffling || isCycleComplete || Boolean(cameraGoalPos) || Boolean(dampingChanged);
      if (data.reducedMotion && !needsRender && !activeMotion) {
        return;
      }

      // Throttle quiet ambient floating to ~32fps; run full smooth 60fps during active animations
      const minInterval = activeMotion || data.playing || hasParentFlow ? 15 : 31;
      if (!needsRender && now - lastDrawMs < minInterval) {
        return;
      }
      lastDrawMs = now;
      needsRender = false;

      const tSec = now * 0.001;
      const sub = stepSubPhase(liveProgress);
      const isEdgeStep = step.eventType === 'relax' || step.eventType === 'cycle-check';
      const activeU = isEdgeStep ? step.u : step.eventType === 'select' ? step.u : step.eventType === 'init' ? 0 : -1;
      const activeV = isEdgeStep ? step.v : -1;
      const activeEdgeId = step.edge;
      const parentSet = new Set((step.parents || []).filter(Boolean));
      const cycleSet = new Set(isCycleComplete ? step.cycle || [] : []);
      const highlightPathSet = new Set(data.stepDescriptor?.highlightPathEdges || []);

      // Update three podiums and floating rotating coins
      platforms.forEach((platform, i) => {
        const isSource = i === activeU;
        const isTarget = i === activeV;
        const isSelected = i === data.selected;
        const inCycle = isCycleComplete && (step.affected || []).includes(i);
        const rankInOrder = data.order.indexOf(i);

        // Shuffle wave impulse per vertex in permutation order (#1 -> #2 -> #3)
        let shuffleLift = 0;
        let shuffleGlow = 0;
        if (isShuffling && !data.reducedMotion && rankInOrder >= 0) {
          const onset = rankInOrder * 0.24;
          const local = (shuffleElapsed - onset) / 0.55;
          if (local > 0 && local < 1) {
            const bell = Math.sin(local * Math.PI);
            shuffleLift = bell * 0.24;
            shuffleGlow = bell;
          }
        }

        // Gentle floating bob + restrained vertical-axis rotation
        const hover = data.reducedMotion ? 0 : Math.sin(tSec * 1.45 + i * 2.09) * 0.068;
        let activeLift = 0;
        if (isSource && isEdgeStep) {
          activeLift += sub.sourceEmphasis * 0.14;
        }
        if (isTarget && isEdgeStep && step.changed && sub.decisionT > 0) {
          // Crisp celebratory lift-and-settle when distance improves
          activeLift += Math.sin(sub.decisionT * Math.PI) * 0.22;
        }
        if (isSelected) activeLift += 0.12;
        if (inCycle && !data.reducedMotion) {
          activeLift += (0.5 + 0.5 * Math.sin(tSec * 2.8 - i * 2.09)) * 0.09;
        }

        const coinY = COIN_BASE_Y + hover + activeLift + shuffleLift;
        platform.coinGroup.position.y = coinY;

        // Coin hover shadow breathes gently with height
        const heightRatio = Math.max(0, (coinY - COIN_BASE_Y) * 0.65);
        const shadowScale = Math.max(0.72, 1.0 - heightRatio * 0.35);
        platform.coinShadow.scale.setScalar(shadowScale);
        platform.coinShadowMat.opacity = Math.max(0.18, 0.40 - heightRatio * 0.22);

        if (data.reducedMotion) {
          platform.coinGroup.rotation.set(-0.08, platform.baseAngleY, 0);
        } else {
          // Slow dignified vertical-axis spin; slightly steadier when directly focused
          const spinRate = isSelected ? 0.16 : isSource || (isTarget && step.changed) ? 0.52 : 0.28;
          platform.spinAngle += dt * spinRate;
          platform.coinGroup.rotation.set(-0.07, platform.spinAngle, 0);
        }

        // Podium status halo color + subtle emissive accent
        let targetRingColor = platform.baseRimColor;
        let emissiveInt = 0;

        if (inCycle) {
          targetRingColor = COLORS.cycle;
          emissiveInt = data.reducedMotion ? 0.38 : 0.32 + 0.22 * (0.5 + 0.5 * Math.sin(tSec * 3.0 - i * 2.09));
        } else if (shuffleGlow > 0.05) {
          targetRingColor = COLORS.shuffle;
          emissiveInt = shuffleGlow * 0.45;
        } else if (isTarget && isEdgeStep && sub.decisionT > 0.02) {
          if (step.changed) {
            targetRingColor = step.eventType === 'cycle-check' ? COLORS.cycleAlert : COLORS.improved;
            emissiveInt = 0.52 * (1 - sub.decisionT * 0.35);
          } else {
            targetRingColor = COLORS.kept;
            emissiveInt = 0.16 * Math.sin(sub.decisionT * Math.PI);
          }
        } else if (isSource && (isEdgeStep || step.eventType === 'select' || step.eventType === 'init')) {
          targetRingColor = COLORS.active;
          emissiveInt = 0.32 * (isEdgeStep ? sub.sourceEmphasis : 0.85);
        } else if (isSelected) {
          targetRingColor = COLORS.selected;
          emissiveInt = 0.25;
        } else if (Number.isFinite(step.d[i]) && step.d[i] !== Infinity && i > 0) {
          targetRingColor = COLORS.path;
          emissiveInt = 0.10;
        }

        platform.statusRingMat.color.lerp(targetRingColor, 0.18);
        platform.statusRingMat.emissive.copy(platform.statusRingMat.color);
        platform.statusRingMat.emissiveIntensity = emissiveInt;

        // Subtle metallic highlight on active coin
        const coinHighlight = inCycle
          ? 0.08
          : (isSource && isEdgeStep ? 0.08 * sub.sourceEmphasis : 0) +
            (isTarget && isEdgeStep && step.changed ? 0.12 * Math.sin(sub.decisionT * Math.PI) : 0) +
            shuffleGlow * 0.09;
        platform.coinMetalMat.emissive.copy(targetRingColor);
        platform.coinMetalMat.emissiveIntensity = coinHighlight;
        platform.faceMat.emissive.copy(targetRingColor);
        platform.faceMat.emissiveIntensity = coinHighlight * 0.6;

        // Expanding target podium ripple during decision phase
        const showRipple = isTarget && isEdgeStep && sub.decisionT > 0.01 && sub.decisionT < 0.99 && !data.reducedMotion;
        if (showRipple) {
          platform.rippleRing.visible = true;
          const expand = step.changed ? 1 + sub.decisionT * 0.52 : 1 + sub.decisionT * 0.18;
          platform.rippleRing.scale.setScalar(expand);
          platform.rippleMat.color.copy(
            step.changed
              ? (step.eventType === 'cycle-check' ? COLORS.cycleAlert : COLORS.improved)
              : COLORS.kept,
          );
          platform.rippleMat.opacity = (step.changed ? 0.62 : 0.28) * (1 - sub.decisionT);
        } else if (shuffleGlow > 0.05 && !data.reducedMotion) {
          platform.rippleRing.visible = true;
          platform.rippleRing.scale.setScalar(1 + (1 - shuffleGlow) * 0.28);
          platform.rippleMat.color.copy(COLORS.shuffle);
          platform.rippleMat.opacity = shuffleGlow * 0.36;
        } else {
          platform.rippleRing.visible = false;
        }
      });

      // Update curved 3D connecting paths, arrowheads, relaxation comets, and cycle waves
      const presentEdgeIds = new Set(data.model.edges.map(e => e.id));
      const previewSet = data.previewEdges ? new Set(data.previewEdges) : null;
      const isFiniteDone = Boolean(step.done && !step.negativeCycle);

      edgeConnections.forEach((conn, idx) => {
        const present = presentEdgeIds.has(conn.id);
        conn.rail.visible = present;
        conn.tube.visible = present;
        conn.arrowGroup.visible = present;
        if (!present) {
          conn.cometNodes.forEach(n => {
            n.mesh.visible = false;
          });
          conn.flowOrbs.forEach(o => {
            o.mesh.visible = false;
          });
          return;
        }

        const isActive = activeEdgeId === conn.id;
        const isCycleEdge = cycleSet.has(conn.id);
        const isParentEdge = parentSet.has(conn.id);
        const isHighlightedPath = highlightPathSet.has(conn.id);
        const isPreviewEdge = Boolean(previewSet && previewSet.has(conn.id));
        const isGraphFocus = data.highlightMode === 'graph' && step.eventType === 'init';

        let edgeColor = COLORS.idle;
        let edgeEmissive = 0;
        let arrowScale = 1.0;
        let edgeOpacity = 1.0;

        if (previewSet) {
          if (isPreviewEdge) {
            edgeColor = isParentEdge ? COLORS.improved : COLORS.active;
            edgeEmissive = 0.34;
            arrowScale = 1.2;
          } else {
            edgeColor = COLORS.idle;
            edgeOpacity = 0.24;
            arrowScale = 0.88;
          }
        } else if (isCycleEdge) {
          edgeColor = COLORS.cycle;
          edgeEmissive = data.reducedMotion ? 0.34 : 0.28 + 0.18 * (0.5 + 0.5 * Math.sin(tSec * 3.4 - idx * 2.09));
          arrowScale = 1.2;
        } else if (isActive && isEdgeStep) {
          const isUnreachable = !Number.isFinite(step.fromDist);
          const decisionColor = step.changed
            ? (step.eventType === 'cycle-check' ? COLORS.cycleAlert : COLORS.improved)
            : isUnreachable
              ? COLORS.unreachable
              : COLORS.active;
          tempColor.copy(COLORS.active).lerp(decisionColor, sub.decisionT);
          edgeColor = tempColor;
          edgeEmissive = isUnreachable ? 0.08 * sub.edgeGlow : 0.36 * sub.edgeGlow;
          arrowScale = 1.0 + 0.24 * sub.edgeGlow;
        } else if (isHighlightedPath && step.changed && sub.decisionT > 0.2) {
          edgeColor = COLORS.improved;
          edgeEmissive = 0.24;
          arrowScale = 1.12;
        } else if (isParentEdge) {
          edgeColor = COLORS.path;
          edgeEmissive = isFiniteDone ? 0.28 : 0.16;
          arrowScale = isFiniteDone ? 1.18 : 1.1;
        } else if (isFiniteDone) {
          edgeColor = COLORS.idle;
          edgeOpacity = 0.34;
          arrowScale = 0.9;
        } else if (isGraphFocus) {
          edgeColor = COLORS.selected;
          edgeEmissive = 0.06;
          arrowScale = 1.04;
        }

        conn.tubeMat.color.lerp(edgeColor, 0.22);
        conn.tubeMat.emissive.copy(conn.tubeMat.color);
        conn.tubeMat.emissiveIntensity = edgeEmissive;
        conn.tubeMat.opacity = edgeOpacity;
        conn.railMat.opacity = edgeOpacity;

        conn.arrowMat.color.copy(conn.tubeMat.color);
        conn.arrowMat.emissive.copy(conn.tubeMat.emissive);
        conn.arrowMat.emissiveIntensity = edgeEmissive * 1.15;
        conn.arrowMat.opacity = edgeOpacity;
        conn.arrowGroup.scale.setScalar(arrowScale);

        // Relaxation directional particle comet
        const showComet = !previewSet && isActive && isEdgeStep && sub.particleVisible && !data.reducedMotion;
        const unreachableStep = !Number.isFinite(step.fromDist);
        const cometColor = unreachableStep
          ? COLORS.unreachable
          : step.eventType === 'cycle-check' && step.changed
            ? COLORS.cycleAlert
            : step.changed
              ? tempColor.copy(COLORS.active).lerp(COLORS.improved, Math.max(0, (sub.particleT - 0.55) / 0.45))
              : COLORS.active;

        conn.cometNodes.forEach((node, k) => {
          const effectiveT = unreachableStep ? sub.particleT * 0.45 - node.lag : sub.particleT - node.lag;
          if (showComet && effectiveT >= 0.01 && effectiveT <= 0.99) {
            node.mesh.visible = true;
            conn.curve.getPoint(effectiveT, node.mesh.position);
            node.mat.color.copy(cometColor);
            node.mat.emissive.copy(cometColor);
            const fade = unreachableStep ? 0.45 * (1 - effectiveT * 1.6) : 1;
            node.mat.opacity = Math.max(0, (k === 0 ? 1 : 0.85 - k * 0.12) * fade);
          } else {
            node.mesh.visible = false;
          }
        });

        // Synchronized negative-cycle orbital wave OR gentle shortest-path / preview flow pulses
        const showCycleWave = !previewSet && isCycleEdge && !data.reducedMotion;
        const showPreviewWave = Boolean(previewSet && isPreviewEdge && !data.reducedMotion);
        const showPathWave = !previewSet && !showCycleWave && !isActive && isParentEdge && !data.reducedMotion;
        conn.flowOrbs.forEach((orb, k) => {
          if (showCycleWave) {
            const phase = ((tSec * 0.48 + k / conn.flowOrbs.length - idx * 0.333) % 1 + 1) % 1;
            orb.mesh.visible = true;
            conn.curve.getPoint(phase, orb.mesh.position);
            orb.mat.color.copy(COLORS.cycle);
            orb.mat.emissive.copy(COLORS.cycle);
            orb.mat.emissiveIntensity = 0.65;
            orb.mat.opacity = Math.sin(phase * Math.PI) * 0.95;
            orb.mesh.scale.setScalar(1.25);
          } else if ((showPreviewWave || showPathWave) && k < 2) {
            const phase = ((tSec * (showPreviewWave ? 0.44 : 0.28) + k * 0.5) % 1 + 1) % 1;
            const pulseColor = showPreviewWave && !isParentEdge ? COLORS.active : COLORS.path;
            orb.mesh.visible = true;
            conn.curve.getPoint(phase, orb.mesh.position);
            orb.mat.color.copy(pulseColor);
            orb.mat.emissive.copy(pulseColor);
            orb.mat.emissiveIntensity = 0.55;
            orb.mat.opacity = Math.sin(phase * Math.PI) * 0.85;
            orb.mesh.scale.setScalar(showPreviewWave ? 1.15 : 0.95);
          } else {
            orb.mesh.visible = false;
          }
        });
      });

      camera.updateMatrixWorld();

      // Project floating non-overlapping DOM information labels
      screenLabels.length = 0;
      platforms.forEach((platform, i) => {
        labelPoint.copy(PODIUM_POSITIONS[i]);
        if (i === 1) {
          labelPoint.y = platform.coinGroup.position.y + 1.24;
        } else {
          labelPoint.y = 0.16;
          labelPoint.z += 1.52;
        }
        projectLabel(labelPoint, `node${i}`);
      });

      edgeConnections.forEach(conn => {
        if (!presentEdgeIds.has(conn.id)) return;
        labelPoint.copy(conn.labelPoint);
        projectLabel(labelPoint, `edge-${conn.id}`, conn.labelOffsetY);
      });

      // Avoid covering the floating coins
      const obstacles = platforms.map(platform => {
        let left = Infinity;
        let right = -Infinity;
        let top = Infinity;
        let bottom = -Infinity;
        for (const [dx, dy] of [[-0.92, -0.92], [-0.92, 0.92], [0.92, -0.92], [0.92, 0.92]]) {
          projected.copy(PODIUM_POSITIONS[platform.index]);
          projected.y = platform.coinGroup.position.y + dy;
          projected.x += dx;
          projected.project(camera);
          const x = (projected.x * 0.5 + 0.5) * width;
          const y = (-projected.y * 0.5 + 0.5) * height;
          left = Math.min(left, x);
          right = Math.max(right, x);
          top = Math.min(top, y);
          bottom = Math.max(bottom, y);
        }
        return { left, right, top, bottom };
      });

      // Currency platform badges take layout precedence over edge rate pills
      screenLabels.sort((a, b) => Number(b.key.startsWith('node')) - Number(a.key.startsWith('node')) || a.key.localeCompare(b.key));
      const placed = placeSceneLabels(screenLabels, width, height, obstacles);
      for (const item of placed) {
        item.element.style.transform = `translate(${item.x}px, ${item.y}px) translate(-50%, -50%)`;
        item.element.style.visibility = item.visible ? 'visible' : 'hidden';
      }

      renderer.render(scene, camera);
    };

    rafId = requestAnimationFrame(renderFrame);

    return () => {
      cancelAnimationFrame(rafId);
      resizeObserver.disconnect();
      controls.removeEventListener('start', onControlStart);
      controls.removeEventListener('change', onControlChange);
      controls.dispose();
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('pointerup', onPointerUp);
      renderer.domElement.removeEventListener('dblclick', onDoubleClick);
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);

      const geometries = new Set();
      const materials = new Set();
      const textures = new Set();
      scene.traverse(obj => {
        if (obj.isInstancedMesh) obj.dispose();
        if (obj.geometry) geometries.add(obj.geometry);
        if (obj.material) {
          (Array.isArray(obj.material) ? obj.material : [obj.material]).forEach(m => materials.add(m));
        }
      });
      materials.forEach(mat => {
        Object.values(mat).forEach(val => {
          if (val?.isTexture) textures.add(val);
        });
        mat.dispose();
      });
      geometries.forEach(g => g.dispose());
      textures.forEach(t => t.dispose());
      softShadowTexture.dispose();
      envRT.dispose();
      renderer.dispose();
      renderer.domElement.remove();
    };
  }, [reducedMotion, webglFailed]);

  if (webglFailed) {
    return (
      <div className="pl-fallback">
        <p>WebGL is unavailable on this device. Showing the synchronized 2D exchange graph.</p>
        <MathGraph model={model} activeEdge={state?.edge} detected={Boolean(state?.negativeCycle)} state={state} order={order} kind={kind} />
      </div>
    );
  }

  const showNewValue = stepSettled;
  const isEdgeStep = state?.eventType === 'relax' || state?.eventType === 'cycle-check';
  const parentSet = new Set((state?.parents || []).filter(Boolean));
  const cycleSet = new Set(state?.negativeCycle && state?.done ? state.cycle || [] : []);

  return (
    <div
      className="pl-three-canvas"
      ref={mountRef}
      role="group"
      aria-label="Interactive 3D currency exchange platforms for EUR, USD, and GBP"
    >
      {currencies.map((currency, i) => {
        const isTarget = isEdgeStep && state.v === i;
        const isSource = isEdgeStep && state.u === i;
        const shownDist = isTarget && !showNewValue ? state.prevDist : state.d[i];
        const eq = equivalentCapital(shownDist, i, model.initial);
        const rank = order.indexOf(i) + 1;
        const showDecisionPill = isTarget && showNewValue;
        const inCycle = Boolean(state.negativeCycle && state.done && (state.affected || []).includes(i));
        const friendlyName = currency.name.split(' ').at(-1);

        return (
          <button
            key={currency.code}
            ref={el => {
              labelRefs.current[`node${i}`] = el;
            }}
            type="button"
            onClick={() => onSelect?.(i)}
            aria-label={`Inspect ${currency.name} coin`}
            className={
              'pl-podium-label pl-simple-pill' +
              (selected === i ? ' is-selected' : '') +
              (isSource ? ' is-source' : '') +
              (showDecisionPill && state.changed ? (state.eventType === 'cycle-check' ? ' is-cycle' : ' is-updated') : '') +
              (showDecisionPill && !state.changed ? ' is-kept' : '') +
              (inCycle ? ' is-cycle' : '')
            }
          >
            <div className="pl-podium-top">
              <span className="pl-coin-code">
                <i>{currency.symbol}</i> {friendlyName}
              </span>
              {kind === 'random' && (
                <span className="pl-order-badge" title={`Checked #${rank}`}>
                  #{rank}
                </span>
              )}
              {showDecisionPill && (
                <span className={'pl-delta-chip ' + (state.changed ? (state.eventType === 'cycle-check' ? 'warning' : 'improved') : 'kept')}>
                  {state.changed ? (state.eventType === 'cycle-check' ? 'Loop!' : 'Better!') : 'Same'}
                </span>
              )}
            </div>
            <div className="pl-podium-dist">
              <strong>{eq ? eq.label : '?'}</strong>
            </div>
          </button>
        );
      })}

      {model.edges.map(edge => {
        const isActive = state?.edge === edge.id;
        const isCycle = cycleSet.has(edge.id);
        const isParent = parentSet.has(edge.id);
        const isPreview = Boolean(previewEdges && previewEdges.includes(edge.id));
        const isDim = Boolean(previewEdges && !isPreview);
        return (
          <div
            key={edge.id}
            ref={el => {
              labelRefs.current[`edge-${edge.id}`] = el;
            }}
            className={
              'pl-edge-label pl-simple-edge' +
              (isPreview ? ' is-active' : '') +
              (isActive ? ' is-active' : '') +
              (isCycle ? ' is-cycle' : isParent ? ' is-path' : '') +
              (isDim ? ' is-dim' : '')
            }
          >
            <strong className="pl-edge-rate">
              {edge.direct ? `Direct × ${edge.rate.toFixed(2)}` : `× ${edge.rate.toFixed(2)}`}
            </strong>
          </div>
        );
      })}
    </div>
  );
}

export function MathGraph({ model, activeEdge, detected, state, order = [0, 1, 2], kind = 'random' }) {
  const points = [
    [155, 255],
    [400, 82],
    [645, 255],
  ];
  const parentSet = new Set((state?.parents || []).filter(Boolean));
  const cycleSet = new Set(detected && state?.done ? state.cycle || [] : []);

  return (
    <div className="pl-math-graph">
      <svg viewBox="0 0 800 365" role="img" aria-label="2D currency exchange graph with logarithmic weights">
        <defs>
          {[
            ['idle', '#98a6b5'],
            ['active', '#2b6cb0'],
            ['path', '#1b8763'],
            ['cycle', '#c8423c'],
          ].map(([name, fill]) => (
            <marker
              key={name}
              id={`pl-arrow-${name}`}
              viewBox="0 0 10 10"
              refX="8.5"
              refY="5"
              markerWidth="7"
              markerHeight="7"
              orient="auto-start-reverse"
            >
              <path d="M 0 0 L 10 5 L 0 10 z" fill={fill} />
            </marker>
          ))}
        </defs>
        {model.edges.map((edge, i) => {
          const [a, b] = [points[edge.u], points[edge.v]];
          const isDirect = edge.id === 'eur-gbp';
          const mx = (a[0] + b[0]) / 2 + (i === 0 ? -24 : i === 1 ? 24 : 0);
          const my = isDirect
            ? (a[1] + b[1]) / 2 - 48
            : (a[1] + b[1]) / 2 + (i === 2 ? (model.directComparison ? 52 : 36) : -24);
          const dx = b[0] - a[0];
          const dy = b[1] - a[1];
          const len = Math.hypot(dx, dy);
          const sx = a[0] + (dx / len) * 48;
          const sy = a[1] + (dy / len) * 48;
          const ex = b[0] - (dx / len) * 56;
          const ey = b[1] - (dy / len) * 56;
          const status = cycleSet.has(edge.id)
            ? 'cycle'
            : activeEdge === edge.id
              ? 'active'
              : parentSet.has(edge.id)
                ? 'path'
                : 'idle';
          return (
            <g key={edge.id} className={`pl-math-edge is-${status}`}>
              <path
                d={`M ${sx} ${sy} Q ${mx} ${my} ${ex} ${ey}`}
                fill="none"
                markerEnd={`url(#pl-arrow-${status})`}
              />
              <rect x={mx - 64} y={my - 23} width="128" height="44" rx="8" />
              <text className="pl-math-w" x={mx} y={my - 3}>
                w = {signed(edge.w, 4)}
              </text>
              <text className="pl-math-r" x={mx} y={my + 13}>
                {isDirect ? 'Direct ' : ''}rate {edge.rate.toFixed(2)}
              </text>
            </g>
          );
        })}
        {currencies.map((currency, i) => {
          const rank = order.indexOf(i) + 1;
          const isCycle = detected && state?.done;
          const isTarget = state?.v === i && (state?.eventType === 'relax' || state?.eventType === 'cycle-check');
          return (
            <g key={currency.code} className={'pl-math-node' + (isCycle ? ' is-cycle' : isTarget ? ' is-active' : '')}>
              <circle cx={points[i][0]} cy={points[i][1]} r="44" />
              <text className="pl-math-symbol" x={points[i][0]} y={points[i][1] + 2}>
                {currency.symbol}
              </text>
              <text className="pl-math-code" x={points[i][0]} y={points[i][1] + 24}>
                {currency.code}
                {kind === 'random' ? ` · #${rank}` : ''}
              </text>
              <text className="pl-math-dist" x={points[i][0]} y={points[i][1] + 68}>
                d = {formatDistance(state?.d?.[i], 4)}
              </text>
            </g>
          );
        })}
      </svg>
      <div className="pl-math-footer">
        <span>
          w(u, v) = −ln(r<sub>net</sub>)
        </span>
        <span>
          Cycle sum Σw = <strong className={model.weightSum < 0 ? 'is-positive' : ''}>{signed(model.weightSum, 5)}</strong>
        </span>
      </div>
    </div>
  );
}

export default function CurrencyScene(props) {
  const isGraphView = props.view === 'graph';
  return (
    <div className="pl-scene-wrapper">
      <div className="pl-layer-3d" hidden={isGraphView}>
        <StudioScene {...props} visible={!isGraphView} />
      </div>
      {isGraphView && (
        <div className="pl-layer-2d">
          <MathGraph
            model={props.model}
            activeEdge={props.state?.edge}
            detected={Boolean(props.state?.negativeCycle)}
            state={props.state}
            order={props.order}
            kind={props.kind}
          />
        </div>
      )}
    </div>
  );
}
