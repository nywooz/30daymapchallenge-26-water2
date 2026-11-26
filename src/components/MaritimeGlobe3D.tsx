import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  LayerVisibility,
  OsmBaseStyle,
  PerformanceMetrics,
  SpatialCluster,
  Vessel,
  VesselCategory,
  VesselState,
} from '../types/maritime';
import {
  LAND_POLYGONS,
  MARITIME_ZONES,
  SENSOR_STATIONS,
  SHIPPING_CORRIDORS,
} from '../data/coastlines';
import { interpolateVesselState } from '../data/vesselSimulation';
import { computeGeoClusters } from '../utils/spatialAnalytics';

interface MaritimeGlobe3DProps {
  vessels: Vessel[];
  timeHour: number;
  layers: LayerVisibility;
  osmBaseStyle: OsmBaseStyle;
  onChangeOsmBaseStyle: (style: OsmBaseStyle) => void;
  matchedVesselIds: Set<string> | null;
  selectedVesselId: string | null;
  onSelectVessel: (id: string | null) => void;
  onMetricsUpdate: (metrics: PerformanceMetrics) => void;
  canvasRefOut?: React.MutableRefObject<HTMLCanvasElement | null>;
}

const GLOBE_RADIUS = 10;
const DEG2RAD = Math.PI / 180;
const MAX_MERC_LAT = 85.05112878;

// Regional z=6 OSM patch covering UK, Ireland, English Channel & Bay of Biscay
const PATCH_Z = 6;
const PATCH_TX_START = 29;
const PATCH_TX_END = 32; // 4 tiles wide: lon [-16.875, 5.625]
const PATCH_TY_START = 20;
const PATCH_TY_END = 22; // 3 tiles tall: lat [45.0890, 55.7766]

function tileXToLon(tx: number, z: number): number {
  return (tx / Math.pow(2, z)) * 360 - 180;
}

function tileYToLat(ty: number, z: number): number {
  const n = Math.PI - (2 * Math.PI * ty) / Math.pow(2, z);
  return (180 / Math.PI) * Math.atan(0.5 * (Math.exp(n) - Math.exp(-n)));
}

function latToMercatorNormY(latDeg: number): number {
  const clamped = Math.max(-MAX_MERC_LAT, Math.min(MAX_MERC_LAT, latDeg));
  const rad = clamped * DEG2RAD;
  return (1 - Math.log(Math.tan(rad) + 1 / Math.cos(rad)) / Math.PI) / 2;
}

// Reusable math scratch objects (zero GC in render loop)
const _pos = new THREE.Vector3();
const _up = new THREE.Vector3();
const _east = new THREE.Vector3();
const _north = new THREE.Vector3();
const _forward = new THREE.Vector3();
const _right = new THREE.Vector3();
const _mat4 = new THREE.Matrix4();
const _basis = new THREE.Matrix4();
const _quat = new THREE.Quaternion();
const _scale = new THREE.Vector3();
const _color = new THREE.Color();

const CATEGORY_HEX: Record<VesselCategory, number> = {
  cargo: 0x38bdf8,
  tanker: 0xfb923c,
  fishing: 0x34d399,
  passenger: 0xa78bfa,
  patrol: 0x22d3ee,
  pleasure: 0x94a3b8,
};

function latLonToVec3(
  lon: number,
  lat: number,
  radius: number,
  out = new THREE.Vector3()
): THREE.Vector3 {
  const phi = (90 - lat) * DEG2RAD;
  const theta = (lon + 180) * DEG2RAD;
  out.x = -radius * Math.sin(phi) * Math.cos(theta);
  out.y = radius * Math.cos(phi);
  out.z = radius * Math.sin(phi) * Math.sin(theta);
  return out;
}

function drawFallbackBase(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  isDark: boolean
) {
  const grad = ctx.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0, isDark ? '#071224' : '#9cc7d9');
  grad.addColorStop(0.5, isDark ? '#0b1e38' : '#aad3df');
  grad.addColorStop(1, isDark ? '#071224' : '#9cc7d9');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  const toXY = (lon: number, lat: number): [number, number] => [
    ((lon + 180) / 360) * w,
    ((90 - lat) / 180) * h,
  ];

  ctx.fillStyle = isDark ? '#142238' : '#efe9df';
  ctx.strokeStyle = isDark ? '#2b4368' : '#b8b0a0';
  ctx.lineWidth = 1.2;
  for (const land of LAND_POLYGONS) {
    ctx.beginPath();
    land.coordinates.forEach(([lon, lat], i) => {
      const [x, y] = toXY(lon, lat);
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }
}

function warpGlobalMercatorToEquirect(
  mercCanvas: HTMLCanvasElement,
  eqCanvas: HTMLCanvasElement,
  isDark: boolean
) {
  const ctx = eqCanvas.getContext('2d');
  if (!ctx) return;
  const w = eqCanvas.width;
  const h = eqCanvas.height;
  const mw = mercCanvas.width;
  const mh = mercCanvas.height;

  drawFallbackBase(ctx, w, h, isDark);

  ctx.save();
  if (isDark) {
    ctx.filter =
      'invert(0.93) hue-rotate(190deg) saturate(0.52) brightness(0.84) contrast(1.14)';
  }
  for (let y = 0; y < h; y++) {
    const lat = 90 - ((y + 0.5) / h) * 180;
    if (Math.abs(lat) > MAX_MERC_LAT) continue;
    const mercNormY = latToMercatorNormY(lat);
    const srcY = Math.max(0, Math.min(mh - 1, Math.floor(mercNormY * mh)));
    ctx.drawImage(mercCanvas, 0, srcY, mw, 1, 0, y, w, 1);
  }
  ctx.restore();
}

function warpRegionalMercatorToEquirect(
  mercCanvas: HTMLCanvasElement,
  eqCanvas: HTMLCanvasElement,
  latMax: number,
  latMin: number,
  mercNormTop: number,
  mercNormBottom: number,
  isDark: boolean
) {
  const ctx = eqCanvas.getContext('2d');
  if (!ctx) return;
  const w = eqCanvas.width;
  const h = eqCanvas.height;
  const mw = mercCanvas.width;
  const mh = mercCanvas.height;

  ctx.clearRect(0, 0, w, h);
  ctx.save();
  if (isDark) {
    ctx.filter =
      'invert(0.93) hue-rotate(190deg) saturate(0.52) brightness(0.84) contrast(1.14)';
  }
  const mercSpan = mercNormBottom - mercNormTop;
  for (let y = 0; y < h; y++) {
    const lat = latMax - ((y + 0.5) / h) * (latMax - latMin);
    const mercNormY = latToMercatorNormY(lat);
    const localNorm = (mercNormY - mercNormTop) / mercSpan;
    const srcY = Math.max(0, Math.min(mh - 1, Math.floor(localNorm * mh)));
    ctx.drawImage(mercCanvas, 0, srcY, mw, 1, 0, y, w, 1);
  }
  ctx.restore();
}

function createVesselHullGeometry(): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(0, 0.14);
  shape.lineTo(0.055, -0.02);
  shape.lineTo(0.045, -0.12);
  shape.lineTo(-0.045, -0.12);
  shape.lineTo(-0.055, -0.02);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.032,
    bevelEnabled: true,
    bevelThickness: 0.008,
    bevelSize: 0.008,
    bevelSegments: 2,
  });
  geo.rotateX(-Math.PI / 2);
  geo.center();
  return geo;
}

interface CameraPreset {
  id: string;
  label: string;
  lon: number;
  lat: number;
  distance: number;
}

const CAMERA_PRESETS: CameraPreset[] = [
  { id: 'celtic', label: 'Celtic & Bristol', lon: -5.4, lat: 50.2, distance: 12.6 },
  { id: 'approaches', label: 'Western Approaches', lon: -8.0, lat: 49.5, distance: 13.4 },
  { id: 'channel', label: 'English Channel', lon: -1.8, lat: 50.1, distance: 12.4 },
  { id: 'atlantic', label: 'North Atlantic', lon: -10.0, lat: 48.0, distance: 21.5 },
];

export const MaritimeGlobe3D: React.FC<MaritimeGlobe3DProps> = ({
  vessels,
  timeHour,
  layers,
  osmBaseStyle,
  onChangeOsmBaseStyle,
  matchedVesselIds,
  selectedVesselId,
  onSelectVessel,
  onMetricsUpdate,
  canvasRefOut,
}) => {
  const mountRef = useRef<HTMLDivElement | null>(null);

  const stateRef = useRef({
    vessels,
    timeHour,
    layers,
    osmBaseStyle,
    matchedVesselIds,
    selectedVesselId,
  });
  stateRef.current = {
    vessels,
    timeHour,
    layers,
    osmBaseStyle,
    matchedVesselIds,
    selectedVesselId,
  };

  const callbacksRef = useRef({ onSelectVessel, onMetricsUpdate });
  callbacksRef.current = { onSelectVessel, onMetricsUpdate };

  const [activePreset, setActivePreset] = useState<string>('celtic');
  const [webglFallback, setWebglFallback] = useState<string | null>(null);
  const [osmTilesLoaded, setOsmTilesLoaded] = useState<number>(0);

  const presetTriggerRef = useRef<{
    active: boolean;
    camPos: THREE.Vector3;
    target: THREE.Vector3;
  }>({
    active: false,
    camPos: new THREE.Vector3(),
    target: new THREE.Vector3(),
  });

  const rewarpTexturesRef = useRef<((style: OsmBaseStyle) => void) | null>(null);

  const applyCameraPreset = (preset: CameraPreset) => {
    setActivePreset(preset.id);
    const surfaceNormal = latLonToVec3(preset.lon, preset.lat, 1).normalize();
    const offsetLat = Math.max(-75, preset.lat - (preset.distance - GLOBE_RADIUS) * 1.45);
    const camVec = latLonToVec3(preset.lon, offsetLat, preset.distance);
    const lookVec = surfaceNormal.multiplyScalar(GLOBE_RADIUS * 0.96);

    presetTriggerRef.current = {
      active: true,
      camPos: camVec,
      target: lookVec,
    };
  };

  // Re-tint cached OSM canvases immediately when osmBaseStyle changes
  useEffect(() => {
    rewarpTexturesRef.current?.(osmBaseStyle);
  }, [osmBaseStyle]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = (() => {
      try {
        const gl = document.createElement('canvas').getContext('webgl2');
        if (!gl) return true;
        const ext = gl.getExtension('WEBGL_debug_renderer_info');
        const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
        const gpu = String(gl.getParameter(param));
        gl.getExtension('WEBGL_lose_context')?.loseContext();
        return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
      } catch {
        return true;
      }
    })();

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        powerPreference: 'high-performance',
        preserveDrawingBuffer: true,
      });
    } catch {
      setWebglFallback('WebGL context unavailable in this browser session.');
      return;
    }

    const width = Math.max(320, container.clientWidth);
    const height = Math.max(300, container.clientHeight);
    renderer.setSize(width, height);
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.shadowMap.enabled = false;

    container.appendChild(renderer.domElement);
    if (canvasRefOut) {
      canvasRefOut.current = renderer.domElement;
    }

    const handleContextLost = (e: Event) => {
      e.preventDefault();
      setWebglFallback('WebGL context lost — waiting for GPU recovery.');
    };
    const handleContextRestored = () => setWebglFallback(null);
    renderer.domElement.addEventListener('webglcontextlost', handleContextLost);
    renderer.domElement.addEventListener('webglcontextrestored', handleContextRestored);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x050912);
    scene.fog = new THREE.FogExp2(0x050912, 0.014);

    const pmrem = new THREE.PMREMGenerator(renderer);
    scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    const camera = new THREE.PerspectiveCamera(42, width / height, 0.1, 150);
    const initCam = latLonToVec3(-5.4, 45.2, 13.4);
    const initLook = latLonToVec3(-5.4, 50.2, GLOBE_RADIUS * 0.96);
    camera.position.copy(initCam);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.copy(initLook);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.06;
    controls.minDistance = 10.6;
    controls.maxDistance = 32;
    controls.rotateSpeed = 0.55;
    controls.zoomSpeed = 0.75;
    controls.update();

    controls.addEventListener('start', () => {
      presetTriggerRef.current.active = false;
    });

    // Lighting rig
    const hemiLight = new THREE.HemisphereLight(0x93c5fd, 0x0f172a, 1.05);
    scene.add(hemiLight);
    const keyLight = new THREE.DirectionalLight(0xfff6e5, 1.45);
    keyLight.position.set(-18, 22, 16);
    scene.add(keyLight);
    const rimLight = new THREE.DirectionalLight(0x22d3ee, 0.55);
    rimLight.position.set(16, -8, -18);
    scene.add(rimLight);

    // ------------------------------------------------------------------
    // OpenStreetMap Multi-Resolution Globe Textures (z=2 Global + z=6 Regional)
    // ------------------------------------------------------------------
    const globalMercCanvas = document.createElement('canvas');
    globalMercCanvas.width = 1024;
    globalMercCanvas.height = 1024;
    const globalMercCtx = globalMercCanvas.getContext('2d')!;

    const globalEqCanvas = document.createElement('canvas');
    globalEqCanvas.width = 2048;
    globalEqCanvas.height = 1024;
    const globalEqCtx = globalEqCanvas.getContext('2d')!;
    drawFallbackBase(
      globalEqCtx,
      2048,
      1024,
      stateRef.current.osmBaseStyle === 'dark_nautical'
    );

    const globeTex = new THREE.CanvasTexture(globalEqCanvas);
    globeTex.colorSpace = THREE.SRGBColorSpace;
    globeTex.anisotropy = renderer.capabilities.getMaxAnisotropy();

    const globeGeo = new THREE.SphereGeometry(GLOBE_RADIUS, 96, 64);
    const globeMat = new THREE.MeshStandardMaterial({
      map: globeTex,
      roughness: 0.72,
      metalness: 0.08,
    });
    const globeMesh = new THREE.Mesh(globeGeo, globeMat);
    scene.add(globeMesh);

    // Regional z=6 OSM patch covering UK, Ireland, Bristol Channel, France
    const patchCols = PATCH_TX_END - PATCH_TX_START + 1;
    const patchRows = PATCH_TY_END - PATCH_TY_START + 1;
    const patchMercCanvas = document.createElement('canvas');
    patchMercCanvas.width = patchCols * 256;
    patchMercCanvas.height = patchRows * 256;
    const patchMercCtx = patchMercCanvas.getContext('2d')!;

    const patchEqCanvas = document.createElement('canvas');
    patchEqCanvas.width = patchCols * 256;
    patchEqCanvas.height = patchRows * 256;

    const patchLonMin = tileXToLon(PATCH_TX_START, PATCH_Z);
    const patchLonMax = tileXToLon(PATCH_TX_END + 1, PATCH_Z);
    const patchLatMax = tileYToLat(PATCH_TY_START, PATCH_Z);
    const patchLatMin = tileYToLat(PATCH_TY_END + 1, PATCH_Z);
    const patchMercTop = latToMercatorNormY(patchLatMax);
    const patchMercBot = latToMercatorNormY(patchLatMin);

    const patchTex = new THREE.CanvasTexture(patchEqCanvas);
    patchTex.colorSpace = THREE.SRGBColorSpace;
    patchTex.anisotropy = renderer.capabilities.getMaxAnisotropy();

    const phiStart = (patchLonMin + 180) * DEG2RAD;
    const phiLength = (patchLonMax - patchLonMin) * DEG2RAD;
    const thetaStart = (90 - patchLatMax) * DEG2RAD;
    const thetaLength = (patchLatMax - patchLatMin) * DEG2RAD;

    const patchGeo = new THREE.SphereGeometry(
      GLOBE_RADIUS + 0.005,
      48,
      36,
      phiStart,
      phiLength,
      thetaStart,
      thetaLength
    );
    const patchMat = new THREE.MeshStandardMaterial({
      map: patchTex,
      transparent: true,
      roughness: 0.68,
      metalness: 0.08,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
    const patchMesh = new THREE.Mesh(patchGeo, patchMat);
    patchMesh.visible = false;
    scene.add(patchMesh);

    // Spherical Heatmap Overlay Patch (same regional bounds)
    const heatCanvas = document.createElement('canvas');
    heatCanvas.width = 256;
    heatCanvas.height = 192;
    const heatTex = new THREE.CanvasTexture(heatCanvas);
    heatTex.colorSpace = THREE.SRGBColorSpace;
    const heatGeo = new THREE.SphereGeometry(
      GLOBE_RADIUS + 0.011,
      48,
      36,
      phiStart,
      phiLength,
      thetaStart,
      thetaLength
    );
    const heatMat = new THREE.MeshBasicMaterial({
      map: heatTex,
      transparent: true,
      depthWrite: false,
    });
    const heatMesh = new THREE.Mesh(heatGeo, heatMat);
    heatMesh.visible = false;
    scene.add(heatMesh);

    let hasGlobalTiles = false;
    let hasPatchTiles = false;
    let disposed = false;

    const rewarpAll = (style: OsmBaseStyle) => {
      const isDark = style === 'dark_nautical';
      if (hasGlobalTiles) {
        warpGlobalMercatorToEquirect(globalMercCanvas, globalEqCanvas, isDark);
        globeTex.needsUpdate = true;
      } else {
        drawFallbackBase(globalEqCtx, 2048, 1024, isDark);
        globeTex.needsUpdate = true;
      }
      if (hasPatchTiles) {
        warpRegionalMercatorToEquirect(
          patchMercCanvas,
          patchEqCanvas,
          patchLatMax,
          patchLatMin,
          patchMercTop,
          patchMercBot,
          isDark
        );
        patchTex.needsUpdate = true;
        patchMesh.visible = true;
      }
    };
    rewarpTexturesRef.current = rewarpAll;

    // Stream z=2 global OSM tiles (16 tiles)
    let loadedCount = 0;
    for (let ty = 0; ty < 4; ty++) {
      for (let tx = 0; tx < 4; tx++) {
        const img = new Image();
        img.crossOrigin = 'anonymous';
        img.onload = () => {
          if (disposed) return;
          globalMercCtx.drawImage(img, tx * 256, ty * 256, 256, 256);
          hasGlobalTiles = true;
          loadedCount++;
          setOsmTilesLoaded(loadedCount);
          warpGlobalMercatorToEquirect(
            globalMercCanvas,
            globalEqCanvas,
            stateRef.current.osmBaseStyle === 'dark_nautical'
          );
          globeTex.needsUpdate = true;
        };
        img.src = `https://tile.openstreetmap.org/2/${tx}/${ty}.png`;
      }
    }

    // Stream z=6 regional OSM tiles (12 tiles over UK/Ireland/Channel)
    for (let ty = PATCH_TY_START; ty <= PATCH_TY_END; ty++) {
      for (let tx = PATCH_TX_START; tx <= PATCH_TX_END; tx++) {
        const img = new Image();
        img.crossOrigin = 'anonymous';
        img.onload = () => {
          if (disposed) return;
          const dx = (tx - PATCH_TX_START) * 256;
          const dy = (ty - PATCH_TY_START) * 256;
          patchMercCtx.drawImage(img, dx, dy, 256, 256);
          hasPatchTiles = true;
          loadedCount++;
          setOsmTilesLoaded(loadedCount);
          warpRegionalMercatorToEquirect(
            patchMercCanvas,
            patchEqCanvas,
            patchLatMax,
            patchLatMin,
            patchMercTop,
            patchMercBot,
            stateRef.current.osmBaseStyle === 'dark_nautical'
          );
          patchTex.needsUpdate = true;
          patchMesh.visible = true;
        };
        img.src = `https://tile.openstreetmap.org/${PATCH_Z}/${tx}/${ty}.png`;
      }
    }

    // Atmospheric rim halo
    const atmosGeo = new THREE.SphereGeometry(GLOBE_RADIUS * 1.022, 64, 48);
    const atmosMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.05,
      side: THREE.BackSide,
      depthWrite: false,
    });
    const atmosMesh = new THREE.Mesh(atmosGeo, atmosMat);
    scene.add(atmosMesh);

    // Shipping Corridors on Sphere
    const corridorsGroup = new THREE.Group();
    const corridorMat = new THREE.LineBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.42,
    });
    for (const corridor of SHIPPING_CORRIDORS) {
      const pts = corridor.points.map(([lon, lat]) =>
        latLonToVec3(lon, lat, GLOBE_RADIUS + 0.018)
      );
      corridorsGroup.add(
        new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), corridorMat)
      );
    }
    scene.add(corridorsGroup);

    // Maritime Zones (MPA, TSS, EEZ)
    const zonesGroup = new THREE.Group();
    for (const zone of MARITIME_ZONES) {
      const pts = zone.polygon.map(([lon, lat]) =>
        latLonToVec3(lon, lat, GLOBE_RADIUS + 0.022)
      );
      const geo = new THREE.BufferGeometry().setFromPoints(pts);
      const mat = new THREE.LineBasicMaterial({
        color:
          zone.type === 'mpa'
            ? 0x34d399
            : zone.type === 'tss'
            ? 0xf59e0b
            : 0x64748b,
        transparent: true,
        opacity: zone.type === 'eez' ? 0.35 : 0.88,
      });
      zonesGroup.add(new THREE.Line(geo, mat));
    }
    scene.add(zonesGroup);

    // 3D Sensor Coverage Volumes (Coastal Radar Domes + Composite LEO Satellite)
    const sensorsGroup = new THREE.Group();
    const domeGeos: THREE.BufferGeometry[] = [];
    const domeMats: THREE.Material[] = [];

    for (const sensor of SENSOR_STATIONS) {
      if (sensor.kind === 'leo_satellite') continue;
      const arcRadiusRad = (sensor.rangeNm / 60) * DEG2RAD;
      const chordRadius = GLOBE_RADIUS * Math.sin(arcRadiusRad);
      const domeGeo = new THREE.SphereGeometry(
        chordRadius,
        24,
        14,
        0,
        Math.PI * 2,
        0,
        Math.PI * 0.5
      );
      const domeMat = new THREE.MeshPhysicalMaterial({
        color: sensor.kind === 'coastal_radar' ? 0x22d3ee : 0xa78bfa,
        transparent: true,
        opacity: 0.14,
        roughness: 0.25,
        metalness: 0.1,
        depthWrite: false,
        side: THREE.DoubleSide,
      });
      domeGeos.push(domeGeo);
      domeMats.push(domeMat);

      const domeMesh = new THREE.Mesh(domeGeo, domeMat);
      const surfacePt = latLonToVec3(sensor.lon, sensor.lat, GLOBE_RADIUS);
      const normal = surfacePt.clone().normalize();
      domeMesh.position.copy(surfacePt);
      domeMesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), normal);
      sensorsGroup.add(domeMesh);

      const ringGeo = new THREE.RingGeometry(chordRadius * 0.96, chordRadius, 48);
      ringGeo.rotateX(-Math.PI / 2);
      const ringMat = new THREE.MeshBasicMaterial({
        color: sensor.kind === 'coastal_radar' ? 0x22d3ee : 0xa78bfa,
        transparent: true,
        opacity: 0.5,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      domeGeos.push(ringGeo);
      domeMats.push(ringMat);
      const ringMesh = new THREE.Mesh(ringGeo, ringMat);
      ringMesh.position.copy(normal.clone().multiplyScalar(GLOBE_RADIUS + 0.018));
      ringMesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), normal);
      sensorsGroup.add(ringMesh);
    }

    // 5-Part Composite LEO Satellite + 3D Swath Cone
    const satGroup = new THREE.Group();
    const satBusMat = new THREE.MeshStandardMaterial({
      color: 0xe2e8f0,
      metalness: 0.85,
      roughness: 0.22,
    });
    const satSolarMat = new THREE.MeshStandardMaterial({
      color: 0x1d4ed8,
      metalness: 0.65,
      roughness: 0.18,
    });
    const satBus = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.14, 0.22), satBusMat);
    const solarLeft = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.015, 0.14), satSolarMat);
    solarLeft.position.set(-0.36, 0, 0);
    const solarRight = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.015, 0.14), satSolarMat);
    solarRight.position.set(0.36, 0, 0);
    const dish = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.07, 16), satBusMat);
    dish.position.set(0, -0.1, 0);
    const swathConeGeo = new THREE.ConeGeometry(1.15, 1.85, 32, 1, true);
    const swathConeMat = new THREE.MeshBasicMaterial({
      color: 0x22d3ee,
      transparent: true,
      opacity: 0.12,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const swathCone = new THREE.Mesh(swathConeGeo, swathConeMat);
    swathCone.position.set(0, -0.95, 0);
    satGroup.add(satBus, solarLeft, solarRight, dish, swathCone);
    sensorsGroup.add(satGroup);
    scene.add(sensorsGroup);

    // GPU Instanced Vessel Fleet
    const MAX_INSTANCES = 2500;
    const hullGeo = createVesselHullGeometry();
    const hullMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.35,
      metalness: 0.3,
    });
    const instancedVessels = new THREE.InstancedMesh(hullGeo, hullMat, MAX_INSTANCES);
    instancedVessels.frustumCulled = false;
    instancedVessels.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    scene.add(instancedVessels);

    // GPU Instanced 3D Spatial Cluster Beacons
    const MAX_CLUSTERS = 512;
    const clusterGeo = new THREE.CylinderGeometry(0.08, 0.11, 0.24, 18);
    clusterGeo.translate(0, 0.12, 0);
    const clusterMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.28,
      metalness: 0.35,
    });
    const instancedClusters = new THREE.InstancedMesh(
      clusterGeo,
      clusterMat,
      MAX_CLUSTERS
    );
    instancedClusters.frustumCulled = false;
    instancedClusters.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    scene.add(instancedClusters);

    // Elevated 3D Tracks Group
    const tracksGroup = new THREE.Group();
    scene.add(tracksGroup);

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    // Raycasting for clicking both 3D clusters and individual 3D vessels
    const raycaster = new THREE.Raycaster();
    const pointerNdc = new THREE.Vector2();
    let pointerDownPos = { x: 0, y: 0 };
    let activeSinglesList: VesselState[] = [];
    let activeClustersList: SpatialCluster[] = [];

    const onPointerDown = (e: PointerEvent) => {
      pointerDownPos = { x: e.clientX, y: e.clientY };
    };
    const onPointerUp = (e: PointerEvent) => {
      if (Math.hypot(e.clientX - pointerDownPos.x, e.clientY - pointerDownPos.y) > 5) {
        return;
      }
      const rect = renderer.domElement.getBoundingClientRect();
      pointerNdc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointerNdc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointerNdc, camera);

      // Check 3D clusters first -> fly closer into cluster
      if (instancedClusters.count > 0) {
        const clsHits = raycaster.intersectObject(instancedClusters, false);
        if (clsHits.length > 0 && clsHits[0].instanceId !== undefined) {
          const hitCluster = activeClustersList[clsHits[0].instanceId];
          if (hitCluster) {
            const dist = Math.max(11.2, camera.position.length() - 2.0);
            const offsetLat = Math.max(-75, hitCluster.lat - (dist - GLOBE_RADIUS) * 1.3);
            presetTriggerRef.current = {
              active: true,
              camPos: latLonToVec3(hitCluster.lon, offsetLat, dist),
              target: latLonToVec3(hitCluster.lon, hitCluster.lat, GLOBE_RADIUS * 0.96),
            };
            return;
          }
        }
      }

      const hits = raycaster.intersectObject(instancedVessels, false);
      if (hits.length > 0 && hits[0].instanceId !== undefined) {
        const hitState = activeSinglesList[hits[0].instanceId];
        if (hitState) {
          callbacksRef.current.onSelectVessel(hitState.vessel.id);
          return;
        }
      }
      callbacksRef.current.onSelectVessel(null);
    };

    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    renderer.domElement.addEventListener('pointerup', onPointerUp);

    const ro = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const w = Math.max(320, Math.floor(entry.contentRect.width));
        const h = Math.max(300, Math.floor(entry.contentRect.height));
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        renderer.setSize(w, h);
      }
    });
    ro.observe(container);

    let frameId = 0;
    const clock = new THREE.Clock();
    let lastTracksKey = '';
    let lastHeatKey = '';
    let lastPerfTime = performance.now();
    let frameCount = 0;
    let currentFps = 60;

    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed) return;
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    }

    function updateDynamicScene(delta: number) {
      const {
        vessels: curVessels,
        timeHour: curHour,
        layers: curLayers,
        matchedVesselIds: curMatched,
        selectedVesselId: curSelected,
      } = stateRef.current;

      zonesGroup.visible = curLayers.zones;
      sensorsGroup.visible = curLayers.sensors;
      corridorsGroup.visible = curLayers.corridors;
      tracksGroup.visible = curLayers.tracks || curSelected !== null;
      heatMesh.visible = curLayers.heatmap;

      // Update LEO Satellite orbital position
      const cycle = (curHour * 1.35) % 24;
      const satLon = -11.5 + (cycle / 24) * 14.0;
      const satLat = 53.5 - (cycle / 24) * 6.5;
      latLonToVec3(satLon, satLat, GLOBE_RADIUS + 1.85, _pos);
      satGroup.position.copy(_pos);
      _up.copy(_pos).normalize();
      satGroup.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), _up);

      // Camera preset exponential damping
      if (presetTriggerRef.current.active) {
        const lambda = 4.5;
        camera.position.x = THREE.MathUtils.damp(
          camera.position.x,
          presetTriggerRef.current.camPos.x,
          lambda,
          delta
        );
        camera.position.y = THREE.MathUtils.damp(
          camera.position.y,
          presetTriggerRef.current.camPos.y,
          lambda,
          delta
        );
        camera.position.z = THREE.MathUtils.damp(
          camera.position.z,
          presetTriggerRef.current.camPos.z,
          lambda,
          delta
        );
        controls.target.x = THREE.MathUtils.damp(
          controls.target.x,
          presetTriggerRef.current.target.x,
          lambda,
          delta
        );
        controls.target.y = THREE.MathUtils.damp(
          controls.target.y,
          presetTriggerRef.current.target.y,
          lambda,
          delta
        );
        controls.target.z = THREE.MathUtils.damp(
          controls.target.z,
          presetTriggerRef.current.target.z,
          lambda,
          delta
        );
        if (camera.position.distanceTo(presetTriggerRef.current.camPos) < 0.03) {
          presetTriggerRef.current.active = false;
        }
      }

      controls.update();

      const computeStart = performance.now();
      const count = Math.min(curVessels.length, MAX_INSTANCES);
      const allStates: VesselState[] = [];
      for (let i = 0; i < count; i++) {
        allStates.push(interpolateVesselState(curVessels[i], curHour, false));
      }

      // Compute 3D spatial clusters when Clusters layer is on and camera isn't zoomed tightly in
      const camDist = camera.position.length();
      const shouldCluster =
        curLayers.clusters && !curLayers.heatmap && camDist > 11.9;

      let clusters: SpatialCluster[] = [];
      let singles: VesselState[] = allStates;

      if (shouldCluster) {
        const toCluster: VesselState[] = [];
        const keepSeparate: VesselState[] = [];
        for (const st of allStates) {
          const keep =
            st.vessel.id === curSelected ||
            (curMatched !== null && curMatched.has(st.vessel.id));
          if (keep) keepSeparate.push(st);
          else toCluster.push(st);
        }
        const cellDeg = camDist > 16 ? 1.8 : 1.0;
        const res = computeGeoClusters(toCluster, cellDeg, cellDeg * 0.72);
        clusters = res.clusters;
        singles = [...res.singles, ...keepSeparate];
      }

      activeSinglesList = singles;
      activeClustersList = clusters;

      // Update 3D Cluster Beacons InstancedMesh
      const clusterCount = Math.min(clusters.length, MAX_CLUSTERS);
      instancedClusters.count = clusterCount;
      for (let i = 0; i < clusterCount; i++) {
        const cls = clusters[i];
        latLonToVec3(cls.lon, cls.lat, GLOBE_RADIUS + 0.015, _pos);
        _up.copy(_pos).normalize();
        _quat.setFromUnitVectors(new THREE.Vector3(0, 1, 0), _up);
        const radiusScale = Math.min(2.0, 0.7 + Math.sqrt(cls.count) * 0.25);
        const heightScale = Math.min(2.6, 0.55 + Math.sqrt(cls.count) * 0.35);
        _scale.set(radiusScale, heightScale, radiusScale);
        _mat4.compose(_pos, _quat, _scale);
        instancedClusters.setMatrixAt(i, _mat4);
        if (curMatched !== null) {
          _color.setHex(0x334155);
        } else if (cls.anomalyCount > 0) {
          _color.setHex(0xf59e0b);
        } else {
          _color.setHex(0x22d3ee);
        }
        instancedClusters.setColorAt(i, _color);
      }
      instancedClusters.instanceMatrix.needsUpdate = true;
      if (instancedClusters.instanceColor) {
        instancedClusters.instanceColor.needsUpdate = true;
      }

      // Update Individual Vessel Hulls InstancedMesh
      const singleCount = Math.min(singles.length, MAX_INSTANCES);
      instancedVessels.count = singleCount;
      for (let i = 0; i < singleCount; i++) {
        const st = singles[i];
        const v = st.vessel;
        latLonToVec3(st.lon, st.lat, GLOBE_RADIUS + 0.032, _pos);

        _up.copy(_pos).normalize();
        _east.set(0, 1, 0).cross(_up);
        if (_east.lengthSq() < 1e-6) _east.set(1, 0, 0);
        _east.normalize();
        _north.copy(_up).cross(_east).normalize();

        const hRad = st.headingDeg * DEG2RAD;
        _forward
          .copy(_north)
          .multiplyScalar(Math.cos(hRad))
          .addScaledVector(_east, Math.sin(hRad))
          .normalize();
        _right.copy(_forward).cross(_up).normalize();

        _basis.makeBasis(_right, _up, _forward);
        _quat.setFromRotationMatrix(_basis);

        const isSelected = v.id === curSelected;
        const isMatched = curMatched === null || curMatched.has(v.id);
        const s = isSelected ? 1.55 : isMatched && curMatched ? 1.15 : 0.72;
        _scale.set(s, s, s * (0.9 + v.lengthM / 320));
        _mat4.compose(_pos, _quat, _scale);
        instancedVessels.setMatrixAt(i, _mat4);

        if (isSelected) {
          _color.setHex(0xffffff);
        } else if (curMatched !== null && !isMatched) {
          _color.setHex(0x1e293b);
        } else if (st.isDark || st.isAnomalousNow) {
          _color.setHex(0xf59e0b);
        } else {
          _color.setHex(CATEGORY_HEX[v.category]);
        }
        instancedVessels.setColorAt(i, _color);
      }
      instancedVessels.instanceMatrix.needsUpdate = true;
      if (instancedVessels.instanceColor) {
        instancedVessels.instanceColor.needsUpdate = true;
      }

      // Update Spherical Density Heatmap CanvasTexture when enabled
      const heatKey = `${curLayers.heatmap}|${curHour.toFixed(1)}|${count}`;
      if (curLayers.heatmap && heatKey !== lastHeatKey) {
        lastHeatKey = heatKey;
        const hctx = heatCanvas.getContext('2d');
        if (hctx) {
          const hw = heatCanvas.width;
          const hh = heatCanvas.height;
          hctx.clearRect(0, 0, hw, hh);
          const cols = 32;
          const rows = 24;
          const grid = new Float32Array(cols * rows);
          let maxVal = 1;
          for (const st of allStates) {
            const u = (st.lon - patchLonMin) / (patchLonMax - patchLonMin);
            const v = (patchLatMax - st.lat) / (patchLatMax - patchLatMin);
            if (u < 0 || u >= 1 || v < 0 || v >= 1) continue;
            const gx = Math.floor(u * cols);
            const gy = Math.floor(v * rows);
            for (let dx = -1; dx <= 1; dx++) {
              for (let dy = -1; dy <= 1; dy++) {
                const nx = gx + dx;
                const ny = gy + dy;
                if (nx >= 0 && nx < cols && ny >= 0 && ny < rows) {
                  const val = (grid[ny * cols + nx] += dx === 0 && dy === 0 ? 1 : 0.45);
                  if (val > maxVal) maxVal = val;
                }
              }
            }
          }
          const cw = hw / cols;
          const ch = hh / rows;
          for (let gy = 0; gy < rows; gy++) {
            for (let gx = 0; gx < cols; gx++) {
              const val = grid[gy * cols + gx];
              if (val <= 0.4) continue;
              const norm = Math.min(1, val / Math.max(3, maxVal * 0.8));
              const r = Math.round(6 + norm * 240);
              const g = Math.round(182 - norm * 45);
              const b = Math.round(212 - norm * 190);
              hctx.fillStyle = `rgba(${r}, ${g}, ${b}, ${0.24 + norm * 0.56})`;
              hctx.fillRect(gx * cw, gy * ch, cw, ch);
            }
          }
          heatTex.needsUpdate = true;
        }
      }

      // Rebuild elevated 3D trajectory arcs
      const tracksKey = `${curHour.toFixed(2)}|${curSelected ?? ''}|${
        curMatched ? curMatched.size : 'all'
      }|${curLayers.tracks}`;
      if (tracksKey !== lastTracksKey) {
        lastTracksKey = tracksKey;
        while (tracksGroup.children.length > 0) {
          const child = tracksGroup.children.pop() as THREE.Line;
          child.geometry.dispose();
          (child.material as THREE.Material).dispose();
        }
        if (curLayers.tracks || curSelected !== null) {
          for (let i = 0; i < count; i++) {
            const v = curVessels[i];
            const isSel = v.id === curSelected;
            const isMatch = curMatched !== null && curMatched.has(v.id);
            if (!isSel && !(curLayers.tracks && (isMatch || v.anomalyType !== 'none'))) {
              continue;
            }
            const st = interpolateVesselState(v, curHour, true);
            if (st.trail.length < 2) continue;
            const pts = st.trail.map((pt, idx) => {
              const alt = GLOBE_RADIUS + 0.04 + (idx / st.trail.length) * 0.09;
              return latLonToVec3(pt.lon, pt.lat, alt);
            });
            const tGeo = new THREE.BufferGeometry().setFromPoints(pts);
            const tMat = new THREE.LineBasicMaterial({
              color: isSel ? 0xffffff : st.isAnomalousNow ? 0xf59e0b : CATEGORY_HEX[v.category],
              transparent: true,
              opacity: isSel ? 0.95 : 0.72,
            });
            tracksGroup.add(new THREE.Line(tGeo, tMat));
          }
        }
      }

      return performance.now() - computeStart;
    }

    function tick() {
      if (disposed) return;
      const t0 = performance.now();
      const delta = Math.min(clock.getDelta(), 0.1);

      const computeMs = updateDynamicScene(delta);
      renderer.render(scene, camera);
      const frameMs = performance.now() - t0;

      frameCount++;
      const now = performance.now();
      if (now - lastPerfTime >= 600) {
        currentFps = Math.round((frameCount * 1000) / (now - lastPerfTime));
        frameCount = 0;
        lastPerfTime = now;
        callbacksRef.current.onMetricsUpdate({
          fps: currentFps,
          frameMs: Number(frameMs.toFixed(2)),
          computeMs: Number(computeMs.toFixed(2)),
          activeVessels: stateRef.current.vessels.length,
          visibleClusters: activeClustersList.length,
          drawCalls: renderer.info.render.calls,
          rendererName: isSoftwareGl
            ? 'Three.js WebGL2 + OpenStreetMap (Software Fallback)'
            : 'Three.js WebGL2 + OpenStreetMap InstancedMesh',
          isSoftwareGl,
        });
      }

      if (isSoftwareGl) afterDraw(tick);
      else frameId = requestAnimationFrame(tick);
    }

    tick();

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      ro.disconnect();
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('pointerup', onPointerUp);
      renderer.domElement.removeEventListener('webglcontextlost', handleContextLost);
      renderer.domElement.removeEventListener('webglcontextrestored', handleContextRestored);

      controls.dispose();
      globeGeo.dispose();
      globeMat.dispose();
      globeTex.dispose();
      patchGeo.dispose();
      patchMat.dispose();
      patchTex.dispose();
      heatGeo.dispose();
      heatMat.dispose();
      heatTex.dispose();
      corridorMat.dispose();
      atmosGeo.dispose();
      atmosMat.dispose();
      hullGeo.dispose();
      hullMat.dispose();
      clusterGeo.dispose();
      clusterMat.dispose();
      satBusMat.dispose();
      satSolarMat.dispose();
      swathConeGeo.dispose();
      swathConeMat.dispose();
      domeGeos.forEach((g) => g.dispose());
      domeMats.forEach((m) => m.dispose());
      renderer.dispose();
      if (renderer.domElement.parentElement === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  return (
    <div className="relative w-full h-full bg-[#050912] overflow-hidden select-none">
      {/* Isolated WebGL mount container */}
      <div ref={mountRef} className="w-full h-full" />

      {webglFallback && (
        <div className="absolute inset-0 flex items-center justify-center bg-[#070b14] text-slate-300 text-sm">
          {webglFallback}
        </div>
      )}

      {/* Bottom-left OSM Base Style Switch + Attribution */}
      <div className="absolute bottom-3 left-3 z-10 flex items-center gap-2">
        <div className="flex items-center p-0.5 rounded bg-[#0a111f] border border-slate-800">
          <button
            type="button"
            onClick={() => onChangeOsmBaseStyle('dark_nautical')}
            className={`px-2.5 py-1 rounded text-[11px] font-medium transition-colors whitespace-nowrap ${
              osmBaseStyle === 'dark_nautical'
                ? 'bg-slate-800 text-cyan-300'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            OSM Dark Chart
          </button>
          <button
            type="button"
            onClick={() => onChangeOsmBaseStyle('standard_osm')}
            className={`px-2.5 py-1 rounded text-[11px] font-medium transition-colors whitespace-nowrap ${
              osmBaseStyle === 'standard_osm'
                ? 'bg-slate-800 text-cyan-300'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            OSM Daylight
          </button>
        </div>
        <span className="px-2 py-1 rounded bg-[#0a111f] border border-slate-800 font-mono-tabular text-[10px] text-slate-400">
          © OpenStreetMap ({osmTilesLoaded}/28 tiles)
        </span>
      </div>

      {/* Bottom-right Camera Preset Bar */}
      <div className="absolute bottom-3 right-3 z-10 flex items-center gap-1 p-1 rounded-md bg-[#0a111f] border border-slate-800">
        {CAMERA_PRESETS.map((preset) => (
          <button
            key={preset.id}
            type="button"
            onClick={() => applyCameraPreset(preset)}
            className={`px-2.5 py-1 text-[11px] font-medium rounded transition-colors whitespace-nowrap shrink-0 ${
              activePreset === preset.id
                ? 'bg-cyan-400 text-slate-950'
                : 'text-slate-300 hover:bg-slate-800 hover:text-slate-100'
            }`}
          >
            {preset.label}
          </button>
        ))}
      </div>
    </div>
  );
};
