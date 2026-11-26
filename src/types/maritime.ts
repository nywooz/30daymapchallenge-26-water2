export type VesselCategory =
  | 'cargo'
  | 'tanker'
  | 'fishing'
  | 'passenger'
  | 'patrol'
  | 'pleasure';

export type AnomalyType =
  | 'none'
  | 'ais_gap'
  | 'mpa_intrusion'
  | 'sts_rendezvous'
  | 'route_deviation'
  | 'loitering';

export type SensorSource =
  | 'AIS-Coastal'
  | 'AIS-Satellite'
  | 'Radar-X'
  | 'Multi-Sensor';

export interface Waypoint {
  lon: number;
  lat: number;
  timeHour: number; // 0.0 to 24.0 UTC
  speedKnots: number;
  headingDeg: number;
}

export interface Vessel {
  id: string;
  mmsi: string;
  imo: string;
  name: string;
  flag: string;
  category: VesselCategory;
  lengthM: number;
  draughtM: number;
  destination: string;
  sensorSource: SensorSource;
  waypoints: Waypoint[];
  anomalyType: AnomalyType;
  anomalyNote?: string;
  anomalyWindow?: [number, number]; // [startHour, endHour]
}

export interface VesselState {
  vessel: Vessel;
  lon: number;
  lat: number;
  speedKnots: number;
  headingDeg: number;
  isDark: boolean; // True if inside an AIS gap window at current time
  isAnomalousNow: boolean;
  trail: Array<{ lon: number; lat: number; timeHour: number; isDark: boolean }>;
}

export interface MaritimeZone {
  id: string;
  name: string;
  shortLabel: string;
  type: 'eez' | 'mpa' | 'tss' | 'exclusion';
  polygon: Array<[number, number]>; // [lon, lat]
  description: string;
}

export interface SensorStation {
  id: string;
  name: string;
  kind: 'coastal_radar' | 'coastal_ais' | 'leo_satellite';
  lon: number;
  lat: number;
  rangeNm: number;
  azimuthStartDeg?: number;
  azimuthEndDeg?: number;
  altitudeKm?: number;
  description: string;
}

export interface ShippingCorridor {
  id: string;
  name: string;
  points: Array<[number, number]>;
  trafficIntensity: 'high' | 'medium';
}

export type RenderMode = '2d_projection' | '3d_globe';

export type OsmBaseStyle = 'dark_nautical' | 'standard_osm';

export type WorkspaceTab = 'map' | 'globe' | 'investigation' | 'architecture';

export interface TourStep {
  id: string;
  stepNumber: number;
  title: string;
  subtitle: string;
  description: string;
  durationMs: number;
  tab: WorkspaceTab;
  renderMode: RenderMode;
  timeHour: number;
  lensId?: string;
  selectedVesselId?: string | null;
  layers?: Partial<LayerVisibility>;
  focusCenter?: [number, number];
  focusZoom?: number;
}

export interface LayerVisibility {
  tracks: boolean;
  heatmap: boolean;
  clusters: boolean;
  zones: boolean;
  sensors: boolean;
  corridors: boolean;
  graticule: boolean;
}

export interface InvestigationLens {
  id: string;
  title: string;
  prompt: string;
  categoryFilter: VesselCategory[] | 'all';
  anomalyFilter: AnomalyType[] | 'all';
  briefSummary: string;
  analyticalObservation: string;
  recommendedLayers: Partial<LayerVisibility>;
  focusCenter: [number, number]; // [lon, lat]
  focusZoom: number;
}

export interface PerformanceMetrics {
  fps: number;
  frameMs: number;
  computeMs: number;
  activeVessels: number;
  visibleClusters: number;
  drawCalls: number;
  rendererName: string;
  isSoftwareGl: boolean;
}

export interface SpatialCluster {
  id: string;
  lon: number;
  lat: number;
  screenX: number;
  screenY: number;
  count: number;
  anomalyCount: number;
  dominantCategory: VesselCategory;
  vesselIds: string[];
}
