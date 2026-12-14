import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { ROUTERS } from './routing.js';
import { stepSubPhase } from './simulationEvents.js';
import { placeSceneLabels } from './sceneLabels.js';

const DEFAULT_CAMERA = {
  position: new THREE.Vector3(-0.35, 7.2, 13.6),
  target: new THREE.Vector3(-0.4, 0.5, 0.25),
};

const COMPUTER_POS = new THREE.Vector3(-6.15, 0, 0.2);

const COLORS = {
  bg: 0xf3f5f8,
  idle: new THREE.Color(0xb0bdc9),
  active: new THREE.Color(0x2b6cb0),     // Blue = currently checking
  improved: new THREE.Color(0x1b8763),   // Green = cheaper route found!
  path: new THREE.Color(0x1b8763),       // Green = winning best road
  dimmed: new THREE.Color(0xd2dae2),
  unavailable: new THREE.Color(0xc8423c),// Red = road closed / warning
  kept: new THREE.Color(0x7c8e9f),       // Grey = old cost kept
  unreachable: new THREE.Color(0x9aa6b3),
  selected: new THREE.Color(0x2b6cb0),
  shuffle: new THREE.Color(0x2b6cb0),
  sourceRim: new THREE.Color(0x1b8763),
  destRim: new THREE.Color(0xc29e5a),
  neutralRim: new THREE.Color(0xb8c3ce),
};

function createSoftShadowTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 128;
  const ctx = canvas.getContext('2d');
  const grad = ctx.createRadialGradient(64, 64, 10, 64, 64, 62);
  grad.addColorStop(0, 'rgba(26, 38, 50, 0.24)');
  grad.addColorStop(0.55, 'rgba(26, 38, 50, 0.08)');
  grad.addColorStop(1, 'rgba(26, 38, 50, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(canvas);
}

function createScreenTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 160;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#f6f9fc';
  ctx.fillRect(0, 0, 256, 160);
  ctx.fillStyle = '#e5ecf3';
  ctx.fillRect(0, 0, 256, 26);
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(36, 6, 184, 14);
  ctx.fillStyle = '#2b6cb0';
  ctx.font = '600 9px -apple-system, sans-serif';
  ctx.fillText('hello-website.com', 54, 16);
  ctx.fillStyle = '#2b6cb0';
  ctx.fillRect(22, 42, 118, 16);
  ctx.fillStyle = '#cfdbe6';
  ctx.fillRect(22, 66, 206, 9);
  ctx.fillRect(22, 82, 160, 9);
  ctx.fillStyle = '#daf0e7';
  ctx.fillRect(22, 102, 98, 40);
  ctx.fillStyle = '#e2edf7';
  ctx.fillRect(130, 102, 104, 40);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createPlinthGeometry(radius = 0.84, height = 0.32) {
  const pts = [
    new THREE.Vector2(0, 0),
    new THREE.Vector2(radius * 1.07, 0),
    new THREE.Vector2(radius * 1.07, height * 0.26),
    new THREE.Vector2(radius * 0.96, height * 0.38),
    new THREE.Vector2(radius * 0.96, height * 0.54),
    new THREE.Vector2(radius, height * 0.64),
    new THREE.Vector2(radius, height * 0.9),
    new THREE.Vector2(radius * 0.94, height),
    new THREE.Vector2(0, height),
  ];
  return new THREE.LatheGeometry(pts, 56);
}

function buildComputerWorkstation(shadowTexture, screenTexture) {
  const group = new THREE.Group();
  group.position.copy(COMPUTER_POS);

  const shadow = new THREE.Mesh(
    new THREE.CircleGeometry(1.02, 36),
    new THREE.MeshBasicMaterial({ map: shadowTexture, transparent: true, opacity: 0.78, depthWrite: false }),
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.005;
  group.add(shadow);

  const pad = new THREE.Mesh(
    new THREE.CylinderGeometry(0.84, 0.88, 0.14, 48),
    new THREE.MeshStandardMaterial({ color: 0xf4f6f9, roughness: 0.45, metalness: 0.06 }),
  );
  pad.position.y = 0.07;
  pad.castShadow = true;
  pad.receiveShadow = true;
  group.add(pad);

  const aluminumMat = new THREE.MeshStandardMaterial({ color: 0xcbd3dc, metalness: 0.78, roughness: 0.28 });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x2a3542, metalness: 0.25, roughness: 0.42 });

  const base = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.035, 0.3), aluminumMat);
  base.position.set(-0.08, 0.16, 0);
  base.castShadow = true;
  group.add(base);

  const neck = new THREE.Mesh(new THREE.BoxGeometry(0.065, 0.28, 0.15), aluminumMat);
  neck.position.set(-0.15, 0.31, 0);
  neck.rotation.z = 0.15;
  group.add(neck);

  const screenGroup = new THREE.Group();
  screenGroup.position.set(-0.06, 0.65, 0);
  screenGroup.rotation.y = Math.PI * 0.4;
  group.add(screenGroup);

  const body = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.58, 0.05), aluminumMat);
  body.castShadow = true;
  screenGroup.add(body);

  const bezel = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.52, 0.015), darkMat);
  bezel.position.z = 0.025;
  screenGroup.add(bezel);

  const screen = new THREE.Mesh(new THREE.PlaneGeometry(0.8, 0.46), new THREE.MeshBasicMaterial({ map: screenTexture }));
  screen.position.z = 0.036;
  screenGroup.add(screen);

  const keyboard = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.022, 0.52), aluminumMat);
  keyboard.position.set(0.26, 0.16, 0.04);
  keyboard.rotation.y = -0.14;
  group.add(keyboard);

  return group;
}

function buildStationDevice(router, index, shadowTexture) {
  const group = new THREE.Group();
  const basePos = new THREE.Vector3(...router.position);
  group.position.copy(basePos);

  const isBackbone = router.tier === 'backbone';
  const isServer = router.tier === 'server';
  const isHome = router.tier === 'edge';
  const plinthRadius = isServer || isBackbone ? 0.92 : 0.84;
  const plinthHeight = isBackbone ? 0.36 : 0.32;

  const shadow = new THREE.Mesh(
    new THREE.CircleGeometry(plinthRadius * 1.4, 40),
    new THREE.MeshBasicMaterial({ map: shadowTexture, transparent: true, opacity: 0.85, depthWrite: false }),
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.005 - basePos.y;
  group.add(shadow);

  if (basePos.y > 0.02) {
    const column = new THREE.Mesh(
      new THREE.CylinderGeometry(plinthRadius * 0.45, plinthRadius * 0.56, basePos.y, 36),
      new THREE.MeshStandardMaterial({ color: 0xe7ecf1, roughness: 0.52, metalness: 0.12 }),
    );
    column.position.y = -basePos.y / 2;
    column.castShadow = true;
    column.receiveShadow = true;
    group.add(column);
  }

  const plinthMat = new THREE.MeshStandardMaterial({ color: 0xf5f7fa, roughness: 0.42, metalness: 0.06 });
  const plinth = new THREE.Mesh(createPlinthGeometry(plinthRadius, plinthHeight), plinthMat);
  plinth.castShadow = true;
  plinth.receiveShadow = true;
  plinth.userData.routerIndex = index;
  group.add(plinth);

  const baseRimColor = isHome
    ? COLORS.sourceRim.clone()
    : isServer
      ? COLORS.destRim.clone()
      : COLORS.neutralRim.clone();
  const statusRingMat = new THREE.MeshStandardMaterial({
    color: baseRimColor.clone(),
    emissive: new THREE.Color(0x000000),
    emissiveIntensity: 0,
    metalness: 0.72,
    roughness: 0.26,
  });
  const statusRing = new THREE.Mesh(new THREE.TorusGeometry(plinthRadius * 0.92, 0.026, 16, 64), statusRingMat);
  statusRing.rotation.x = Math.PI / 2;
  statusRing.position.y = plinthHeight + 0.01;
  group.add(statusRing);

  const rippleMat = new THREE.MeshBasicMaterial({
    color: COLORS.improved.clone(),
    transparent: true,
    opacity: 0,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const rippleRing = new THREE.Mesh(new THREE.RingGeometry(plinthRadius * 0.82, plinthRadius * 1.02, 56), rippleMat);
  rippleRing.rotation.x = -Math.PI / 2;
  rippleRing.position.y = plinthHeight + 0.018;
  rippleRing.visible = false;
  group.add(rippleRing);

  const deviceGroup = new THREE.Group();
  deviceGroup.position.y = plinthHeight;
  group.add(deviceGroup);

  const ceramicMat = new THREE.MeshStandardMaterial({ color: 0xf2f4f7, roughness: 0.34, metalness: 0.14 });
  const silverMat = new THREE.MeshStandardMaterial({ color: 0xcbd3dc, roughness: 0.28, metalness: 0.76 });
  const pewterMat = new THREE.MeshStandardMaterial({ color: 0x9aa6b4, roughness: 0.34, metalness: 0.68 });
  const darkSlateMat = new THREE.MeshStandardMaterial({ color: 0x2c3846, roughness: 0.38, metalness: 0.32 });
  const ledMat = new THREE.MeshStandardMaterial({
    color: isHome ? 0x1b8763 : isServer ? 0xc29e5a : 0x2b6cb0,
    emissive: isHome ? 0x1b8763 : isServer ? 0xc29e5a : 0x2b6cb0,
    emissiveIntensity: 0.72,
    roughness: 0.2,
  });

  const interactiveParts = [plinth];

  if (isHome) {
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.94, 0.23, 0.62), ceramicMat);
    body.position.y = 0.13;
    body.castShadow = true;
    body.receiveShadow = true;
    body.userData.routerIndex = index;
    deviceGroup.add(body);
    interactiveParts.push(body);

    const fascia = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.09, 0.025), darkSlateMat);
    fascia.position.set(0, 0.13, 0.312);
    deviceGroup.add(fascia);

    for (let k = -1; k <= 1; k++) {
      const led = new THREE.Mesh(new THREE.BoxGeometry(0.068, 0.028, 0.02), ledMat);
      led.position.set(k * 0.16, 0.13, 0.326);
      deviceGroup.add(led);
    }

    for (const side of [-0.3, 0.3]) {
      const antenna = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.026, 0.7, 14), silverMat);
      antenna.position.set(side, 0.54, -0.24);
      antenna.rotation.x = -0.18;
      antenna.rotation.z = side < 0 ? 0.1 : -0.1;
      antenna.castShadow = true;
      deviceGroup.add(antenna);
    }
  } else if (isServer) {
    const tower = new THREE.Mesh(new THREE.BoxGeometry(0.94, 1.18, 0.84), darkSlateMat);
    tower.position.y = 0.61;
    tower.castShadow = true;
    tower.receiveShadow = true;
    tower.userData.routerIndex = index;
    deviceGroup.add(tower);
    interactiveParts.push(tower);

    for (const sx of [-0.48, 0.48]) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.06, 1.2, 0.88), silverMat);
      rail.position.set(sx, 0.61, 0);
      rail.castShadow = true;
      deviceGroup.add(rail);
    }
    const cap = new THREE.Mesh(new THREE.BoxGeometry(1.02, 0.065, 0.88), silverMat);
    cap.position.y = 1.22;
    cap.castShadow = true;
    deviceGroup.add(cap);

    for (let b = 0; b < 3; b++) {
      const y = 0.28 + b * 0.34;
      const blade = new THREE.Mesh(new THREE.BoxGeometry(0.82, 0.24, 0.03), silverMat);
      blade.position.set(0, y, 0.422);
      deviceGroup.add(blade);
      const led = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.036, 0.02), ledMat);
      led.position.set(-0.22, y, 0.442);
      deviceGroup.add(led);
    }
  } else if (isBackbone) {
    for (const [layerIdx, y] of [
      [0, 0.17],
      [1, 0.48],
    ]) {
      const deck = new THREE.Mesh(new THREE.BoxGeometry(1.02, 0.25, 0.74), layerIdx === 0 ? silverMat : ceramicMat);
      deck.position.y = y;
      deck.castShadow = true;
      deck.receiveShadow = true;
      deck.userData.routerIndex = index;
      deviceGroup.add(deck);
      interactiveParts.push(deck);

      const strip = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.08, 0.025), darkSlateMat);
      strip.position.set(0, y, 0.372);
      deviceGroup.add(strip);

      const led = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.03, 0.02), ledMat);
      led.position.set(-0.24, y, 0.386);
      deviceGroup.add(led);
    }
    const spacer = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.075, 0.6), pewterMat);
    spacer.position.y = 0.33;
    deviceGroup.add(spacer);
  } else {
    const chassis = new THREE.Mesh(
      new THREE.BoxGeometry(0.96, 0.32, 0.68),
      router.tier === 'isp' ? silverMat : ceramicMat,
    );
    chassis.position.y = 0.18;
    chassis.castShadow = true;
    chassis.receiveShadow = true;
    chassis.userData.routerIndex = index;
    deviceGroup.add(chassis);
    interactiveParts.push(chassis);

    const band = new THREE.Mesh(new THREE.BoxGeometry(0.98, 0.055, 0.7), pewterMat);
    band.position.y = 0.055;
    deviceGroup.add(band);

    const bay = new THREE.Mesh(new THREE.BoxGeometry(0.82, 0.11, 0.025), darkSlateMat);
    bay.position.set(0, 0.19, 0.342);
    deviceGroup.add(bay);

    for (let p = 0; p < 4; p++) {
      const portLed = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.03, 0.02), ledMat);
      portLed.position.set(-0.24 + p * 0.16, 0.19, 0.356);
      deviceGroup.add(portLed);
    }
  }

  return {
    index,
    group,
    deviceGroup,
    deviceBaseY: plinthHeight,
    statusRingMat,
    baseRimColor,
    rippleRing,
    rippleMat,
    interactiveParts,
    topHeight: plinthHeight + (isServer ? 1.32 : isBackbone ? 0.72 : isHome ? 0.84 : 0.5),
  };
}

function buildRoadCurve(fromRouter, toRouter, linkId) {
  const a = new THREE.Vector3(...fromRouter.position);
  const b = new THREE.Vector3(...toRouter.position);
  const dir = b.clone().sub(a).setY(0).normalize();
  const start = a.clone().addScaledVector(dir, 0.94);
  const end = b.clone().addScaledVector(dir, -0.94);
  start.y = fromRouter.position[1] + 0.38;
  end.y = toRouter.position[1] + 0.38;

  const mid = start.clone().lerp(end, 0.5);
  let archLift = 0.58;
  let lateral = 0;
  if (linkId === 'bottom-website') {
    archLift = 0.14;
    lateral = 3.2; // Sweep cleanly below Bridge's front plinth so badge 9 sits in open space
  } else if (linkId === 'home-top' || linkId === 'top-bridge') {
    archLift = 0.65;
    lateral = -0.25;
  } else if (linkId === 'home-bottom' || linkId === 'bottom-bridge') {
    archLift = 0.55;
    lateral = 0.24;
  }

  const perp = new THREE.Vector3(-dir.z, 0, dir.x);
  mid.addScaledVector(perp, lateral);
  mid.y = Math.max(start.y, end.y) + archLift;

  const c1 = start.clone().lerp(mid, 0.65);
  c1.y = mid.y;
  const c2 = end.clone().lerp(mid, 0.65);
  c2.y = mid.y;
  return new THREE.CubicBezierCurve3(start, c1, c2, end);
}

function SimpleNetworkScene({
  model,
  state,
  stepProgressRef,
  stepSettled,
  stepDescriptor,
  order,
  kind,
  shuffleToken,
  introToken,
  selectedRouter,
  selectedLink,
  resetSignal,
  reducedMotion,
  visible,
  highlightMode,
  previewEdges = null,
  onSelectRouter,
  onSelectLink,
}) {
  const mountRef = useRef(null);
  const labelRefs = useRef({});
  const latestRef = useRef(null);
  const [webglFailed, setWebglFailed] = useState(false);

  latestRef.current = {
    model,
    state,
    stepProgressRef,
    stepSettled,
    stepDescriptor,
    order,
    kind,
    shuffleToken,
    introToken,
    selectedRouter,
    selectedLink,
    resetSignal,
    reducedMotion,
    visible,
    highlightMode,
    previewEdges,
    onSelectRouter,
    onSelectLink,
  };

  useEffect(() => {
    if (webglFailed) return;
    const container = mountRef.current;
    if (!container) return;

    let renderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, powerPreference: 'high-performance' });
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
    renderer.toneMappingExposure = 1.1;
    container.prepend(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(COLORS.bg);
    scene.fog = new THREE.Fog(COLORS.bg, 24, 50);

    const camera = new THREE.PerspectiveCamera(36, 1, 0.1, 90);
    camera.position.copy(DEFAULT_CAMERA.position);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = !reducedMotion;
    controls.dampingFactor = 0.075;
    controls.enablePan = true;
    controls.screenSpacePanning = true;
    controls.panSpeed = 0.65;
    controls.rotateSpeed = 0.7;
    controls.zoomSpeed = 0.85;
    controls.minDistance = 6.2;
    controls.maxDistance = 24;
    controls.minPolarAngle = 0.22;
    controls.maxPolarAngle = 1.46;
    controls.target.copy(DEFAULT_CAMERA.target);
    controls.update();

    if (coarsePointer) renderer.domElement.style.touchAction = 'pan-y pinch-zoom';

    const pmrem = new THREE.PMREMGenerator(renderer);
    const roomEnv = new RoomEnvironment();
    const envRT = pmrem.fromScene(roomEnv, 0.04);
    scene.environment = envRT.texture;
    roomEnv.dispose();
    pmrem.dispose();

    scene.add(new THREE.HemisphereLight(0xffffff, 0xcad3dd, 1.38));

    const keyLight = new THREE.DirectionalLight(0xfffcf5, 2.75);
    keyLight.position.set(-5.2, 12.5, 7.5);
    keyLight.castShadow = true;
    const shadowRes = coarsePointer ? 1024 : 2048;
    keyLight.shadow.mapSize.set(shadowRes, shadowRes);
    Object.assign(keyLight.shadow.camera, { left: -9.5, right: 9.5, top: 7.5, bottom: -7.5, near: 1, far: 36 });
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.normalBias = 0.02;
    keyLight.shadow.radius = 4;
    scene.add(keyLight);

    const fillLight = new THREE.DirectionalLight(0xd9e7f5, 1.35);
    fillLight.position.set(7.5, 6, -5.5);
    scene.add(fillLight);

    const rimLight = new THREE.DirectionalLight(0xf6f8fc, 0.82);
    rimLight.position.set(0, 5.8, -9.5);
    scene.add(rimLight);

    const floor = new THREE.Mesh(
      new THREE.PlaneGeometry(150, 150),
      new THREE.MeshStandardMaterial({ color: COLORS.bg, roughness: 0.94, metalness: 0.02 }),
    );
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    scene.add(floor);

    const grid = new THREE.GridHelper(16, 16, 0xdce3ea, 0xe8edf2);
    grid.position.set(-0.2, 0.003, 0.15);
    grid.material.transparent = true;
    grid.material.opacity = 0.45;
    scene.add(grid);

    const shadowTexture = createSoftShadowTexture();
    const screenTexture = createScreenTexture();

    const computerGroup = buildComputerWorkstation(shadowTexture, screenTexture);
    scene.add(computerGroup);

    const computerLinkCurve = new THREE.CubicBezierCurve3(
      new THREE.Vector3(-5.5, 0.16, 0.2),
      new THREE.Vector3(-5.2, 0.44, 0.2),
      new THREE.Vector3(-4.95, 0.44, 0.2),
      new THREE.Vector3(-4.85, 0.35, 0.2),
    );
    const computerLinkMat = new THREE.MeshStandardMaterial({
      color: 0x8fa4b8,
      emissive: new THREE.Color(0x000000),
      emissiveIntensity: 0,
      roughness: 0.35,
      metalness: 0.45,
    });
    const computerLink = new THREE.Mesh(
      new THREE.TubeGeometry(computerLinkCurve, 24, 0.032, 10, false),
      computerLinkMat,
    );
    scene.add(computerLink);

    const interactiveMeshes = [];
    const stationNodes = ROUTERS.map((router, idx) => {
      const node = buildStationDevice(router, idx, shadowTexture);
      scene.add(node.group);
      interactiveMeshes.push(...node.interactiveParts);
      return node;
    });

    const packetGeo = new THREE.SphereGeometry(1, 18, 14);
    const flowOrbGeo = new THREE.SphereGeometry(0.085, 16, 12);
    const upVec = new THREE.Vector3(0, 1, 0);

    const roadMeshes = latestRef.current.model.allLinks.map((link, idx) => {
      const curve = buildRoadCurve(ROUTERS[link.u], ROUTERS[link.v], link.id);
      const tubeMat = new THREE.MeshStandardMaterial({
        color: COLORS.idle.clone(),
        emissive: new THREE.Color(0x000000),
        emissiveIntensity: 0,
        roughness: 0.32,
        metalness: 0.46,
        transparent: true,
        opacity: 1,
      });
      const tube = new THREE.Mesh(new THREE.TubeGeometry(curve, 48, 0.044, 14, false), tubeMat);
      tube.castShadow = true;
      tube.userData.linkId = link.id;
      scene.add(tube);
      interactiveMeshes.push(tube);

      const arrowMat = new THREE.MeshStandardMaterial({
        color: COLORS.idle.clone(),
        emissive: new THREE.Color(0x000000),
        emissiveIntensity: 0,
        roughness: 0.28,
        metalness: 0.5,
        transparent: true,
        opacity: 1,
      });
      const arrow = new THREE.Mesh(new THREE.ConeGeometry(0.115, 0.26, 18), arrowMat);
      const arrowT = 0.85;
      arrow.position.copy(curve.getPoint(arrowT));
      arrow.quaternion.setFromUnitVectors(upVec, curve.getTangent(arrowT).normalize());
      scene.add(arrow);

      const cometNodes = Array.from({ length: 6 }, (_, k) => {
        const radius = k === 0 ? 0.125 : 0.1 * Math.pow(0.76, k);
        const mat = new THREE.MeshStandardMaterial({
          color: COLORS.active.clone(),
          emissive: COLORS.active.clone(),
          emissiveIntensity: k === 0 ? 0.78 : 0.48,
          roughness: 0.18,
          metalness: 0.2,
          transparent: true,
          opacity: k === 0 ? 1 : Math.max(0.15, 0.86 - k * 0.14),
        });
        const mesh = new THREE.Mesh(packetGeo, mat);
        mesh.scale.setScalar(radius);
        mesh.visible = false;
        scene.add(mesh);
        return { mesh, mat, lag: k * 0.044 };
      });

      const flowOrbs = Array.from({ length: 2 }, () => {
        const mat = new THREE.MeshStandardMaterial({
          color: COLORS.path.clone(),
          emissive: COLORS.path.clone(),
          emissiveIntensity: 0.7,
          roughness: 0.18,
          metalness: 0.2,
          transparent: true,
          opacity: 0.94,
        });
        const mesh = new THREE.Mesh(flowOrbGeo, mat);
        mesh.visible = false;
        scene.add(mesh);
        return { mesh, mat };
      });

      const labelPoint = curve.getPoint(link.id === 'bottom-website' ? 0.48 : 0.5);
      labelPoint.y += link.id === 'bottom-website' ? 0.1 : 0.34;

      return {
        index: idx,
        id: link.id,
        u: link.u,
        v: link.v,
        curve,
        tube,
        tubeMat,
        arrow,
        arrowMat,
        cometNodes,
        flowOrbs,
        labelPoint,
      };
    });

    const computerOrbMat = new THREE.MeshStandardMaterial({
      color: COLORS.path.clone(),
      emissive: COLORS.path.clone(),
      emissiveIntensity: 0.75,
      roughness: 0.2,
      transparent: true,
      opacity: 0.95,
    });
    const computerOrb = new THREE.Mesh(flowOrbGeo, computerOrbMat);
    computerOrb.visible = false;
    scene.add(computerOrb);

    let width = 1;
    let height = 1;
    let cameraGoalPos = null;
    let cameraGoalTarget = null;
    let prevSelectedRouter = latestRef.current.selectedRouter;
    let prevSelectedLink = latestRef.current.selectedLink;
    let prevResetSignal = latestRef.current.resetSignal;
    let prevShuffleToken = latestRef.current.shuffleToken;
    let prevIntroToken = latestRef.current.introToken;
    let shuffleStartMs = -10000;
    let introStartMs = reducedMotion ? -10000 : performance.now();
    let needsRender = true;

    const getOverviewGoal = () => {
      const scale = camera.aspect < 1.15 ? 1.26 : camera.aspect < 1.55 ? 1.12 : 1;
      return {
        pos: DEFAULT_CAMERA.position.clone().multiplyScalar(scale),
        target: new THREE.Vector3(camera.aspect < 1.15 ? -0.55 : DEFAULT_CAMERA.target.x, DEFAULT_CAMERA.target.y, DEFAULT_CAMERA.target.z),
      };
    };
    const getRouterGoal = idx => {
      const p = new THREE.Vector3(...ROUTERS[idx].position);
      return {
        pos: new THREE.Vector3(p.x * 0.85, p.y + 3.9, p.z + 5.6),
        target: new THREE.Vector3(p.x, p.y + 0.55, p.z),
      };
    };
    const getLinkGoal = linkId => {
      const conn = roadMeshes.find(item => item.id === linkId);
      if (!conn) return getOverviewGoal();
      const mid = conn.curve.getPoint(0.5);
      return {
        pos: new THREE.Vector3(mid.x, mid.y + 4.0, mid.z + 6.2),
        target: new THREE.Vector3(mid.x, mid.y, mid.z),
      };
    };

    const resize = () => {
      width = container.clientWidth;
      height = container.clientHeight;
      if (!width || !height) return;
      renderer.setSize(width, height);
      camera.aspect = width / height;
      const isNarrow = camera.aspect < 1.15;
      const aspectRatioFactor = Math.min(1, camera.aspect / 1.58);
      camera.fov = THREE.MathUtils.clamp(37 / aspectRatioFactor, 37, 64);
      if (!cameraGoalPos && latestRef.current.selectedRouter < 0 && !latestRef.current.selectedLink) {
        const goal = getOverviewGoal();
        camera.position.copy(goal.pos);
        controls.target.copy(goal.target);
      }
      camera.updateProjectionMatrix();
      needsRender = true;
    };

    const resizeObserver = new ResizeObserver(resize);
    resizeObserver.observe(container);
    resize();

    const clampPanTarget = () => {
      controls.target.x = THREE.MathUtils.clamp(controls.target.x, -6, 6);
      controls.target.y = THREE.MathUtils.clamp(controls.target.y, -0.2, 3.6);
      controls.target.z = THREE.MathUtils.clamp(controls.target.z, -4, 4);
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

    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    let downPos = null;
    const onPointerDown = e => {
      downPos = [e.clientX, e.clientY];
    };
    const onPointerUp = e => {
      if (!downPos) return;
      const dist = Math.hypot(e.clientX - downPos[0], e.clientY - downPos[1]);
      downPos = null;
      if (dist > 6) return;
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.set(
        ((e.clientX - rect.left) / rect.width) * 2 - 1,
        -((e.clientY - rect.top) / rect.height) * 2 + 1,
      );
      raycaster.setFromCamera(pointer, camera);
      const hit = raycaster.intersectObjects(interactiveMeshes, false)[0];
      if (!hit) return;
      if (hit.object.userData.routerIndex !== undefined) {
        latestRef.current.onSelectRouter?.(hit.object.userData.routerIndex);
      } else if (hit.object.userData.linkId) {
        latestRef.current.onSelectLink?.(hit.object.userData.linkId);
      }
    };
    const onDoubleClick = () => {
      const goal = getOverviewGoal();
      cameraGoalPos = goal.pos;
      cameraGoalTarget = goal.target;
      latestRef.current.onSelectRouter?.(-1);
      latestRef.current.onSelectLink?.(null);
      needsRender = true;
    };
    const onContextLost = e => {
      e.preventDefault();
      setWebglFailed(true);
    };

    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    renderer.domElement.addEventListener('pointerup', onPointerUp);
    renderer.domElement.addEventListener('dblclick', onDoubleClick);
    renderer.domElement.addEventListener('webglcontextlost', onContextLost);

    const projected = new THREE.Vector3();
    const screenLabels = [];
    const labelPoint = new THREE.Vector3();
    const tempColor = new THREE.Color();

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

    const sampleRouteTop = new Set(['home-top', 'top-bridge', 'bridge-website']);
    const sampleRouteBottom = new Set(['home-bottom', 'bottom-website']);

    let rafId = 0;
    let lastTime = performance.now();
    let lastDrawMs = 0;
    let prevPropsSig = '';

    const easeOutBack = x => {
      const t = Math.max(0, Math.min(1, x));
      const c1 = 1.4;
      const c3 = c1 + 1;
      return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
    };

    const renderFrame = now => {
      rafId = requestAnimationFrame(renderFrame);
      const data = latestRef.current;
      if (!data.visible || document.hidden) return;

      const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
      lastTime = now;

      if (data.selectedRouter !== prevSelectedRouter) {
        prevSelectedRouter = data.selectedRouter;
        const goal = data.selectedRouter >= 0 ? getRouterGoal(data.selectedRouter) : !data.selectedLink ? getOverviewGoal() : null;
        if (goal) {
          cameraGoalPos = goal.pos;
          cameraGoalTarget = goal.target;
        }
        needsRender = true;
      }
      if (data.selectedLink !== prevSelectedLink) {
        prevSelectedLink = data.selectedLink;
        const goal = data.selectedLink ? getLinkGoal(data.selectedLink) : data.selectedRouter < 0 ? getOverviewGoal() : null;
        if (goal) {
          cameraGoalPos = goal.pos;
          cameraGoalTarget = goal.target;
        }
        needsRender = true;
      }
      if (data.resetSignal !== prevResetSignal) {
        prevResetSignal = data.resetSignal;
        const goal = getOverviewGoal();
        cameraGoalPos = goal.pos;
        cameraGoalTarget = goal.target;
        needsRender = true;
      }
      if (data.shuffleToken !== prevShuffleToken) {
        prevShuffleToken = data.shuffleToken;
        shuffleStartMs = now;
        needsRender = true;
      }
      if (data.introToken !== prevIntroToken) {
        prevIntroToken = data.introToken;
        introStartMs = data.reducedMotion ? -10000 : now;
        needsRender = true;
      }

      const step = data.state;
      const liveProgress = data.stepProgressRef ? data.stepProgressRef.current : 1;
      const isEdgeStep = step.eventType === 'relax' || step.eventType === 'cycle-check';
      const isRelaxing = isEdgeStep && liveProgress < 0.999;
      const introElapsed = (now - introStartMs) / 1000;
      const isIntroActive = !data.reducedMotion && step.eventType === 'init' && introElapsed >= 0 && introElapsed < 3.0;
      const shuffleElapsed = (now - shuffleStartMs) / 1000;
      const isShuffling = !data.reducedMotion && shuffleElapsed >= 0 && shuffleElapsed < 1.5;
      const finalRoute = data.stepDescriptor?.finalRoute;
      const isCompleteWithRoute = Boolean(step.done && finalRoute?.reachable);
      const isSampleFlow = !data.reducedMotion && step.eventType === 'init' && data.highlightMode === 'sample-flow';

      const previewKey = data.previewEdges ? data.previewEdges.join(',') : '';
      const propsSig = `${step.phase}|${step.edge}|${step.changed}|${step.pass}|${step.attempts}|${liveProgress.toFixed(3)}|${data.order.join('')}|${data.kind}|${data.selectedRouter}|${data.selectedLink}|${data.model.disabledIds.join(',')}|${data.highlightMode}|${previewKey}`;
      if (propsSig !== prevPropsSig) {
        prevPropsSig = propsSig;
        needsRender = true;
      }

      if (cameraGoalPos && cameraGoalTarget) {
        const lerpAlpha = data.reducedMotion ? 1 : 1 - Math.exp(-dt * 6.2);
        camera.position.lerp(cameraGoalPos, lerpAlpha);
        controls.target.lerp(cameraGoalTarget, lerpAlpha);
        if (
          camera.position.distanceTo(cameraGoalPos) < 0.015 &&
          controls.target.distanceTo(cameraGoalTarget) < 0.015
        ) {
          camera.position.copy(cameraGoalPos);
          camera.target?.copy(cameraGoalTarget);
          controls.target.copy(cameraGoalTarget);
          cameraGoalPos = null;
          cameraGoalTarget = null;
        }
        needsRender = true;
      }

      const dampingChanged = controls.update();
      if (dampingChanged) needsRender = true;

      const hasPreview = Boolean(data.previewEdges && data.previewEdges.length > 0);
      const hasActiveMotion =
        isRelaxing || isIntroActive || isShuffling || isCompleteWithRoute || isSampleFlow || hasPreview || Boolean(cameraGoalPos) || Boolean(dampingChanged);
      if (!needsRender && !hasActiveMotion) return;

      const minInterval = isRelaxing || isShuffling || isIntroActive || cameraGoalPos || dampingChanged ? 15 : 30;
      if (!needsRender && now - lastDrawMs < minInterval) return;
      lastDrawMs = now;
      needsRender = false;

      const tSec = now * 0.001;
      const sub = stepSubPhase(liveProgress);
      const disabledSet = new Set(data.model.disabledIds);
      const parentSet = new Set((step.parents || []).filter(Boolean));
      const finalEdgeSet = new Set(isCompleteWithRoute ? finalRoute.edgeIds : []);
      const finalNodeSet = new Set(isCompleteWithRoute ? finalRoute.nodeIndices : []);
      const previewEdgeSet = hasPreview ? new Set(data.previewEdges) : null;
      const previewIsOptimal =
        Boolean(previewEdgeSet && finalRoute?.reachable) &&
        previewEdgeSet.size === finalRoute.edgeIds.length &&
        finalRoute.edgeIds.every(id => previewEdgeSet.has(id));
      const previewNodeSet = previewEdgeSet
        ? new Set(
            data.model.allLinks
              .filter(l => previewEdgeSet.has(l.id))
              .flatMap(l => [l.u, l.v]),
          )
        : null;
      const activeU = isEdgeStep ? step.u : step.eventType === 'select' ? step.u : step.eventType === 'init' ? 0 : -1;
      const activeV = isEdgeStep ? step.v : -1;

      if (isIntroActive) {
        computerGroup.scale.setScalar(Math.max(0.001, easeOutBack(introElapsed / 0.42)));
        computerLink.scale.setScalar(introElapsed > 0.25 ? Math.min(1, (introElapsed - 0.25) / 0.32) : 0.001);
      } else {
        computerGroup.scale.setScalar(1);
        computerLink.scale.setScalar(1);
      }

      const showCompPulse = !data.reducedMotion && (isCompleteWithRoute || isSampleFlow || (isIntroActive && introElapsed > 1.7));
      if (showCompPulse) {
        const p = (tSec * 0.72) % 1;
        computerOrb.visible = true;
        computerLinkCurve.getPoint(p, computerOrb.position);
        computerLinkMat.color.lerp(isCompleteWithRoute ? COLORS.path : COLORS.active, 0.2);
        computerLinkMat.emissive.copy(computerLinkMat.color);
        computerLinkMat.emissiveIntensity = 0.28;
        computerOrbMat.color.copy(isCompleteWithRoute ? COLORS.path : COLORS.active);
        computerOrbMat.emissive.copy(computerOrbMat.color);
      } else {
        computerOrb.visible = false;
        computerLinkMat.color.lerp(COLORS.idle, 0.15);
        computerLinkMat.emissiveIntensity = 0;
      }

      stationNodes.forEach((node, i) => {
        if (isIntroActive) {
          const onset = 0.18 + i * 0.16;
          node.group.scale.setScalar(Math.max(0.001, easeOutBack((introElapsed - onset) / 0.4)));
        } else {
          node.group.scale.setScalar(1);
        }

        const isSource = i === activeU;
        const isTarget = i === activeV;
        const isSelected = i === data.selectedRouter;
        const onFinal = finalNodeSet.has(i);
        const rank = data.order.indexOf(i);

        let shuffleLift = 0;
        let shuffleGlow = 0;
        if (isShuffling && rank >= 0) {
          const onset = rank * 0.18;
          const local = (shuffleElapsed - onset) / 0.42;
          if (local > 0 && local < 1) {
            const bell = Math.sin(local * Math.PI);
            shuffleLift = bell * 0.24;
            shuffleGlow = bell;
          }
        }

        let deviceLift = shuffleLift;
        if (isSource && isEdgeStep && !data.reducedMotion) deviceLift += sub.sourceEmphasis * 0.09;
        if (isTarget && isEdgeStep && step.changed && sub.decisionT > 0 && !data.reducedMotion) {
          deviceLift += Math.sin(sub.decisionT * Math.PI) * 0.18;
        }
        node.deviceGroup.position.y = node.deviceBaseY + deviceLift;

        let targetColor = node.baseRimColor;
        let emissiveInt = 0;
        if (previewNodeSet) {
          if (previewNodeSet.has(i)) {
            targetColor = previewIsOptimal ? COLORS.path : COLORS.active;
            emissiveInt = 0.42;
          } else {
            targetColor = COLORS.dimmed;
            emissiveInt = 0;
          }
        } else if (onFinal) {
          targetColor = COLORS.path;
          emissiveInt = data.reducedMotion ? 0.42 : 0.34 + 0.18 * (0.5 + 0.5 * Math.sin(tSec * 2.8 - i * 0.7));
        } else if (shuffleGlow > 0.05) {
          targetColor = COLORS.shuffle;
          emissiveInt = shuffleGlow * 0.55;
        } else if (isTarget && isEdgeStep && sub.decisionT > 0.02) {
          targetColor = step.changed ? COLORS.improved : COLORS.kept;
          emissiveInt = step.changed ? 0.58 * (1 - sub.decisionT * 0.3) : 0.16 * Math.sin(sub.decisionT * Math.PI);
        } else if (isSource && (isEdgeStep || step.eventType === 'select' || step.eventType === 'init')) {
          targetColor = COLORS.active;
          emissiveInt = 0.38 * (isEdgeStep ? sub.sourceEmphasis : 0.85);
        } else if (isSelected) {
          targetColor = COLORS.selected;
          emissiveInt = 0.35;
        } else if (Number.isFinite(step.d[i]) && i > 0) {
          targetColor = COLORS.path;
          emissiveInt = 0.14;
        }

        node.statusRingMat.color.lerp(targetColor, 0.2);
        node.statusRingMat.emissive.copy(node.statusRingMat.color);
        node.statusRingMat.emissiveIntensity = emissiveInt;

        const showRipple = isTarget && isEdgeStep && sub.decisionT > 0.01 && sub.decisionT < 0.99 && !data.reducedMotion;
        if (showRipple) {
          node.rippleRing.visible = true;
          node.rippleRing.scale.setScalar(step.changed ? 1 + sub.decisionT * 0.65 : 1 + sub.decisionT * 0.2);
          node.rippleMat.color.copy(step.changed ? COLORS.improved : COLORS.kept);
          node.rippleMat.opacity = (step.changed ? 0.68 : 0.28) * (1 - sub.decisionT);
        } else if (shuffleGlow > 0.05) {
          node.rippleRing.visible = true;
          node.rippleRing.scale.setScalar(1 + (1 - shuffleGlow) * 0.34);
          node.rippleMat.color.copy(COLORS.shuffle);
          node.rippleMat.opacity = shuffleGlow * 0.42;
        } else {
          node.rippleRing.visible = false;
        }
      });

      roadMeshes.forEach((conn, idx) => {
        const isDisabled = disabledSet.has(conn.id);
        const isActive = step.edge === conn.id;
        const isSelected = data.selectedLink === conn.id;
        const isOnFinal = finalEdgeSet.has(conn.id);
        const isOnPreview = Boolean(previewEdgeSet && previewEdgeSet.has(conn.id));
        const isParent = parentSet.has(conn.id);

        if (isIntroActive) {
          const onset = 0.95 + idx * 0.1;
          const visibleRatio = Math.max(0, Math.min(1, (introElapsed - onset) / 0.32));
          conn.tube.visible = visibleRatio > 0.02;
          conn.arrow.visible = visibleRatio > 0.7 && !isDisabled;
        } else {
          conn.tube.visible = true;
          conn.arrow.visible = !isDisabled;
        }

        let targetColor = COLORS.idle;
        let emissiveInt = 0;
        let opacity = 1;
        let arrowScale = 1;

        if (isDisabled) {
          targetColor = COLORS.unavailable;
          opacity = 0.32;
        } else if (previewEdgeSet) {
          if (isOnPreview) {
            targetColor = previewIsOptimal ? COLORS.path : COLORS.active;
            emissiveInt = data.reducedMotion ? 0.38 : 0.34 + 0.16 * (0.5 + 0.5 * Math.sin(tSec * 3.2 - idx * 0.5));
            arrowScale = 1.24;
          } else {
            targetColor = COLORS.dimmed;
            opacity = 0.2;
            arrowScale = 0.82;
          }
        } else if (isCompleteWithRoute) {
          if (isOnFinal) {
            targetColor = COLORS.path;
            emissiveInt = data.reducedMotion ? 0.38 : 0.32 + 0.18 * (0.5 + 0.5 * Math.sin(tSec * 3.2 - idx * 0.5));
            arrowScale = 1.24;
          } else {
            targetColor = COLORS.dimmed;
            opacity = 0.26;
            arrowScale = 0.82;
          }
        } else if (isActive && isEdgeStep) {
          const isUnreachable = !Number.isFinite(step.fromDist);
          const endColor = step.changed ? COLORS.improved : isUnreachable ? COLORS.unreachable : COLORS.active;
          tempColor.copy(COLORS.active).lerp(endColor, sub.decisionT);
          targetColor = tempColor;
          emissiveInt = isUnreachable ? 0.08 * sub.edgeGlow : 0.42 * sub.edgeGlow;
          arrowScale = 1 + 0.28 * sub.edgeGlow;
        } else if (isSelected) {
          targetColor = COLORS.selected;
          emissiveInt = 0.28;
          arrowScale = 1.16;
        } else if (isParent) {
          targetColor = COLORS.path;
          emissiveInt = 0.16;
          arrowScale = 1.1;
        }

        conn.tubeMat.color.lerp(targetColor, 0.22);
        conn.tubeMat.emissive.copy(conn.tubeMat.color);
        conn.tubeMat.emissiveIntensity = emissiveInt;
        conn.tubeMat.opacity = opacity;

        conn.arrowMat.color.copy(conn.tubeMat.color);
        conn.arrowMat.emissive.copy(conn.tubeMat.emissive);
        conn.arrowMat.emissiveIntensity = emissiveInt * 1.1;
        conn.arrowMat.opacity = opacity;
        conn.arrow.scale.setScalar(arrowScale);

        const showComet = !isDisabled && isActive && isEdgeStep && sub.particleVisible && !data.reducedMotion;
        const unreachableStep = !Number.isFinite(step.fromDist);
        const cometColor = unreachableStep
          ? COLORS.unreachable
          : step.changed
            ? tempColor.copy(COLORS.active).lerp(COLORS.improved, Math.max(0, (sub.particleT - 0.55) / 0.45))
            : COLORS.active;

        conn.cometNodes.forEach((node, k) => {
          const effT = unreachableStep ? sub.particleT * 0.42 - node.lag : sub.particleT - node.lag;
          if (showComet && effT >= 0.01 && effT <= 0.99) {
            node.mesh.visible = true;
            conn.curve.getPoint(effT, node.mesh.position);
            node.mat.color.copy(cometColor);
            node.mat.emissive.copy(cometColor);
            const fade = unreachableStep ? 0.4 * (1 - effT * 1.7) : 1;
            node.mat.opacity = Math.max(0, (k === 0 ? 1 : 0.85 - k * 0.14) * fade);
          } else {
            node.mesh.visible = false;
          }
        });

        const showPreviewStream = !isDisabled && isOnPreview && !data.reducedMotion;
        const showFinalStream = !previewEdgeSet && !isDisabled && isCompleteWithRoute && isOnFinal && !data.reducedMotion;
        const showSampleStream =
          !previewEdgeSet &&
          !isDisabled &&
          !showFinalStream &&
          !showComet &&
          ((isIntroActive && introElapsed > 1.75 && (sampleRouteTop.has(conn.id) || sampleRouteBottom.has(conn.id))) ||
            (isSampleFlow && (sampleRouteTop.has(conn.id) || sampleRouteBottom.has(conn.id))));

        conn.flowOrbs.forEach((orb, k) => {
          if (showPreviewStream) {
            const hopIdx = data.previewEdges.indexOf(conn.id);
            const phase = ((tSec * 0.55 + k * 0.5 - hopIdx * 0.22) % 1 + 1) % 1;
            const streamColor = previewIsOptimal ? COLORS.path : COLORS.active;
            orb.mesh.visible = true;
            conn.curve.getPoint(phase, orb.mesh.position);
            orb.mat.color.copy(streamColor);
            orb.mat.emissive.copy(streamColor);
            orb.mat.opacity = Math.sin(phase * Math.PI) * 0.95;
            orb.mesh.scale.setScalar(1.1);
          } else if (showFinalStream) {
            const hopIdx = finalRoute.edgeIds.indexOf(conn.id);
            const phase = ((tSec * 0.55 + k * 0.5 - hopIdx * 0.22) % 1 + 1) % 1;
            orb.mesh.visible = true;
            conn.curve.getPoint(phase, orb.mesh.position);
            orb.mat.color.copy(COLORS.path);
            orb.mat.emissive.copy(COLORS.path);
            orb.mat.opacity = Math.sin(phase * Math.PI) * 0.95;
            orb.mesh.scale.setScalar(1.1);
          } else if (showSampleStream && k === 0) {
            const isTop = sampleRouteTop.has(conn.id);
            const phase = ((tSec * 0.42 - idx * 0.18) % 1 + 1) % 1;
            orb.mesh.visible = true;
            conn.curve.getPoint(phase, orb.mesh.position);
            orb.mat.color.copy(isTop ? COLORS.path : COLORS.active);
            orb.mat.emissive.copy(orb.mat.color);
            orb.mat.opacity = Math.sin(phase * Math.PI) * 0.88;
            orb.mesh.scale.setScalar(0.95);
          } else {
            orb.mesh.visible = false;
          }
        });
      });

      camera.updateMatrixWorld();

      // Project crisp, clean, non-overlapping labels (only 5 stations + 6 road numbers!)
      screenLabels.length = 0;
      stationNodes.forEach((node, i) => {
        labelPoint.set(ROUTERS[i].position[0], ROUTERS[i].position[1] + node.topHeight + 0.42, ROUTERS[i].position[2]);
        let extraY = -6;
        if (i === 2) {
          // Bottom station label neatly below its plinth
          labelPoint.y = ROUTERS[i].position[1] + 0.05;
          labelPoint.z += 1.05;
          extraY = 22;
        }
        projectLabel(labelPoint, `router${i}`, extraY);
      });

      labelPoint.set(COMPUTER_POS.x, 1.38, COMPUTER_POS.z);
      projectLabel(labelPoint, 'computer', -10);

      roadMeshes.forEach(conn => {
        labelPoint.copy(conn.labelPoint);
        projectLabel(labelPoint, `link-${conn.id}`);
      });

      const activeId = step.edge;
      const priority = key => {
        if (key.startsWith('router')) return 3;
        if (key === `link-${activeId}` || key === `link-${data.selectedLink}`) return 2;
        if (key === 'computer') return 1;
        return 0;
      };
      screenLabels.sort((a, b) => priority(b.key) - priority(a.key) || a.key.localeCompare(b.key));
      const placed = placeSceneLabels(screenLabels, width, height, []);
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
      shadowTexture.dispose();
      screenTexture.dispose();
      envRT.dispose();
      renderer.dispose();
      renderer.domElement.remove();
    };
  }, [reducedMotion, webglFailed]);

  if (webglFailed) {
    return (
      <div className="pl-fallback">
        <p>3D is unavailable here. Showing the simple 2D road map.</p>
        <RoutingMathGraph
          model={model}
          state={state}
          stepDescriptor={stepDescriptor}
          order={order}
          kind={kind}
          selectedLink={selectedLink}
          onSelectLink={onSelectLink}
        />
      </div>
    );
  }

  const isEdgeStep = state?.eventType === 'relax' || state?.eventType === 'cycle-check';
  const disabledSet = new Set(model.disabledIds);
  const parentSet = new Set((state?.parents || []).filter(Boolean));
  const finalRoute = stepDescriptor?.finalRoute;
  const finalEdgeSet = new Set(state?.done && finalRoute?.reachable ? finalRoute.edgeIds : []);
  const finalNodeSet = new Set(state?.done && finalRoute?.reachable ? finalRoute.nodeIndices : []);
  const fmtSimple = val => (Number.isFinite(val) ? String(Math.round(val * 100) / 100) : '?');

  return (
    <div
      className="pl-three-canvas"
      ref={mountRef}
      role="group"
      aria-label="Interactive 3D internet routing map with 5 stations and 6 roads"
    >
      <div
        ref={el => {
          labelRefs.current.computer = el;
        }}
        className="rt-computer-tag"
      >
        Your PC
      </div>

      {ROUTERS.map((router, i) => {
        const isTarget = isEdgeStep && state.v === i;
        const isSource = isEdgeStep && state.u === i;
        const shownDist = isTarget && !stepSettled ? state.prevDist : state.d[i];
        const rank = order.indexOf(i) + 1;
        const showDelta = isTarget && stepSettled;
        const onFinal = finalNodeSet.has(i);

        return (
          <button
            key={router.id}
            ref={el => {
              labelRefs.current[`router${i}`] = el;
            }}
            type="button"
            onClick={() => onSelectRouter?.(i)}
            aria-label={`Inspect ${router.name}, current cost ${fmtSimple(shownDist)}`}
            className={
              'rt-node-pill rt-simple-node' +
              (selectedRouter === i ? ' is-selected' : '') +
              (isSource ? ' is-source' : '') +
              (showDelta && state.changed ? ' is-updated' : '') +
              (onFinal ? ' is-optimal' : '')
            }
          >
            <div className="rt-node-head">
              <strong>{router.id}</strong>
              {kind === 'random' && <em className="rt-rank-chip">#{rank}</em>}
              <span className="rt-node-dist">{fmtSimple(shownDist)}</span>
            </div>
            {showDelta && <span className="rt-node-sub">{state.changed ? 'Cheaper!' : 'Kept'}</span>}
          </button>
        );
      })}

      {model.allLinks.map(link => {
        const isDisabled = disabledSet.has(link.id);
        const isActive = state?.edge === link.id;
        const isSelected = selectedLink === link.id;
        const isFinal = finalEdgeSet.has(link.id);
        const isParent = parentSet.has(link.id);
        const isExpanded = isActive || isSelected;

        return (
          <button
            key={link.id}
            ref={el => {
              labelRefs.current[`link-${link.id}`] = el;
            }}
            type="button"
            onClick={() => onSelectLink?.(link.id)}
            aria-label={`Road ${ROUTERS[link.u].id} to ${ROUTERS[link.v].id}, cost ${link.w}${isDisabled ? ', closed' : ''}`}
            className={
              'rt-link-chip' +
              (isExpanded ? ' is-expanded' : '') +
              (isDisabled ? ' is-disabled' : isActive ? ' is-active' : isFinal ? ' is-optimal' : isParent ? ' is-path' : '')
            }
          >
            {isDisabled ? (
              <span>×</span>
            ) : isExpanded ? (
              <>
                <small>
                  {ROUTERS[link.u].id}→{ROUTERS[link.v].id}
                </small>
                <strong>{link.w}</strong>
              </>
            ) : (
              <strong>{link.w}</strong>
            )}
          </button>
        );
      })}
    </div>
  );
}

export function RoutingMathGraph({ model, state, stepDescriptor, order = [0, 2, 3, 4, 1], kind = 'random', selectedLink, onSelectLink }) {
  const pts = [
    [115, 195], // Home
    [340, 82],  // Top
    [340, 305], // Bottom
    [575, 195], // Bridge
    [775, 195], // Website
  ];
  const disabledSet = new Set(model.disabledIds);
  const parentSet = new Set((state?.parents || []).filter(Boolean));
  const finalRoute = stepDescriptor?.finalRoute;
  const finalEdgeSet = new Set(state?.done && finalRoute?.reachable ? finalRoute.edgeIds : []);
  const fmtSimple = val => (Number.isFinite(val) ? String(Math.round(val * 100) / 100) : '?');

  return (
    <div className="pl-math-graph rt-math-graph">
      <svg viewBox="0 0 885 390" role="img" aria-label="2D road map with 5 stations and 6 weighted roads">
        <defs>
          {[
            ['idle', '#98a6b5'],
            ['active', '#2b6cb0'],
            ['path', '#1b8763'],
            ['disabled', '#c8423c'],
          ].map(([name, fill]) => (
            <marker
              key={name}
              id={`rt-arrow-${name}`}
              viewBox="0 0 10 10"
              refX="8.5"
              refY="5"
              markerWidth="6.5"
              markerHeight="6.5"
              orient="auto-start-reverse"
            >
              <path d="M 0 0 L 10 5 L 0 10 z" fill={fill} />
            </marker>
          ))}
        </defs>
        {model.allLinks.map(link => {
          const [a, b] = [pts[link.u], pts[link.v]];
          const dx = b[0] - a[0];
          const dy = b[1] - a[1];
          const len = Math.hypot(dx, dy);
          const sx = a[0] + (dx / len) * 38;
          const sy = a[1] + (dy / len) * 38;
          const ex = b[0] - (dx / len) * 44;
          const ey = b[1] - (dy / len) * 44;
          const isBottomDirect = link.id === 'bottom-website';
          const mx = (sx + ex) / 2;
          const my = (sy + ey) / 2 + (isBottomDirect ? 58 : -10);
          const isDisabled = disabledSet.has(link.id);
          const status = isDisabled
            ? 'disabled'
            : state?.edge === link.id || selectedLink === link.id
              ? 'active'
              : finalEdgeSet.has(link.id) || parentSet.has(link.id)
                ? 'path'
                : 'idle';
          return (
            <g
              key={link.id}
              className={`rt-svg-edge is-${status}`}
              onClick={() => onSelectLink?.(link.id)}
              style={{ cursor: 'pointer' }}
            >
              <path
                d={`M ${sx} ${sy} Q ${mx} ${my} ${ex} ${ey}`}
                fill="none"
                strokeDasharray={isDisabled ? '5 5' : undefined}
                markerEnd={isDisabled ? undefined : `url(#rt-arrow-${status})`}
              />
              <circle cx={mx} cy={isBottomDirect ? my - 22 : my} r="15" />
              <text x={mx} y={(isBottomDirect ? my - 22 : my) + 4}>
                {isDisabled ? '×' : link.w}
              </text>
            </g>
          );
        })}
        {ROUTERS.map((router, i) => {
          const [x, y] = pts[i];
          const rank = order.indexOf(i) + 1;
          const isOptimal = state?.done && finalRoute?.reachable && finalRoute.nodeIndices.includes(i);
          const isActive = state?.v === i && (state?.eventType === 'relax' || state?.eventType === 'cycle-check');
          return (
            <g key={router.id} className={'rt-svg-node' + (isOptimal ? ' is-optimal' : isActive ? ' is-active' : '')}>
              <circle cx={x} cy={y} r="34" />
              <text className="rt-svg-id" x={x} y={y - 3}>
                {router.id}
              </text>
              <text className="rt-svg-dist" x={x} y={y + 15}>
                {fmtSimple(state?.d?.[i])}
              </text>
              {kind === 'random' && (
                <text className="rt-svg-name" x={x} y={y + 50}>
                  #{rank}
                </text>
              )}
            </g>
          );
        })}
      </svg>
    </div>
  );
}

export default function RoutingScene(props) {
  const isGraph = props.view === 'graph';
  return (
    <div className="pl-scene-wrapper">
      <div className="pl-layer-3d" hidden={isGraph}>
        <SimpleNetworkScene {...props} visible={!isGraph} />
      </div>
      {isGraph && (
        <div className="pl-layer-2d">
          <RoutingMathGraph
            model={props.model}
            state={props.state}
            stepDescriptor={props.stepDescriptor}
            order={props.order}
            kind={props.kind}
            selectedLink={props.selectedLink}
            onSelectLink={props.onSelectLink}
          />
        </div>
      )}
    </div>
  );
}
