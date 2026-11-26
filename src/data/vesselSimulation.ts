import {
  AnomalyType,
  InvestigationLens,
  SensorSource,
  Vessel,
  VesselCategory,
  VesselState,
  Waypoint,
} from '../types/maritime';
import { LAND_POLYGONS, SHIPPING_CORRIDORS } from './coastlines';

function mulberry32(seed: number) {
  let t = seed >>> 0;
  return function () {
    t += 0x6d2b79f5;
    let r = Math.imul(t ^ (t >>> 15), 1 | t);
    r ^= r + Math.imul(r ^ (r >>> 7), 61 | r);
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}

function pointInPolygon(lon: number, lat: number, poly: Array<[number, number]>): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const xi = poly[i][0];
    const yi = poly[i][1];
    const xj = poly[j][0];
    const yj = poly[j][1];
    const intersect =
      yi > lat !== yj > lat && lon < ((xj - xi) * (lat - yi)) / (yj - yi + 1e-12) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

export function isOverWater(lon: number, lat: number): boolean {
  for (const land of LAND_POLYGONS) {
    if (pointInPolygon(lon, lat, land.coordinates)) return false;
  }
  return true;
}

function computeBearingDeg(lon1: number, lat1: number, lon2: number, lat2: number): number {
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const lat1R = (lat1 * Math.PI) / 180;
  const lat2R = (lat2 * Math.PI) / 180;
  const y = Math.sin(dLon) * Math.cos(lat2R);
  const x =
    Math.cos(lat1R) * Math.sin(lat2R) -
    Math.sin(lat1R) * Math.cos(lat2R) * Math.cos(dLon);
  return ((Math.atan2(y, x) * 180) / Math.PI + 360) % 360;
}

const CURATED_INVESTIGATIVE_VESSELS: Vessel[] = [
  {
    id: 'vsl-cur-01',
    mmsi: '235089412',
    imo: '9418274',
    name: 'MV Atlantic Vega',
    flag: 'GBR',
    category: 'cargo',
    lengthM: 184,
    draughtM: 10.4,
    destination: 'BRISTOL / AVONMOUTH',
    sensorSource: 'Multi-Sensor',
    anomalyType: 'ais_gap',
    anomalyWindow: [8.5, 13.0],
    anomalyNote:
      'Transponder ceased transmitting 42 nm SW of Fastnet Rock for 4h 30m while crossing coastal AIS horizon; re-acquired eastbound toward Celtic Deep.',
    waypoints: [
      { lon: -11.4, lat: 49.35, timeHour: 0, speedKnots: 14.8, headingDeg: 78 },
      { lon: -9.85, lat: 49.75, timeHour: 6.5, speedKnots: 14.2, headingDeg: 74 },
      { lon: -8.9, lat: 49.95, timeHour: 8.5, speedKnots: 12.1, headingDeg: 88 },
      { lon: -8.45, lat: 49.42, timeHour: 10.8, speedKnots: 4.5, headingDeg: 132 },
      { lon: -7.55, lat: 50.25, timeHour: 13.0, speedKnots: 13.6, headingDeg: 54 },
      { lon: -5.9, lat: 51.1, timeHour: 18.5, speedKnots: 14.1, headingDeg: 66 },
      { lon: -3.55, lat: 51.38, timeHour: 24.0, speedKnots: 11.2, headingDeg: 82 },
    ],
  },
  {
    id: 'vsl-cur-02',
    mmsi: '311048291',
    imo: '9583102',
    name: 'MT Northumbria',
    flag: 'BHS',
    category: 'tanker',
    lengthM: 228,
    draughtM: 13.1,
    destination: 'MILFORD HAVEN',
    sensorSource: 'AIS-Satellite',
    anomalyType: 'sts_rendezvous',
    anomalyWindow: [9.5, 12.5],
    anomalyNote:
      'Decelerated to 2.1 kts outside UK coastal radar coverage; maintained < 0.3 nm proximity with MV Atlantic Vega during AIS dark interval.',
    waypoints: [
      { lon: -10.2, lat: 48.1, timeHour: 0, speedKnots: 12.6, headingDeg: 35 },
      { lon: -8.7, lat: 49.25, timeHour: 7.5, speedKnots: 11.8, headingDeg: 22 },
      { lon: -8.48, lat: 49.41, timeHour: 9.8, speedKnots: 2.1, headingDeg: 95 },
      { lon: -8.44, lat: 49.43, timeHour: 12.2, speedKnots: 2.4, headingDeg: 70 },
      { lon: -6.95, lat: 50.55, timeHour: 18.0, speedKnots: 12.4, headingDeg: 44 },
      { lon: -5.3, lat: 51.55, timeHour: 24.0, speedKnots: 9.8, headingDeg: 38 },
    ],
  },
  {
    id: 'vsl-cur-03',
    mmsi: '250004819',
    imo: '8921405',
    name: 'FV Celtic Dawn',
    flag: 'IRL',
    category: 'fishing',
    lengthM: 38,
    draughtM: 4.1,
    destination: 'CORK / FISHING',
    sensorSource: 'AIS-Coastal',
    anomalyType: 'mpa_intrusion',
    anomalyWindow: [4.0, 16.5],
    anomalyNote:
      'Sustained 3.2 kt trawling pattern detected inside Celtic Deep Marine Protected Area boundary for 12+ hours.',
    waypoints: [
      { lon: -6.85, lat: 51.45, timeHour: 0, speedKnots: 9.4, headingDeg: 115 },
      { lon: -6.18, lat: 51.18, timeHour: 4.0, speedKnots: 3.4, headingDeg: 145 },
      { lon: -5.82, lat: 50.92, timeHour: 8.5, speedKnots: 2.9, headingDeg: 255 },
      { lon: -6.22, lat: 50.84, timeHour: 12.5, speedKnots: 3.1, headingDeg: 18 },
      { lon: -5.95, lat: 51.14, timeHour: 16.5, speedKnots: 3.5, headingDeg: 310 },
      { lon: -7.15, lat: 51.55, timeHour: 24.0, speedKnots: 9.8, headingDeg: 292 },
    ],
  },
  {
    id: 'vsl-cur-04',
    mmsi: '228391044',
    imo: '9301122',
    name: 'FV Armorique IV',
    flag: 'FRA',
    category: 'fishing',
    lengthM: 42,
    draughtM: 4.3,
    destination: 'BREST',
    sensorSource: 'AIS-Satellite',
    anomalyType: 'mpa_intrusion',
    anomalyWindow: [10.0, 19.0],
    anomalyNote:
      'Entered Haig Fras Conservation Zone at 2.8 kts; repeated course reversals consistent with bottom-towed gear deployment.',
    waypoints: [
      { lon: -7.1, lat: 49.45, timeHour: 0, speedKnots: 10.2, headingDeg: 330 },
      { lon: -7.55, lat: 50.12, timeHour: 10.0, speedKnots: 2.8, headingDeg: 280 },
      { lon: -7.88, lat: 50.28, timeHour: 14.5, speedKnots: 2.6, headingDeg: 120 },
      { lon: -7.52, lat: 50.16, timeHour: 19.0, speedKnots: 3.1, headingDeg: 165 },
      { lon: -6.45, lat: 49.2, timeHour: 24.0, speedKnots: 10.5, headingDeg: 142 },
    ],
  },
  {
    id: 'vsl-cur-05',
    mmsi: '235011908',
    imo: '9620188',
    name: 'MV Severn Courier',
    flag: 'GBR',
    category: 'cargo',
    lengthM: 146,
    draughtM: 7.8,
    destination: 'CARDIFF',
    sensorSource: 'Radar-X',
    anomalyType: 'route_deviation',
    anomalyWindow: [11.0, 15.5],
    anomalyNote:
      'Exited Ushant TSS northbound lane prematurely across separation zone; tracked by CROSS Corsen X-band radar before re-joining Scilly approach.',
    waypoints: [
      { lon: -6.1, lat: 47.4, timeHour: 0, speedKnots: 15.1, headingDeg: 20 },
      { lon: -5.45, lat: 48.55, timeHour: 9.0, speedKnots: 14.8, headingDeg: 16 },
      { lon: -5.22, lat: 48.72, timeHour: 11.5, speedKnots: 13.2, headingDeg: 332 },
      { lon: -5.95, lat: 49.25, timeHour: 15.0, speedKnots: 14.0, headingDeg: 12 },
      { lon: -5.5, lat: 50.6, timeHour: 20.0, speedKnots: 14.6, headingDeg: 32 },
      { lon: -3.65, lat: 51.34, timeHour: 24.0, speedKnots: 12.1, headingDeg: 68 },
    ],
  },
  {
    id: 'vsl-cur-06',
    mmsi: '244710023',
    imo: '9745011',
    name: 'MT Maas Horizon',
    flag: 'NLD',
    category: 'tanker',
    lengthM: 198,
    draughtM: 11.6,
    destination: 'ROTTERDAM',
    sensorSource: 'Multi-Sensor',
    anomalyType: 'ais_gap',
    anomalyWindow: [14.0, 17.8],
    anomalyNote:
      'AIS blackout west of Lizard Point for 3h 48m; cross-correlated with coastal radar return in Western English Channel.',
    waypoints: [
      { lon: -9.8, lat: 48.45, timeHour: 0, speedKnots: 13.4, headingDeg: 78 },
      { lon: -7.1, lat: 49.05, timeHour: 9.5, speedKnots: 13.2, headingDeg: 72 },
      { lon: -5.9, lat: 49.42, timeHour: 14.0, speedKnots: 12.8, headingDeg: 68 },
      { lon: -4.25, lat: 49.82, timeHour: 17.8, speedKnots: 13.1, headingDeg: 66 },
      { lon: -1.4, lat: 50.32, timeHour: 24.0, speedKnots: 13.5, headingDeg: 64 },
    ],
  },
  {
    id: 'vsl-cur-07',
    mmsi: '235002100',
    imo: '9400112',
    name: 'HMS Severn Patrol',
    flag: 'GBR',
    category: 'patrol',
    lengthM: 80,
    draughtM: 3.8,
    destination: 'CELTIC SEA PATROL',
    sensorSource: 'Multi-Sensor',
    anomalyType: 'none',
    waypoints: [
      { lon: -4.22, lat: 50.25, timeHour: 0, speedKnots: 18.2, headingDeg: 300 },
      { lon: -5.85, lat: 50.95, timeHour: 6.5, speedKnots: 19.4, headingDeg: 315 },
      { lon: -6.15, lat: 51.05, timeHour: 12.0, speedKnots: 15.6, headingDeg: 245 },
      { lon: -7.65, lat: 50.22, timeHour: 18.5, speedKnots: 18.8, headingDeg: 112 },
      { lon: -5.4, lat: 50.0, timeHour: 24.0, speedKnots: 17.5, headingDeg: 82 },
    ],
  },
  {
    id: 'vsl-cur-08',
    mmsi: '219022341',
    imo: '9284910',
    name: 'MV Jutland Carrier',
    flag: 'DNK',
    category: 'cargo',
    lengthM: 162,
    draughtM: 8.9,
    destination: 'DUBLIN',
    sensorSource: 'AIS-Coastal',
    anomalyType: 'loitering',
    anomalyWindow: [5.5, 10.5],
    anomalyNote:
      'Unscheduled 5-hour drift holding pattern 18 nm south of Waterford outside port anchorage limits.',
    waypoints: [
      { lon: -6.8, lat: 50.1, timeHour: 0, speedKnots: 14.0, headingDeg: 355 },
      { lon: -7.08, lat: 51.72, timeHour: 5.5, speedKnots: 1.4, headingDeg: 120 },
      { lon: -7.02, lat: 51.68, timeHour: 10.5, speedKnots: 1.8, headingDeg: 65 },
      { lon: -6.15, lat: 52.12, timeHour: 15.0, speedKnots: 13.6, headingDeg: 18 },
      { lon: -5.82, lat: 53.35, timeHour: 24.0, speedKnots: 13.9, headingDeg: 355 },
    ],
  },
  {
    id: 'vsl-cur-09',
    mmsi: '227008450',
    imo: '9341209',
    name: 'MV Brittany Star',
    flag: 'FRA',
    category: 'passenger',
    lengthM: 165,
    draughtM: 6.2,
    destination: 'PLYMOUTH / ROSCOFF',
    sensorSource: 'AIS-Coastal',
    anomalyType: 'none',
    waypoints: [
      { lon: -4.16, lat: 50.32, timeHour: 0, speedKnots: 19.5, headingDeg: 175 },
      { lon: -3.98, lat: 48.78, timeHour: 6.0, speedKnots: 0.0, headingDeg: 180 },
      { lon: -3.98, lat: 48.78, timeHour: 9.0, speedKnots: 19.8, headingDeg: 355 },
      { lon: -4.16, lat: 50.32, timeHour: 15.0, speedKnots: 0.0, headingDeg: 0 },
      { lon: -4.16, lat: 50.32, timeHour: 18.0, speedKnots: 19.4, headingDeg: 175 },
      { lon: -3.98, lat: 48.78, timeHour: 24.0, speedKnots: 18.9, headingDeg: 178 },
    ],
  },
  {
    id: 'vsl-cur-10',
    mmsi: '636019822',
    imo: '9812345',
    name: 'MT Monrovia Crest',
    flag: 'LBR',
    category: 'tanker',
    lengthM: 244,
    draughtM: 14.2,
    destination: 'ANTWERP',
    sensorSource: 'AIS-Satellite',
    anomalyType: 'ais_gap',
    anomalyWindow: [2.0, 6.2],
    anomalyNote:
      'Intermittent Class-A AIS reporting gap during nocturnal Atlantic approach; verified via LEO Polar-04 pass.',
    waypoints: [
      { lon: -11.8, lat: 47.7, timeHour: 0, speedKnots: 13.8, headingDeg: 75 },
      { lon: -10.8, lat: 48.0, timeHour: 2.0, speedKnots: 13.5, headingDeg: 74 },
      { lon: -9.1, lat: 48.42, timeHour: 6.2, speedKnots: 13.7, headingDeg: 72 },
      { lon: -5.45, lat: 48.85, timeHour: 14.0, speedKnots: 14.1, headingDeg: 62 },
      { lon: -1.65, lat: 50.1, timeHour: 24.0, speedKnots: 14.0, headingDeg: 66 },
    ],
  },
  {
    id: 'vsl-cur-11',
    mmsi: '235009114',
    imo: '9614420',
    name: 'MV Bristol Pilot',
    flag: 'GBR',
    category: 'patrol',
    lengthM: 28,
    draughtM: 2.6,
    destination: 'AVONMOUTH / PORTISHEAD',
    sensorSource: 'Radar-X',
    anomalyType: 'none',
    waypoints: [
      { lon: -2.74, lat: 51.50, timeHour: 0, speedKnots: 14.2, headingDeg: 255 },
      { lon: -3.28, lat: 51.36, timeHour: 3.5, speedKnots: 16.0, headingDeg: 262 },
      { lon: -3.72, lat: 51.32, timeHour: 8.5, speedKnots: 11.4, headingDeg: 78 },
      { lon: -2.85, lat: 51.49, timeHour: 14.0, speedKnots: 15.1, headingDeg: 68 },
      { lon: -3.45, lat: 51.35, timeHour: 20.0, speedKnots: 13.8, headingDeg: 258 },
      { lon: -2.74, lat: 51.50, timeHour: 24.0, speedKnots: 10.2, headingDeg: 72 },
    ],
  },
  {
    id: 'vsl-cur-12',
    mmsi: '235077301',
    imo: '9702881',
    name: 'MT Milford Spirit',
    flag: 'GBR',
    category: 'tanker',
    lengthM: 176,
    draughtM: 11.2,
    destination: 'MILFORD HAVEN BERTH 2',
    sensorSource: 'AIS-Coastal',
    anomalyType: 'none',
    waypoints: [
      { lon: -6.85, lat: 50.85, timeHour: 0, speedKnots: 12.2, headingDeg: 54 },
      { lon: -5.65, lat: 51.42, timeHour: 7.5, speedKnots: 10.6, headingDeg: 56 },
      { lon: -5.18, lat: 51.68, timeHour: 11.5, speedKnots: 6.4, headingDeg: 74 },
      { lon: -5.04, lat: 51.70, timeHour: 16.0, speedKnots: 0.2, headingDeg: 85 },
      { lon: -5.32, lat: 51.62, timeHour: 21.0, speedKnots: 9.8, headingDeg: 242 },
      { lon: -6.15, lat: 51.24, timeHour: 24.0, speedKnots: 12.0, headingDeg: 235 },
    ],
  },
];

const VESSEL_PREFIXES: Record<VesselCategory, string[]> = {
  cargo: ['MV', 'MS'],
  tanker: ['MT'],
  fishing: ['FV', 'MFV'],
  passenger: ['MV', 'HSC'],
  patrol: ['UKBF', 'CGV', 'OPV'],
  pleasure: ['SY', 'MY'],
};

const VESSEL_NOUNS = [
  'Severn', 'Celtic', 'Cambria', 'Mercia', 'Cornwall', 'Fastnet', 'Lundy', 'Avalon',
  'Solent', 'Biscay', 'Armor', 'Wessex', 'Albion', 'Gower', 'Pembrokeshire', 'Kerry',
  'Bantry', 'Finisterre', 'Valiant', 'Meridian', 'Pelagic', 'Horizon', 'Beacon', 'Vanguard',
  'Nordic', 'Skagerrak', 'Channel', 'Estuary', 'Trident', 'Harbour', 'Tamar', 'Exe',
];

const VESSEL_SUFFIXES = [
  'Trader', 'Carrier', 'Spirit', 'Venture', 'Star', 'Princess', 'Pioneer', 'Mariner',
  'Express', 'Crest', 'Dawn', 'Wave', 'Endeavour', 'Navigator', 'Quest', 'Bay',
];

const FLAGS = ['GBR', 'IRL', 'FRA', 'NLD', 'NOR', 'DNK', 'PAN', 'LBR', 'MLT', 'BHS'];
const DESTINATIONS = [
  'BRISTOL', 'MILFORD HAVEN', 'PLYMOUTH', 'SOUTHAMPTON', 'ROTTERDAM',
  'DUBLIN', 'CORK', 'BREST', 'ANTWERP', 'FELIXSTOWE', 'BILBAO',
];

const FISHING_GROUNDS: Array<[number, number]> = [
  [-6.8, 50.9],
  [-8.6, 50.2],
  [-7.5, 49.4],
  [-9.8, 51.1],
  [-5.7, 50.5],
  [-4.8, 49.6],
  [-6.4, 52.4],
  [-10.6, 52.8],
];

const FERRY_ROUTES: Array<{ from: [number, number]; to: [number, number]; dest: string }> = [
  { from: [-4.14, 50.33], to: [-3.98, 48.74], dest: 'PLYMOUTH - ROSCOFF' },
  { from: [-1.1, 50.76], to: [-1.62, 49.65], dest: 'PORTSMOUTH - CHERBOURG' },
  { from: [-6.33, 52.25], to: [-4.96, 51.69], dest: 'ROSSLARE - PEMBROKE' },
  { from: [-4.63, 53.31], to: [-6.12, 53.34], dest: 'HOLYHEAD - DUBLIN' },
  { from: [1.33, 51.12], to: [1.85, 50.96], dest: 'DOVER - CALAIS' },
];

const fleetCache = new Map<number, Vessel[]>();

export function generateMaritimeFleet(totalCount: number): Vessel[] {
  const cached = fleetCache.get(totalCount);
  if (cached) return cached;

  const rng = mulberry32(42071 + totalCount);
  const vessels: Vessel[] = [...CURATED_INVESTIGATIVE_VESSELS];
  const remaining = Math.max(0, totalCount - vessels.length);

  for (let i = 0; i < remaining; i++) {
    const roll = rng();
    let category: VesselCategory = 'cargo';
    if (roll < 0.36) category = 'cargo';
    else if (roll < 0.54) category = 'tanker';
    else if (roll < 0.77) category = 'fishing';
    else if (roll < 0.87) category = 'passenger';
    else if (roll < 0.92) category = 'patrol';
    else category = 'pleasure';

    const waypoints: Waypoint[] = [];
    let destination = DESTINATIONS[Math.floor(rng() * DESTINATIONS.length)];

    if (category === 'cargo' || category === 'tanker') {
      const corridor = SHIPPING_CORRIDORS[Math.floor(rng() * SHIPPING_CORRIDORS.length)];
      const reverse = rng() > 0.5;
      const pts = reverse ? [...corridor.points].reverse() : corridor.points;
      const jitterLon = (rng() - 0.5) * 0.22;
      const jitterLat = (rng() - 0.5) * 0.16;
      const baseSpeed = category === 'cargo' ? 12 + rng() * 5 : 10.5 + rng() * 3.5;
      const timeOffset = rng() * 8;

      const startIdx = Math.floor(rng() * Math.max(1, pts.length - 2));
      const slice = pts.slice(startIdx, Math.min(pts.length, startIdx + 4));
      if (slice.length < 2) slice.push(pts[pts.length - 1]);

      for (let w = 0; w < slice.length; w++) {
        const [rawLon, rawLat] = slice[w];
        let lon = rawLon + jitterLon;
        let lat = rawLat + jitterLat;
        if (!isOverWater(lon, lat)) {
          lon = rawLon;
          lat = rawLat;
        }
        const t = (w / (slice.length - 1)) * 24;
        const nextPt = slice[Math.min(slice.length - 1, w + 1)];
        const prevPt = slice[Math.max(0, w - 1)];
        const heading = computeBearingDeg(
          prevPt[0],
          prevPt[1],
          nextPt[0],
          nextPt[1]
        );
        waypoints.push({
          lon,
          lat,
          timeHour: Number(((t + timeOffset) % 24.01).toFixed(2)),
          speedKnots: Number((baseSpeed + (rng() - 0.5) * 1.4).toFixed(1)),
          headingDeg: heading,
        });
      }
      waypoints.sort((a, b) => a.timeHour - b.timeHour);
      if (waypoints[0].timeHour > 0) {
        waypoints.unshift({ ...waypoints[0], timeHour: 0 });
      }
      if (waypoints[waypoints.length - 1].timeHour < 24) {
        waypoints.push({ ...waypoints[waypoints.length - 1], timeHour: 24 });
      }
    } else if (category === 'fishing') {
      const ground = FISHING_GROUNDS[Math.floor(rng() * FISHING_GROUNDS.length)];
      let cLon = ground[0] + (rng() - 0.5) * 0.9;
      let cLat = ground[1] + (rng() - 0.5) * 0.7;
      if (!isOverWater(cLon, cLat)) {
        cLon = ground[0];
        cLat = ground[1];
      }
      destination = 'FISHING GROUNDS';
      const steps = 6;
      for (let w = 0; w < steps; w++) {
        const angle = rng() * Math.PI * 2;
        const stepLon = cLon + Math.cos(angle) * 0.18;
        const stepLat = cLat + Math.sin(angle) * 0.12;
        const lon = isOverWater(stepLon, stepLat) ? stepLon : cLon;
        const lat = isOverWater(stepLon, stepLat) ? stepLat : cLat;
        waypoints.push({
          lon,
          lat,
          timeHour: (w / (steps - 1)) * 24,
          speedKnots: Number((2.2 + rng() * 4.5).toFixed(1)),
          headingDeg: Math.round(rng() * 360),
        });
        cLon = lon;
        cLat = lat;
      }
    } else if (category === 'passenger') {
      const route = FERRY_ROUTES[Math.floor(rng() * FERRY_ROUTES.length)];
      destination = route.dest;
      const startAtTo = rng() > 0.5;
      const pA = startAtTo ? route.to : route.from;
      const pB = startAtTo ? route.from : route.to;
      const headingAB = computeBearingDeg(pA[0], pA[1], pB[0], pB[1]);
      const headingBA = (headingAB + 180) % 360;
      const speed = Number((17 + rng() * 5).toFixed(1));
      waypoints.push(
        { lon: pA[0], lat: pA[1], timeHour: 0, speedKnots: speed, headingDeg: headingAB },
        { lon: pB[0], lat: pB[1], timeHour: 8, speedKnots: 0.2, headingDeg: headingAB },
        { lon: pB[0], lat: pB[1], timeHour: 11, speedKnots: speed, headingDeg: headingBA },
        { lon: pA[0], lat: pA[1], timeHour: 19, speedKnots: 0.2, headingDeg: headingBA },
        { lon: pB[0], lat: pB[1], timeHour: 24, speedKnots: speed, headingDeg: headingAB }
      );
    } else {
      // Patrol or Pleasure coastal waters
      const anchorZones: Array<[number, number]> = [
        [-4.1, 51.3],
        [-5.2, 50.2],
        [-3.4, 50.4],
        [-1.3, 50.6],
        [-6.1, 51.6],
        [-8.3, 51.5],
      ];
      const base = anchorZones[Math.floor(rng() * anchorZones.length)];
      const speed = category === 'patrol' ? 14 + rng() * 6 : 6 + rng() * 4;
      destination = category === 'patrol' ? 'COASTAL PATROL' : 'COASTAL CRUISING';
      for (let w = 0; w < 5; w++) {
        const lon = base[0] + (rng() - 0.5) * 0.55;
        const lat = base[1] + (rng() - 0.5) * 0.35;
        waypoints.push({
          lon: isOverWater(lon, lat) ? lon : base[0],
          lat: isOverWater(lon, lat) ? lat : base[1],
          timeHour: (w / 4) * 24,
          speedKnots: Number(speed.toFixed(1)),
          headingDeg: Math.round(rng() * 360),
        });
      }
    }

    // Recompute smooth headings between waypoints
    for (let w = 0; w < waypoints.length - 1; w++) {
      const curr = waypoints[w];
      const next = waypoints[w + 1];
      if (Math.hypot(next.lon - curr.lon, next.lat - curr.lat) > 0.01) {
        curr.headingDeg = computeBearingDeg(curr.lon, curr.lat, next.lon, next.lat);
      }
    }

    // Subtle simulated anomalies on ~3% of background fleet
    let anomalyType: AnomalyType = 'none';
    let anomalyWindow: [number, number] | undefined;
    let anomalyNote: string | undefined;
    const anomalyRoll = rng();
    if (anomalyRoll < 0.014) {
      anomalyType = 'ais_gap';
      const s = Number((2 + rng() * 14).toFixed(1));
      anomalyWindow = [s, Math.min(23.5, Number((s + 2.5 + rng() * 2).toFixed(1)))];
      anomalyNote = 'Intermittent offshore AIS signal dropout (> 2 hours).';
    } else if (anomalyRoll < 0.022 && category === 'fishing') {
      anomalyType = 'loitering';
      anomalyWindow = [6, 18];
      anomalyNote = 'Extended low-speed station keeping outside charted harbour.';
    }

    const prefixes = VESSEL_PREFIXES[category];
    const name = `${prefixes[Math.floor(rng() * prefixes.length)]} ${
      VESSEL_NOUNS[Math.floor(rng() * VESSEL_NOUNS.length)]
    } ${VESSEL_SUFFIXES[Math.floor(rng() * VESSEL_SUFFIXES.length)]}`;

    const sensorSources: SensorSource[] = [
      'AIS-Coastal',
      'AIS-Satellite',
      'Radar-X',
      'Multi-Sensor',
    ];

    vessels.push({
      id: `vsl-sim-${i + 1}`,
      mmsi: String(235000000 + Math.floor(rng() * 999999)),
      imo: String(9100000 + Math.floor(rng() * 899999)),
      name,
      flag: FLAGS[Math.floor(rng() * FLAGS.length)],
      category,
      lengthM:
        category === 'tanker'
          ? Math.round(170 + rng() * 95)
          : category === 'cargo'
          ? Math.round(110 + rng() * 110)
          : category === 'fishing'
          ? Math.round(22 + rng() * 32)
          : Math.round(35 + rng() * 115),
      draughtM: Number((3.2 + rng() * 9.5).toFixed(1)),
      destination,
      sensorSource: sensorSources[Math.floor(rng() * sensorSources.length)],
      waypoints,
      anomalyType,
      anomalyWindow,
      anomalyNote,
    });
  }

  fleetCache.set(totalCount, vessels);
  return vessels;
}

export function interpolateVesselState(
  vessel: Vessel,
  timeHour: number,
  includeTrail = false
): VesselState {
  const wps = vessel.waypoints;
  if (wps.length === 0) {
    return {
      vessel,
      lon: -5,
      lat: 50,
      speedKnots: 0,
      headingDeg: 0,
      isDark: false,
      isAnomalousNow: false,
      trail: [],
    };
  }

  const clamped = Math.max(0, Math.min(24, timeHour));
  let idx = 0;
  for (let i = 0; i < wps.length - 1; i++) {
    if (clamped >= wps[i].timeHour && clamped <= wps[i + 1].timeHour) {
      idx = i;
      break;
    }
    if (clamped > wps[i + 1].timeHour) idx = i + 1;
  }

  const a = wps[idx];
  const b = wps[Math.min(wps.length - 1, idx + 1)];
  const span = Math.max(0.0001, b.timeHour - a.timeHour);
  const alpha = b === a ? 0 : Math.max(0, Math.min(1, (clamped - a.timeHour) / span));

  const lon = a.lon + (b.lon - a.lon) * alpha;
  const lat = a.lat + (b.lat - a.lat) * alpha;
  const speedKnots = a.speedKnots + (b.speedKnots - a.speedKnots) * alpha;
  const headingDeg = a.headingDeg;

  const inWindow =
    vessel.anomalyWindow !== undefined &&
    clamped >= vessel.anomalyWindow[0] &&
    clamped <= vessel.anomalyWindow[1];
  const isDark = vessel.anomalyType === 'ais_gap' && inWindow;
  const isAnomalousNow = vessel.anomalyType !== 'none' && inWindow;

  const trail: Array<{ lon: number; lat: number; timeHour: number; isDark: boolean }> = [];
  if (includeTrail) {
    const trailHours = 6;
    const steps = 16;
    const startT = Math.max(0, clamped - trailHours);
    for (let s = 0; s <= steps; s++) {
      const sampleT = startT + ((clamped - startT) * s) / steps;
      const sample = interpolateVesselState(vessel, sampleT, false);
      trail.push({
        lon: sample.lon,
        lat: sample.lat,
        timeHour: sampleT,
        isDark: sample.isDark,
      });
    }
  }

  return {
    vessel,
    lon,
    lat,
    speedKnots,
    headingDeg,
    isDark,
    isAnomalousNow,
    trail,
  };
}

export const INVESTIGATION_LENSES: InvestigationLens[] = [
  {
    id: 'lens-overview',
    title: 'All Theatre Traffic',
    prompt: 'Show full maritime picture across Western Approaches & Celtic Sea',
    categoryFilter: 'all',
    anomalyFilter: 'all',
    briefSummary:
      'Full-spectrum situational picture integrating coastal VHF AIS, X-band VTS radar, and Polar-04 satellite passes.',
    analyticalObservation:
      'Primary traffic concentrates along the Ushant TSS and Bristol Channel approaches while offshore fishing fleets disperse across Celtic Deep banks.',
    recommendedLayers: {
      zones: true,
      corridors: true,
      clusters: true,
      heatmap: false,
    },
    focusCenter: [-5.6, 50.2],
    focusZoom: 1,
  },
  {
    id: 'lens-dark-gaps',
    title: 'Dark AIS Gaps & Horizon Blackouts',
    prompt: 'Surface vessels suppressing AIS transponders near coastal radar limits',
    categoryFilter: 'all',
    anomalyFilter: ['ais_gap', 'sts_rendezvous'],
    briefSummary:
      'Isolates vessels exhibiting abrupt AIS transmission gaps exceeding 120 minutes and correlates dead-reckoned trajectories against LEO Sat-AIS sweeps.',
    analyticalObservation:
      'MV Atlantic Vega went dark at 08:30 UTC 42 nm SW of Fastnet and converged within 0.3 nm of tanker MT Northumbria outside coastal radar range.',
    recommendedLayers: {
      tracks: true,
      sensors: true,
      zones: true,
      clusters: false,
      heatmap: false,
    },
    focusCenter: [-8.2, 49.5],
    focusZoom: 1.55,
  },
  {
    id: 'lens-mpa-intrusion',
    title: 'Marine Protected Area Compliance',
    prompt: 'Identify slow-moving trawling tracks inside protected benthic habitats',
    categoryFilter: ['fishing', 'patrol'],
    anomalyFilter: ['mpa_intrusion'],
    briefSummary:
      'Filters for fishing activity under 5 knots intersecting Celtic Deep MPA and Haig Fras Conservation Zone polygons, paired with Coast Guard patrol tracks.',
    analyticalObservation:
      'Two vessels (FV Celtic Dawn and FV Armorique IV) exhibit sustained < 3.5 kt course reversals inside protected reef boundaries.',
    recommendedLayers: {
      zones: true,
      tracks: true,
      sensors: false,
      clusters: false,
      heatmap: false,
    },
    focusCenter: [-6.5, 50.6],
    focusZoom: 1.7,
  },
  {
    id: 'lens-tss-deviations',
    title: 'TSS Lane & Blind-Spot Deviations',
    prompt: 'Inspect traffic separation exits & high-density corridor congestion',
    categoryFilter: ['cargo', 'tanker'],
    anomalyFilter: ['route_deviation', 'loitering'],
    briefSummary:
      'Highlights deep-draught commercial vessels deviating from IMO Traffic Separation Schemes or drifting outside designated anchorages.',
    analyticalObservation:
      'MV Severn Courier crossed the Ushant separation zone at 11:30 UTC under CROSS Corsen radar tracking before re-entering the Scilly corridor.',
    recommendedLayers: {
      corridors: true,
      zones: true,
      tracks: true,
      sensors: true,
      clusters: false,
    },
    focusCenter: [-5.6, 49.6],
    focusZoom: 1.5,
  },
  {
    id: 'lens-density-hotspots',
    title: 'Spatial Density & Funnel Bottlenecks',
    prompt: 'Aggregate vessel density to identify channel choke points',
    categoryFilter: 'all',
    anomalyFilter: 'all',
    briefSummary:
      'Switches visual encoding from discrete tracks to spatial kernel density aggregation to reveal high-volume maritime corridors without overplotting.',
    analyticalObservation:
      'Highest spatial convergence occurs in the Dover Strait TSS, Ushant lane merge, and the Milford Haven / Bristol Channel pilotage approaches.',
    recommendedLayers: {
      heatmap: true,
      corridors: true,
      clusters: false,
      tracks: false,
      zones: true,
    },
    focusCenter: [-3.8, 50.1],
    focusZoom: 1.15,
  },
];

export function buildDynamicLensFromPrompt(rawQuery: string): InvestigationLens | null {
  const q = rawQuery.trim().toLowerCase();
  if (!q) return null;

  if (q.includes('gap') || q.includes('dark') || q.includes('sts') || q.includes('rendezvous')) {
    return {
      ...INVESTIGATION_LENSES[1],
      id: 'lens-custom-dark',
      title: `Adaptive Focus: "${rawQuery.trim()}"`,
      prompt: rawQuery.trim(),
    };
  }
  if (q.includes('mpa') || q.includes('fish') || q.includes('protected') || q.includes('celtic')) {
    return {
      ...INVESTIGATION_LENSES[2],
      id: 'lens-custom-mpa',
      title: `Adaptive Focus: "${rawQuery.trim()}"`,
      prompt: rawQuery.trim(),
    };
  }
  if (q.includes('tss') || q.includes('ushant') || q.includes('deviation') || q.includes('route')) {
    return {
      ...INVESTIGATION_LENSES[3],
      id: 'lens-custom-tss',
      title: `Adaptive Focus: "${rawQuery.trim()}"`,
      prompt: rawQuery.trim(),
    };
  }
  if (q.includes('density') || q.includes('heat') || q.includes('cluster') || q.includes('choke')) {
    return {
      ...INVESTIGATION_LENSES[4],
      id: 'lens-custom-density',
      title: `Adaptive Focus: "${rawQuery.trim()}"`,
      prompt: rawQuery.trim(),
    };
  }

  // Category-based dynamic composition
  const categories: VesselCategory[] = [];
  if (q.includes('tanker')) categories.push('tanker');
  if (q.includes('cargo')) categories.push('cargo');
  if (q.includes('patrol') || q.includes('coast')) categories.push('patrol');
  if (q.includes('ferry') || q.includes('passenger')) categories.push('passenger');

  return {
    id: 'lens-custom-query',
    title: `Adaptive Focus: "${rawQuery.trim()}"`,
    prompt: rawQuery.trim(),
    categoryFilter: categories.length > 0 ? categories : 'all',
    anomalyFilter: q.includes('anomal') || q.includes('alert') ? ['ais_gap', 'mpa_intrusion', 'sts_rendezvous', 'route_deviation', 'loitering'] : 'all',
    briefSummary: `Dynamically composed spatial lens filtering maritime tracks matching "${rawQuery.trim()}" across current playback epoch.`,
    analyticalObservation:
      'Background traffic attenuated to 15% luminance to surface matching tracks and sensor coverage context without modal alert interruption.',
    recommendedLayers: {
      tracks: true,
      zones: true,
      clusters: categories.length === 0,
    },
    focusCenter: [-5.6, 50.2],
    focusZoom: 1.15,
  };
}
