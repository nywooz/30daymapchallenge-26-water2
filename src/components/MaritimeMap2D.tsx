import React, { useEffect, useRef, useState } from 'react';
import * as maplibregl from 'maplibre-gl';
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
  MARITIME_ZONES,
  SENSOR_STATIONS,
  SHIPPING_CORRIDORS,
} from '../data/coastlines';
import { interpolateVesselState } from '../data/vesselSimulation';
import {
  computeSpatialClusters,
  formatCoordLatLon,
  ProjectedPoint,
} from '../utils/spatialAnalytics';

interface MaritimeMap2DProps {
  vessels: Vessel[];
  timeHour: number;
  layers: LayerVisibility;
  osmBaseStyle: OsmBaseStyle;
  onChangeOsmBaseStyle: (style: OsmBaseStyle) => void;
  matchedVesselIds: Set<string> | null;
  selectedVesselId: string | null;
  onSelectVessel: (id: string | null) => void;
  focusTarget: { center: [number, number]; zoom: number; nonce: number } | null;
  onMetricsUpdate: (metrics: PerformanceMetrics) => void;
  exportCompositeRef?: React.MutableRefObject<(() => string | null) | null>;
}

const CATEGORY_COLORS: Record<VesselCategory, string> = {
  cargo: '#0ea5e9',
  tanker: '#f97316',
  fishing: '#10b981',
  passenger: '#8b5cf6',
  patrol: '#06b6d4',
  pleasure: '#64748b',
};

const CATEGORY_COLORS_LIGHT: Record<VesselCategory, string> = {
  cargo: '#0284c7',
  tanker: '#ea580c',
  fishing: '#059669',
  passenger: '#7c3aed',
  patrol: '#0891b2',
  pleasure: '#475569',
};

function zoomScaleToMapLibreZoom(zoomScale: number): number {
  // Maps legacy 1.0..3.0 focusZoom into MapLibre z=6.2..9.2
  return Math.max(4.5, Math.min(15, 6.2 + Math.log2(Math.max(0.5, zoomScale)) * 1.45));
}

export const MaritimeMap2D: React.FC<MaritimeMap2DProps> = ({
  vessels,
  timeHour,
  layers,
  osmBaseStyle,
  onChangeOsmBaseStyle,
  matchedVesselIds,
  selectedVesselId,
  onSelectVessel,
  focusTarget,
  onMetricsUpdate,
  exportCompositeRef,
}) => {
  const wrapperRef = useRef<HTMLDivElement | null>(null);
  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const overlayCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);

  const [mapZoom, setMapZoom] = useState<number>(6.2);
  const [cursorCoords, setCursorCoords] = useState<{ lon: number; lat: number } | null>(
    null
  );
  const [hoveredVessel, setHoveredVessel] = useState<{
    state: VesselState;
    x: number;
    y: number;
  } | null>(null);
  const [scaleBarInfo, setScaleBarInfo] = useState<{ widthPx: number; label: string }>({
    widthPx: 90,
    label: '50 nm',
  });

  // Latest props in ref for synchronous redraws on MapLibre move/zoom events
  const latestRef = useRef({
    vessels,
    timeHour,
    layers,
    osmBaseStyle,
    matchedVesselIds,
    selectedVesselId,
    onMetricsUpdate,
  });
  latestRef.current = {
    vessels,
    timeHour,
    layers,
    osmBaseStyle,
    matchedVesselIds,
    selectedVesselId,
    onMetricsUpdate,
  };

  const hitTargetsRef = useRef<{
    singles: ProjectedPoint[];
    clusters: SpatialCluster[];
  }>({ singles: [], clusters: [] });

  const fpsRef = useRef({ frames: 0, lastTs: performance.now(), fps: 60 });
  const lastPerfReportRef = useRef(0);

  const drawOverlay = () => {
    const t0 = performance.now();
    const map = mapRef.current;
    const canvas = overlayCanvasRef.current;
    if (!map || !canvas) return;

    const {
      vessels: curVessels,
      timeHour: curHour,
      layers: curLayers,
      osmBaseStyle: curStyle,
      matchedVesselIds: curMatched,
      selectedVesselId: curSelected,
      onMetricsUpdate: reportMetrics,
    } = latestRef.current;

    const isDark = curStyle === 'dark_nautical';
    const rect = canvas.getBoundingClientRect();
    const width = Math.max(1, Math.floor(rect.width));
    const height = Math.max(1, Math.floor(rect.height));
    const dpr = Math.min(window.devicePixelRatio || 1, 2);

    if (canvas.width !== Math.floor(width * dpr) || canvas.height !== Math.floor(height * dpr)) {
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
    }

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.save();
    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, width, height);

    const zoom = map.getZoom();

    // 1. Subtle coordinate graticule when enabled
    if (curLayers.graticule) {
      const bounds = map.getBounds();
      const step = zoom >= 9 ? 0.5 : zoom >= 7 ? 1 : 2;
      const minLon = Math.floor(bounds.getWest() / step) * step;
      const maxLon = Math.ceil(bounds.getEast() / step) * step;
      const minLat = Math.floor(bounds.getSouth() / step) * step;
      const maxLat = Math.ceil(bounds.getNorth() / step) * step;

      ctx.strokeStyle = isDark
        ? 'rgba(56, 189, 248, 0.11)'
        : 'rgba(15, 23, 42, 0.10)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (let lon = minLon; lon <= maxLon; lon += step) {
        const p0 = map.project([lon, maxLat]);
        const p1 = map.project([lon, minLat]);
        ctx.moveTo(p0.x, p0.y);
        ctx.lineTo(p1.x, p1.y);
      }
      for (let lat = minLat; lat <= maxLat; lat += step) {
        const p0 = map.project([minLon, lat]);
        const p1 = map.project([maxLon, lat]);
        ctx.moveTo(p0.x, p0.y);
        ctx.lineTo(p1.x, p1.y);
      }
      ctx.stroke();
    }

    // 2. Maritime Zones (EEZ, MPA, TSS)
    if (curLayers.zones) {
      for (const zone of MARITIME_ZONES) {
        ctx.beginPath();
        zone.polygon.forEach(([lon, lat], idx) => {
          const pt = map.project([lon, lat]);
          if (idx === 0) ctx.moveTo(pt.x, pt.y);
          else ctx.lineTo(pt.x, pt.y);
        });
        ctx.closePath();

        if (zone.type === 'mpa') {
          ctx.fillStyle = isDark
            ? 'rgba(16, 185, 129, 0.12)'
            : 'rgba(5, 150, 105, 0.14)';
          ctx.fill();
          ctx.setLineDash([5, 4]);
          ctx.strokeStyle = isDark
            ? 'rgba(52, 211, 153, 0.75)'
            : 'rgba(5, 150, 105, 0.85)';
          ctx.lineWidth = 1.5;
          ctx.stroke();
          ctx.setLineDash([]);
        } else if (zone.type === 'tss') {
          ctx.fillStyle = isDark
            ? 'rgba(245, 158, 11, 0.11)'
            : 'rgba(217, 119, 6, 0.13)';
          ctx.fill();
          ctx.strokeStyle = isDark
            ? 'rgba(251, 191, 36, 0.72)'
            : 'rgba(217, 119, 6, 0.85)';
          ctx.lineWidth = 1.5;
          ctx.stroke();
        } else {
          ctx.setLineDash([3, 5]);
          ctx.strokeStyle = isDark
            ? 'rgba(148, 163, 184, 0.35)'
            : 'rgba(51, 65, 85, 0.35)';
          ctx.lineWidth = 1;
          ctx.stroke();
          ctx.setLineDash([]);
        }

        if (zone.type !== 'eez') {
          const cLon =
            zone.polygon.slice(0, -1).reduce((s, p) => s + p[0], 0) /
            Math.max(1, zone.polygon.length - 1);
          const cLat =
            zone.polygon.slice(0, -1).reduce((s, p) => s + p[1], 0) /
            Math.max(1, zone.polygon.length - 1);
          const cPt = map.project([cLon, cLat]);
          ctx.font = '600 10px "IBM Plex Mono", monospace';
          ctx.textAlign = 'center';
          ctx.lineWidth = 3;
          ctx.strokeStyle = isDark ? 'rgba(6, 10, 19, 0.85)' : 'rgba(255, 255, 255, 0.88)';
          ctx.strokeText(zone.shortLabel, cPt.x, cPt.y);
          ctx.fillStyle =
            zone.type === 'mpa'
              ? isDark
                ? '#6ee7b7'
                : '#065f46'
              : isDark
              ? '#fcd34d'
              : '#92400e';
          ctx.fillText(zone.shortLabel, cPt.x, cPt.y);
        }
      }
    }

    // 3. Shipping Corridors
    if (curLayers.corridors) {
      for (const corridor of SHIPPING_CORRIDORS) {
        ctx.beginPath();
        corridor.points.forEach(([lon, lat], idx) => {
          const pt = map.project([lon, lat]);
          if (idx === 0) ctx.moveTo(pt.x, pt.y);
          else ctx.lineTo(pt.x, pt.y);
        });
        ctx.strokeStyle = isDark
          ? corridor.trafficIntensity === 'high'
            ? 'rgba(56, 189, 248, 0.19)'
            : 'rgba(56, 189, 248, 0.11)'
          : corridor.trafficIntensity === 'high'
          ? 'rgba(2, 132, 199, 0.22)'
          : 'rgba(2, 132, 199, 0.13)';
        ctx.lineWidth = corridor.trafficIntensity === 'high' ? 8 : 5;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.stroke();
      }
    }

    // 4. Coastal Radar, AIS Horizons & Moving LEO Satellite Swath
    if (curLayers.sensors) {
      for (const sensor of SENSOR_STATIONS) {
        let sLon = sensor.lon;
        let sLat = sensor.lat;
        if (sensor.kind === 'leo_satellite') {
          const cycle = (curHour * 1.35) % 24;
          sLon = -11.5 + (cycle / 24) * 14.0;
          sLat = 53.5 - (cycle / 24) * 6.5;
        }

        const pCenter = map.project([sLon, sLat]);
        const pNorth = map.project([sLon, sLat + sensor.rangeNm / 60]);
        const radiusPx = Math.max(4, Math.abs(pCenter.y - pNorth.y));

        ctx.save();
        if (sensor.kind === 'leo_satellite') {
          const grad = ctx.createRadialGradient(
            pCenter.x,
            pCenter.y,
            radiusPx * 0.1,
            pCenter.x,
            pCenter.y,
            radiusPx
          );
          grad.addColorStop(0, 'rgba(34, 211, 238, 0.16)');
          grad.addColorStop(0.75, 'rgba(34, 211, 238, 0.06)');
          grad.addColorStop(1, 'rgba(34, 211, 238, 0.0)');
          ctx.fillStyle = grad;
          ctx.beginPath();
          ctx.arc(pCenter.x, pCenter.y, radiusPx, 0, Math.PI * 2);
          ctx.fill();

          ctx.setLineDash([4, 4]);
          ctx.strokeStyle = isDark
            ? 'rgba(34, 211, 238, 0.55)'
            : 'rgba(8, 145, 178, 0.68)';
          ctx.lineWidth = 1.2;
          ctx.stroke();
          ctx.setLineDash([]);

          ctx.font = '600 10px "IBM Plex Mono", monospace';
          ctx.textAlign = 'center';
          ctx.lineWidth = 3;
          ctx.strokeStyle = isDark ? 'rgba(6, 10, 19, 0.85)' : 'rgba(255,255,255,0.9)';
          ctx.strokeText('LEO Polar-04 Swath', pCenter.x, pCenter.y - 8);
          ctx.fillStyle = isDark ? '#67e8f9' : '#0e7490';
          ctx.fillText('LEO Polar-04 Swath', pCenter.x, pCenter.y - 8);
        } else {
          const startRad = ((sensor.azimuthStartDeg ?? 0) - 90) * (Math.PI / 180);
          const endRad = ((sensor.azimuthEndDeg ?? 360) - 90) * (Math.PI / 180);

          ctx.beginPath();
          ctx.moveTo(pCenter.x, pCenter.y);
          ctx.arc(pCenter.x, pCenter.y, radiusPx, startRad, endRad);
          ctx.closePath();

          ctx.fillStyle =
            sensor.kind === 'coastal_radar'
              ? isDark
                ? 'rgba(34, 211, 238, 0.08)'
                : 'rgba(8, 145, 178, 0.10)'
              : isDark
              ? 'rgba(167, 139, 250, 0.07)'
              : 'rgba(124, 58, 237, 0.09)';
          ctx.fill();
          ctx.strokeStyle =
            sensor.kind === 'coastal_radar'
              ? isDark
                ? 'rgba(34, 211, 238, 0.42)'
                : 'rgba(8, 145, 178, 0.55)'
              : isDark
              ? 'rgba(167, 139, 250, 0.36)'
              : 'rgba(124, 58, 237, 0.48)';
          ctx.lineWidth = 1.1;
          ctx.stroke();

          ctx.beginPath();
          ctx.arc(pCenter.x, pCenter.y, 3.5, 0, Math.PI * 2);
          ctx.fillStyle =
            sensor.kind === 'coastal_radar' ? '#22d3ee' : '#a78bfa';
          ctx.fill();
        }
        ctx.restore();
      }
    }

    // 5. Interpolate active vessels
    const computeStart = performance.now();
    const projectedAll: ProjectedPoint[] = [];

    for (let i = 0; i < curVessels.length; i++) {
      const v = curVessels[i];
      const isMatched = curMatched === null || curMatched.has(v.id);
      const isSelected = v.id === curSelected;
      const needTrail =
        isSelected ||
        (curLayers.tracks &&
          (v.anomalyType !== 'none' || (curMatched !== null && isMatched)));

      const state = interpolateVesselState(v, curHour, needTrail);
      const pt = map.project([state.lon, state.lat]);
      if (pt.x < -50 || pt.x > width + 50 || pt.y < -50 || pt.y > height + 50) {
        continue;
      }
      projectedAll.push({ state, x: pt.x, y: pt.y });
    }

    // 6. Spatial Density Heatmap Layer
    if (curLayers.heatmap) {
      const cellPx = 28;
      const cols = Math.ceil(width / cellPx);
      const rows = Math.ceil(height / cellPx);
      const grid = new Float32Array(cols * rows);
      let maxVal = 1;

      for (let i = 0; i < projectedAll.length; i++) {
        const p = projectedAll[i];
        const gx = Math.floor(p.x / cellPx);
        const gy = Math.floor(p.y / cellPx);
        for (let dx = -1; dx <= 1; dx++) {
          for (let dy = -1; dy <= 1; dy++) {
            const nx = gx + dx;
            const ny = gy + dy;
            if (nx >= 0 && nx < cols && ny >= 0 && ny < rows) {
              const weight = dx === 0 && dy === 0 ? 1 : 0.45;
              const val = (grid[ny * cols + nx] += weight);
              if (val > maxVal) maxVal = val;
            }
          }
        }
      }

      for (let gy = 0; gy < rows; gy++) {
        for (let gx = 0; gx < cols; gx++) {
          const val = grid[gy * cols + gx];
          if (val <= 0.35) continue;
          const norm = Math.min(1, val / Math.max(3, maxVal * 0.8));
          const r = Math.round(6 + norm * 240);
          const g = Math.round(182 - norm * 45);
          const b = Math.round(212 - norm * 190);
          ctx.fillStyle = `rgba(${r}, ${g}, ${b}, ${0.18 + norm * 0.52})`;
          ctx.fillRect(gx * cellPx + 1, gy * cellPx + 1, cellPx - 2, cellPx - 2);
        }
      }
    }

    // 7. Vessel Movement Trails & Dead-Reckoned Dark Gaps
    const palette = isDark ? CATEGORY_COLORS : CATEGORY_COLORS_LIGHT;
    if (curLayers.tracks || curSelected) {
      for (let i = 0; i < projectedAll.length; i++) {
        const st = projectedAll[i].state;
        if (st.trail.length < 2) continue;
        const isMatched = curMatched === null || curMatched.has(st.vessel.id);
        const isSelected = st.vessel.id === curSelected;
        if (!isSelected && !isMatched && curMatched !== null) continue;

        for (let t = 1; t < st.trail.length; t++) {
          const prev = st.trail[t - 1];
          const curr = st.trail[t];
          const p0 = map.project([prev.lon, prev.lat]);
          const p1 = map.project([curr.lon, curr.lat]);

          ctx.beginPath();
          ctx.moveTo(p0.x, p0.y);
          ctx.lineTo(p1.x, p1.y);
          if (curr.isDark || prev.isDark) {
            ctx.setLineDash([5, 4]);
            ctx.strokeStyle = isSelected
              ? '#f59e0b'
              : 'rgba(245, 158, 11, 0.82)';
            ctx.lineWidth = isSelected ? 2.5 : 1.75;
          } else {
            ctx.setLineDash([]);
            ctx.strokeStyle = isSelected
              ? isDark
                ? '#ffffff'
                : '#0f172a'
              : palette[st.vessel.category];
            ctx.globalAlpha = isSelected ? 0.95 : 0.62;
            ctx.lineWidth = isSelected ? 2.2 : 1.4;
          }
          ctx.stroke();
          ctx.globalAlpha = 1;
          ctx.setLineDash([]);
        }
      }
    }

    // 8. Agglomerative Spatial Clustering vs Discrete Vessels
    const shouldCluster =
      curLayers.clusters && zoom < 8.8 && !curLayers.heatmap;

    let clusters: SpatialCluster[] = [];
    let singles: ProjectedPoint[] = projectedAll;

    if (shouldCluster) {
      const toCluster: ProjectedPoint[] = [];
      const keepSeparate: ProjectedPoint[] = [];
      for (const p of projectedAll) {
        const keep =
          p.state.vessel.id === curSelected ||
          (curMatched !== null && curMatched.has(p.state.vessel.id));
        if (keep) keepSeparate.push(p);
        else toCluster.push(p);
      }
      const res = computeSpatialClusters(toCluster, 56);
      clusters = res.clusters;
      singles = [...res.singles, ...keepSeparate];
    }

    const computeMs = performance.now() - computeStart;

    // Render Clusters
    for (const cls of clusters) {
      const radius = Math.min(22, 10 + Math.sqrt(cls.count) * 1.95);
      ctx.save();
      ctx.beginPath();
      ctx.arc(cls.screenX, cls.screenY, radius, 0, Math.PI * 2);
      ctx.fillStyle = isDark
        ? curMatched !== null
          ? 'rgba(15, 23, 42, 0.55)'
          : 'rgba(10, 17, 32, 0.9)'
        : curMatched !== null
        ? 'rgba(255, 255, 255, 0.6)'
        : 'rgba(15, 23, 42, 0.86)';
      ctx.fill();
      ctx.strokeStyle =
        cls.anomalyCount > 0 && curMatched === null
          ? '#f59e0b'
          : '#22d3ee';
      ctx.lineWidth = 1.5;
      ctx.stroke();

      ctx.font = '600 10px "IBM Plex Mono", monospace';
      ctx.fillStyle = curMatched !== null && isDark ? '#94a3b8' : '#f8fafc';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(String(cls.count), cls.screenX, cls.screenY);
      ctx.restore();
    }

    // Render Discrete Vessels (crisp nautical ship silhouette)
    for (let i = 0; i < singles.length; i++) {
      const { state, x, y } = singles[i];
      const isMatched = curMatched === null || curMatched.has(state.vessel.id);
      const isSelected = state.vessel.id === curSelected;
      const dimmed = curMatched !== null && !isMatched && !isSelected;

      ctx.save();
      ctx.translate(x, y);
      ctx.rotate((state.headingDeg * Math.PI) / 180);

      const sz = isSelected
        ? 8.5
        : isMatched && curMatched
        ? 6.8
        : zoom >= 10
        ? 7.2
        : 5.2;

      ctx.beginPath();
      ctx.moveTo(0, -sz * 1.45);
      ctx.lineTo(sz * 0.8, sz * 0.85);
      ctx.lineTo(0, sz * 0.42);
      ctx.lineTo(-sz * 0.8, sz * 0.85);
      ctx.closePath();

      const baseColor = palette[state.vessel.category];
      if (dimmed) {
        ctx.fillStyle = isDark
          ? 'rgba(100, 116, 139, 0.25)'
          : 'rgba(71, 85, 105, 0.25)';
        ctx.fill();
      } else if (state.isDark) {
        ctx.strokeStyle = '#f59e0b';
        ctx.lineWidth = 1.8;
        ctx.setLineDash([2, 2]);
        ctx.stroke();
        ctx.setLineDash([]);
      } else {
        ctx.fillStyle = isSelected
          ? isDark
            ? '#ffffff'
            : '#0f172a'
          : baseColor;
        ctx.fill();
        ctx.strokeStyle = isDark ? 'rgba(6,10,19,0.75)' : 'rgba(255,255,255,0.85)';
        ctx.lineWidth = 0.8;
        ctx.stroke();
      }
      ctx.restore();

      // Label & Halo for selected or active anomalies
      if (
        !dimmed &&
        (isSelected ||
          (state.isAnomalousNow && (curMatched !== null || zoom >= 7.2)) ||
          (zoom >= 10.5 && state.vessel.id.startsWith('vsl-cur')))
      ) {
        ctx.save();
        ctx.beginPath();
        ctx.arc(x, y, isSelected ? 14 : 11, 0, Math.PI * 2);
        ctx.strokeStyle = isSelected ? '#22d3ee' : '#f59e0b';
        ctx.lineWidth = isSelected ? 2 : 1.4;
        ctx.stroke();

        const tag = state.isDark
          ? `${state.vessel.name} [AIS DARK]`
          : state.vessel.name;
        ctx.font = '600 10px "IBM Plex Mono", monospace';
        ctx.textAlign = 'left';
        ctx.lineWidth = 3;
        ctx.strokeStyle = isDark
          ? 'rgba(6, 10, 19, 0.9)'
          : 'rgba(255, 255, 255, 0.92)';
        ctx.strokeText(tag, x + 14, y + 3);
        ctx.fillStyle = isSelected
          ? isDark
            ? '#f8fafc'
            : '#0f172a'
          : isDark
          ? '#fcd34d'
          : '#b45309';
        ctx.fillText(tag, x + 14, y + 3);
        ctx.restore();
      }
    }

    hitTargetsRef.current = { singles, clusters };
    ctx.restore();

    const frameMs = performance.now() - t0;
    fpsRef.current.frames++;
    const now = performance.now();
    if (now - fpsRef.current.lastTs >= 600) {
      const elapsed = (now - fpsRef.current.lastTs) / 1000;
      fpsRef.current.fps = Math.round(fpsRef.current.frames / elapsed);
      fpsRef.current.frames = 0;
      fpsRef.current.lastTs = now;
    }

    if (now - lastPerfReportRef.current > 450) {
      lastPerfReportRef.current = now;
      reportMetrics({
        fps: fpsRef.current.fps,
        frameMs: Number(frameMs.toFixed(2)),
        computeMs: Number(computeMs.toFixed(2)),
        activeVessels: projectedAll.length,
        visibleClusters: clusters.length,
        drawCalls: 2,
        rendererName: 'MapLibre GL JS (OpenStreetMap) + 2D Canvas Overlay',
        isSoftwareGl: false,
      });
    }
  };

  // Update nautical scale bar accurately from map center latitude
  const updateScaleBar = () => {
    const map = mapRef.current;
    if (!map) return;
    const center = map.getCenter();
    const p1 = map.project([center.lng, center.lat]);
    const p2 = map.project([center.lng + 1, center.lat]);
    // 1 deg lon at lat = 60 * cos(lat) nautical miles
    const nmPerDegLon = 60 * Math.cos((center.lat * Math.PI) / 180);
    const pxPerNm = Math.max(0.01, Math.abs(p2.x - p1.x) / nmPerDegLon);
    const candidates = [100, 50, 25, 10, 5, 2, 1, 0.5];
    let chosen = 50;
    for (const c of candidates) {
      const px = c * pxPerNm;
      if (px >= 56 && px <= 140) {
        chosen = c;
        break;
      }
    }
    setScaleBarInfo({
      widthPx: Math.round(chosen * pxPerNm),
      label: `${chosen} nm`,
    });
    setMapZoom(Number(map.getZoom().toFixed(1)));
  };

  // Initialize MapLibre GL JS with OpenStreetMap raster tiles once
  useEffect(() => {
    const container = mapContainerRef.current;
    if (!container) return;

    const map = new maplibregl.Map({
      container,
      center: [-5.4, 50.15],
      zoom: 6.2,
      minZoom: 4,
      maxZoom: 16.5,
      pitchWithRotate: false,
      dragRotate: false,
      attributionControl: { compact: true },
      canvasContextAttributes: { preserveDrawingBuffer: true },
      style: {
        version: 8,
        sources: {
          'osm-raster': {
            type: 'raster',
            tiles: ['https://tile.openstreetmap.org/{z}/{x}/{y}.png'],
            tileSize: 256,
            attribution: '© OpenStreetMap contributors',
            maxzoom: 19,
          },
        },
        layers: [
          {
            id: 'osm-base',
            type: 'raster',
            source: 'osm-raster',
            minzoom: 0,
            maxzoom: 19,
          },
        ],
      },
    });

    mapRef.current = map;

    map.on('load', () => {
      updateScaleBar();
      drawOverlay();
    });
    map.on('move', () => {
      updateScaleBar();
      drawOverlay();
    });
    map.on('zoom', () => {
      updateScaleBar();
      drawOverlay();
    });
    map.on('resize', () => {
      updateScaleBar();
      drawOverlay();
    });

    // Click handler for clusters & vessels (fires only if not dragged)
    map.on('click', (e: maplibregl.MapMouseEvent) => {
      const px = e.point.x;
      const py = e.point.y;

      for (const cls of hitTargetsRef.current.clusters) {
        if (Math.hypot(cls.screenX - px, cls.screenY - py) <= 22) {
          map.flyTo({
            center: [cls.lon, cls.lat],
            zoom: Math.min(13, map.getZoom() + 1.9),
            duration: 900,
          });
          return;
        }
      }

      let best: ProjectedPoint | null = null;
      let bestDist = 16;
      for (const p of hitTargetsRef.current.singles) {
        const d = Math.hypot(p.x - px, p.y - py);
        if (d < bestDist) {
          bestDist = d;
          best = p;
        }
      }
      onSelectVessel(best ? best.state.vessel.id : null);
    });

    map.on('mousemove', (e: maplibregl.MapMouseEvent) => {
      setCursorCoords({ lon: e.lngLat.lng, lat: e.lngLat.lat });
      const px = e.point.x;
      const py = e.point.y;
      let best: ProjectedPoint | null = null;
      let bestDist = 14;
      for (const p of hitTargetsRef.current.singles) {
        const d = Math.hypot(p.x - px, p.y - py);
        if (d < bestDist) {
          bestDist = d;
          best = p;
        }
      }
      if (best) {
        map.getCanvas().style.cursor = 'pointer';
        setHoveredVessel({ state: best.state, x: best.x, y: best.y });
      } else {
        map.getCanvas().style.cursor = 'crosshair';
        setHoveredVessel(null);
      }
    });

    map.on('mouseout', () => {
      setHoveredVessel(null);
    });

    return () => {
      map.remove();
      mapRef.current = null;
    };
  }, []);

  // Redraw overlay whenever React state updates
  useEffect(() => {
    drawOverlay();
  }, [vessels, timeHour, layers, osmBaseStyle, matchedVesselIds, selectedVesselId]);

  // Smooth flyTo when Investigation Lens or Guided Tour changes focusTarget
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !focusTarget) return;
    map.flyTo({
      center: focusTarget.center,
      zoom:
        focusTarget.zoom > 3.5
          ? focusTarget.zoom
          : zoomScaleToMapLibreZoom(focusTarget.zoom),
      duration: 1200,
      essential: true,
    });
  }, [focusTarget]);

  // Provide composite snapshot (OSM base + Canvas overlay)
  useEffect(() => {
    if (!exportCompositeRef) return;
    exportCompositeRef.current = () => {
      const map = mapRef.current;
      const overlay = overlayCanvasRef.current;
      if (!map || !overlay) return null;
      const baseCanvas = map.getCanvas();
      const comp = document.createElement('canvas');
      comp.width = overlay.width;
      comp.height = overlay.height;
      const ctx = comp.getContext('2d');
      if (!ctx) return null;
      if (latestRef.current.osmBaseStyle === 'dark_nautical') {
        ctx.filter =
          'invert(0.93) hue-rotate(190deg) saturate(0.52) brightness(0.84) contrast(1.14)';
      }
      ctx.drawImage(baseCanvas, 0, 0, comp.width, comp.height);
      ctx.filter = 'none';
      ctx.drawImage(overlay, 0, 0, comp.width, comp.height);
      return comp.toDataURL('image/png');
    };
  });

  return (
    <div
      ref={wrapperRef}
      className={`relative w-full h-full overflow-hidden select-none ${
        osmBaseStyle === 'dark_nautical'
          ? 'bg-[#060a13] osm-dark-nautical'
          : 'bg-[#aad3df]'
      }`}
    >
      {/* MapLibre OpenStreetMap Base */}
      <div ref={mapContainerRef} className="w-full h-full" />

      {/* Synchronized High-DPI Tactical Overlay */}
      <canvas
        ref={overlayCanvasRef}
        className="pointer-events-none absolute inset-0 w-full h-full z-10"
      />

      {/* Hover Vessel Tooltip */}
      {hoveredVessel && (
        <div
          className="pointer-events-none absolute z-20 px-3 py-2 rounded-md bg-[#0b1322]/95 border border-slate-700/90 text-xs shadow-lg"
          style={{
            left: Math.min(
              (wrapperRef.current?.clientWidth ?? 900) - 240,
              hoveredVessel.x + 14
            ),
            top: Math.max(12, hoveredVessel.y - 16),
          }}
        >
          <div className="font-medium text-slate-100">
            {hoveredVessel.state.vessel.name}
          </div>
          <div className="font-mono-tabular text-[11px] text-slate-400 mt-0.5">
            {hoveredVessel.state.vessel.category.toUpperCase()} ·{' '}
            {hoveredVessel.state.speedKnots.toFixed(1)} kts ·{' '}
            {Math.round(hoveredVessel.state.headingDeg)}°
          </div>
          <div className="font-mono-tabular text-[11px] text-slate-500 mt-0.5">
            DEST: {hoveredVessel.state.vessel.destination}
          </div>
          {hoveredVessel.state.isAnomalousNow && (
            <div className="font-mono-tabular text-[11px] text-amber-300 mt-1">
              {hoveredVessel.state.isDark
                ? 'AIS Signal Dark'
                : hoveredVessel.state.vessel.anomalyType.replace('_', ' ')}
            </div>
          )}
        </div>
      )}

      {/* Bottom-Left Nautical Scale Bar & OSM Base Switch */}
      <div className="absolute bottom-3 left-3 z-20 flex items-center gap-3">
        <div className="px-2.5 py-1.5 rounded bg-[#090F1D]/90 border border-slate-800 flex items-center gap-2">
          <div
            className="h-1.5 border-b-2 border-l border-r border-cyan-300"
            style={{ width: `${Math.max(36, scaleBarInfo.widthPx)}px` }}
          />
          <span className="font-mono-tabular text-[11px] text-slate-200 whitespace-nowrap">
            {scaleBarInfo.label} · z{mapZoom}
          </span>
        </div>

        <div className="flex items-center p-0.5 rounded bg-[#090F1D]/90 border border-slate-800">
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
      </div>

      {/* Bottom-Right Zoom & Coordinate Readout */}
      <div className="absolute bottom-7 right-3 z-20 flex items-center gap-2">
        {cursorCoords && (
          <div className="px-2.5 py-1 rounded bg-[#090F1D]/90 border border-slate-800 font-mono-tabular text-[11px] text-slate-300">
            {formatCoordLatLon(cursorCoords.lon, cursorCoords.lat)}
          </div>
        )}
        <div className="flex items-center bg-[#090F1D]/90 border border-slate-800 rounded overflow-hidden">
          <button
            type="button"
            onClick={() => mapRef.current?.zoomIn({ duration: 300 })}
            className="px-2.5 py-1 text-xs font-mono-tabular text-slate-300 hover:bg-slate-800 transition-colors"
            title="Zoom in"
          >
            +
          </button>
          <button
            type="button"
            onClick={() => mapRef.current?.zoomOut({ duration: 300 })}
            className="px-2.5 py-1 text-xs font-mono-tabular text-slate-300 hover:bg-slate-800 border-l border-slate-800 transition-colors"
            title="Zoom out"
          >
            −
          </button>
          <button
            type="button"
            onClick={() =>
              mapRef.current?.flyTo({
                center: [-5.4, 50.15],
                zoom: 6.2,
                duration: 900,
              })
            }
            className="px-2.5 py-1 text-[11px] text-slate-300 hover:bg-slate-800 border-l border-slate-800 transition-colors whitespace-nowrap"
          >
            Reset
          </button>
        </div>
      </div>
    </div>
  );
};
