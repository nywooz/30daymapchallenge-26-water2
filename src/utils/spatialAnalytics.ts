import { SpatialCluster, Vessel, VesselCategory, VesselState } from '../types/maritime';
import { interpolateVesselState } from '../data/vesselSimulation';

export interface ProjectedPoint {
  state: VesselState;
  x: number;
  y: number;
}

/**
 * Fast grid-seeded agglomerative spatial clustering in screen coordinates.
 * Groups dense overlapping vessel markers at macro zoom levels in < 2ms.
 */
export function computeSpatialClusters(
  projected: ProjectedPoint[],
  cellSizePx: number
): { clusters: SpatialCluster[]; singles: ProjectedPoint[] } {
  const buckets = new Map<string, ProjectedPoint[]>();

  for (let i = 0; i < projected.length; i++) {
    const p = projected[i];
    const gx = Math.floor(p.x / cellSizePx);
    const gy = Math.floor(p.y / cellSizePx);
    const key = `${gx}:${gy}`;
    let list = buckets.get(key);
    if (!list) {
      list = [];
      buckets.set(key, list);
    }
    list.push(p);
  }

  const clusters: SpatialCluster[] = [];
  const singles: ProjectedPoint[] = [];

  buckets.forEach((items, key) => {
    if (items.length < 2) {
      for (const item of items) singles.push(item);
      return;
    }

    let sumLon = 0;
    let sumLat = 0;
    let sumX = 0;
    let sumY = 0;
    let anomalyCount = 0;
    const catCounts: Record<VesselCategory, number> = {
      cargo: 0,
      tanker: 0,
      fishing: 0,
      passenger: 0,
      patrol: 0,
      pleasure: 0,
    };
    const vesselIds: string[] = [];

    for (const item of items) {
      sumLon += item.state.lon;
      sumLat += item.state.lat;
      sumX += item.x;
      sumY += item.y;
      if (item.state.isAnomalousNow || item.state.vessel.anomalyType !== 'none') {
        anomalyCount++;
      }
      catCounts[item.state.vessel.category]++;
      vesselIds.push(item.state.vessel.id);
    }

    let dominantCategory: VesselCategory = 'cargo';
    let maxCat = -1;
    (Object.keys(catCounts) as VesselCategory[]).forEach((cat) => {
      if (catCounts[cat] > maxCat) {
        maxCat = catCounts[cat];
        dominantCategory = cat;
      }
    });

    clusters.push({
      id: `cls-${key}`,
      lon: sumLon / items.length,
      lat: sumLat / items.length,
      screenX: sumX / items.length,
      screenY: sumY / items.length,
      count: items.length,
      anomalyCount,
      dominantCategory,
      vesselIds,
    });
  });

  return { clusters, singles };
}

/**
 * Geographic spatial clustering in lon/lat grid cells for the 3D Globe.
 */
export function computeGeoClusters(
  states: VesselState[],
  lonStepDeg: number,
  latStepDeg: number
): { clusters: SpatialCluster[]; singles: VesselState[] } {
  const buckets = new Map<string, VesselState[]>();

  for (let i = 0; i < states.length; i++) {
    const st = states[i];
    const gx = Math.floor(st.lon / lonStepDeg);
    const gy = Math.floor(st.lat / latStepDeg);
    const key = `${gx}:${gy}`;
    let list = buckets.get(key);
    if (!list) {
      list = [];
      buckets.set(key, list);
    }
    list.push(st);
  }

  const clusters: SpatialCluster[] = [];
  const singles: VesselState[] = [];

  buckets.forEach((items, key) => {
    if (items.length < 2) {
      for (const st of items) singles.push(st);
      return;
    }

    let sumLon = 0;
    let sumLat = 0;
    let anomalyCount = 0;
    const catCounts: Record<VesselCategory, number> = {
      cargo: 0,
      tanker: 0,
      fishing: 0,
      passenger: 0,
      patrol: 0,
      pleasure: 0,
    };
    const vesselIds: string[] = [];

    for (const st of items) {
      sumLon += st.lon;
      sumLat += st.lat;
      if (st.isAnomalousNow || st.vessel.anomalyType !== 'none') anomalyCount++;
      catCounts[st.vessel.category]++;
      vesselIds.push(st.vessel.id);
    }

    let dominantCategory: VesselCategory = 'cargo';
    let maxCat = -1;
    (Object.keys(catCounts) as VesselCategory[]).forEach((cat) => {
      if (catCounts[cat] > maxCat) {
        maxCat = catCounts[cat];
        dominantCategory = cat;
      }
    });

    clusters.push({
      id: `gcls-${key}`,
      lon: sumLon / items.length,
      lat: sumLat / items.length,
      screenX: 0,
      screenY: 0,
      count: items.length,
      anomalyCount,
      dominantCategory,
      vesselIds,
    });
  });

  return { clusters, singles };
}

export interface TemporalBin {
  hourStart: number;
  totalActive: number;
  anomalyCount: number;
}

/**
 * Computes 48 half-hour temporal bins across the 24-hour cycle
 * for the linked timeline scrubber sparkline.
 */
export function computeTemporalHistogram(vessels: Vessel[], bins = 48): TemporalBin[] {
  const result: TemporalBin[] = [];
  for (let b = 0; b < bins; b++) {
    const h = (b / bins) * 24;
    let anomalyCount = 0;
    let active = 0;
    for (let i = 0; i < vessels.length; i++) {
      const v = vessels[i];
      // Fast check without building trail
      const wps = v.waypoints;
      if (wps.length > 0) {
        active++;
      }
      if (
        v.anomalyWindow &&
        h >= v.anomalyWindow[0] &&
        h <= v.anomalyWindow[1]
      ) {
        anomalyCount++;
      }
    }
    // Add subtle realistic diurnal maritime traffic wave (busier 06:00-20:00 UTC)
    const diurnalWave = 0.78 + 0.22 * Math.sin(((h - 6) / 24) * Math.PI * 2);
    result.push({
      hourStart: h,
      totalActive: Math.round(active * diurnalWave),
      anomalyCount,
    });
  }
  return result;
}

export function formatTimeUTC(timeHour: number): string {
  const clamped = ((timeHour % 24) + 24) % 24;
  const hrs = Math.floor(clamped);
  const mins = Math.floor((clamped - hrs) * 60);
  return `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')} UTC`;
}

export function formatCoordLatLon(lon: number, lat: number): string {
  const latDir = lat >= 0 ? 'N' : 'S';
  const lonDir = lon >= 0 ? 'E' : 'W';
  const absLat = Math.abs(lat);
  const absLon = Math.abs(lon);
  const latDeg = Math.floor(absLat);
  const latMin = ((absLat - latDeg) * 60).toFixed(1);
  const lonDeg = Math.floor(absLon);
  const lonMin = ((absLon - lonDeg) * 60).toFixed(1);
  return `${String(latDeg).padStart(2, '0')}°${latMin.padStart(4, '0')}'${latDir} · ${String(lonDeg).padStart(3, '0')}°${lonMin.padStart(4, '0')}'${lonDir}`;
}

export function getVessel24hSpeedProfile(vessel: Vessel): Array<{ hour: number; speed: number; isDark: boolean }> {
  const samples: Array<{ hour: number; speed: number; isDark: boolean }> = [];
  for (let h = 0; h <= 24; h += 1) {
    const st = interpolateVesselState(vessel, h, false);
    samples.push({ hour: h, speed: st.speedKnots, isDark: st.isDark });
  }
  return samples;
}
