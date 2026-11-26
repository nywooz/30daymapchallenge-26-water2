import { MaritimeZone, SensorStation, ShippingCorridor } from '../types/maritime';

export interface LandPolygon {
  id: string;
  name: string;
  coordinates: Array<[number, number]>; // [lon, lat]
}

/**
 * Curated geographic polygons for the North-East Atlantic, Celtic Sea,
 * Bristol Channel, English Channel, and Western Approaches.
 * Embedded locally for deterministic, zero-network rendering in both
 * d3-geo 2D projections and 3D Three.js spherical textures.
 */
export const LAND_POLYGONS: LandPolygon[] = [
  {
    id: 'great-britain',
    name: 'Great Britain',
    coordinates: [
      [-5.71, 50.07], // Land's End
      [-5.18, 50.01], // Lizard Point
      [-4.14, 50.36], // Plymouth Sound
      [-3.53, 50.45], // Torbay
      [-2.45, 50.56], // Weymouth / Portland
      [-1.55, 50.66], // Isle of Wight West
      [-1.08, 50.72], // Portsmouth
      [0.25, 50.74], // Beachy Head
      [1.32, 51.12], // Dover
      [1.44, 51.38], // North Foreland
      [0.75, 51.45], // Thames Mouth South
      [1.18, 51.78], // Clacton
      [1.76, 52.48], // Lowestoft
      [1.34, 52.95], // Cromer
      [0.36, 52.92], // The Wash
      [0.12, 53.55], // Humber Mouth
      [-0.08, 54.12], // Flamborough Head
      [-1.12, 54.62], // Teesmouth
      [-1.42, 55.02], // Tynemouth
      [-1.68, 55.62], // Berwick-upon-Tweed
      [-2.58, 56.02], // Firth of Forth South
      [-3.18, 56.06], // Edinburgh / Leith
      [-2.62, 56.46], // Dundee / Tay
      [-2.08, 57.15], // Aberdeen
      [-1.78, 57.68], // Fraserburgh
      [-3.32, 57.68], // Moray Firth
      [-4.18, 57.58], // Inverness
      [-3.10, 58.64], // Duncansby Head / John o' Groats
      [-5.01, 58.62], // Cape Wrath
      [-5.78, 57.88], // Ullapool
      [-6.25, 57.12], // Skye / Mallaig
      [-5.78, 56.42], // Oban / Mull
      [-5.62, 55.32], // Mull of Kintyre
      [-4.72, 55.58], // Firth of Clyde
      [-5.05, 54.82], // Stranraer
      [-3.62, 54.78], // Solway Firth
      [-3.25, 54.12], // Barrow-in-Furness
      [-3.05, 53.45], // Liverpool Bay / Mersey
      [-3.82, 53.32], // Llandudno
      [-4.68, 53.32], // Anglesey
      [-4.75, 52.78], // Cardigan Bay North
      [-4.08, 52.41], // Aberystwyth
      [-5.28, 51.88], // St Davids Head
      [-5.08, 51.68], // Milford Haven
      [-4.12, 51.55], // Swansea Bay
      [-3.18, 51.45], // Cardiff
      [-2.68, 51.55], // Avonmouth / Bristol Channel Head
      [-3.02, 51.22], // Weston / Bridgwater Bay
      [-3.48, 51.20], // Minehead
      [-4.12, 51.22], // Ilfracombe
      [-4.54, 51.01], // Hartland Point
      [-5.08, 50.42], // Newquay
      [-5.71, 50.07],
    ],
  },
  {
    id: 'ireland',
    name: 'Ireland',
    coordinates: [
      [-6.25, 52.18], // Rosslare / Carnsore Point
      [-7.12, 52.12], // Waterford
      [-8.28, 51.78], // Cork Harbour
      [-9.36, 51.48], // Baltimore / Fastnet Coast
      [-10.18, 51.65], // Bantry / Dursey
      [-10.38, 51.92], // Valentia Island
      [-10.48, 52.14], // Dingle
      [-9.94, 52.56], // Shannon Estuary
      [-9.45, 53.18], // Galway Bay
      [-10.12, 53.85], // Achill Island
      [-9.88, 54.28], // Belmullet
      [-8.48, 54.65], // Donegal Bay
      [-8.25, 55.15], // Bloody Foreland
      [-7.35, 55.36], // Malin Head
      [-6.15, 55.22], // Rathlin / Fair Head
      [-5.82, 54.68], // Belfast Lough
      [-5.48, 54.35], // Strangford
      [-6.18, 53.88], // Dundalk Bay
      [-6.08, 53.34], // Dublin Bay
      [-6.02, 52.82], // Wicklow Head
      [-6.25, 52.18],
    ],
  },
  {
    id: 'france-brittany-normandy',
    name: 'France & Low Countries',
    coordinates: [
      [4.12, 51.92], // Rotterdam
      [2.92, 51.24], // Ostend
      [2.38, 51.04], // Dunkirk
      [1.82, 50.96], // Calais
      [1.58, 50.72], // Boulogne
      [1.12, 49.94], // Dieppe
      [0.10, 49.48], // Le Havre
      [-1.22, 49.42], // Utah Beach
      [-1.62, 49.68], // Cherbourg
      [-1.94, 49.68], // Cap de la Hague
      [-1.62, 48.64], // Mont-Saint-Michel Bay
      [-2.02, 48.65], // Saint-Malo
      [-3.48, 48.82], // Lannion
      [-4.78, 48.46], // Ushant / Pointe Saint-Mathieu
      [-4.48, 48.36], // Brest Roadstead
      [-4.72, 48.04], // Pointe du Raz
      [-3.95, 47.82], // Concarneau
      [-3.12, 47.48], // Quiberon
      [-2.24, 47.26], // Saint-Nazaire / Loire
      [-1.18, 46.15], // La Rochelle
      [-1.15, 45.58], // Gironde Estuary
      [-1.25, 44.62], // Arcachon
      [-1.78, 43.38], // Biarritz / San Sebastian
      [4.50, 43.38], // Inland closure east
      [5.50, 52.40],
      [4.12, 51.92],
    ],
  },
  {
    id: 'spain-north',
    name: 'Northern Spain',
    coordinates: [
      [-1.78, 43.38],
      [-2.94, 43.35], // Bilbao
      [-3.81, 43.47], // Santander
      [-5.66, 43.55], // Gijon
      [-7.05, 43.56], // Ribadeo
      [-8.39, 43.38], // A Coruna
      [-9.29, 42.88], // Cape Finisterre
      [-8.86, 42.15], // Vigo
      [-8.86, 41.20],
      [-1.78, 41.20],
      [-1.78, 43.38],
    ],
  },
  {
    id: 'scilly-isles',
    name: 'Isles of Scilly',
    coordinates: [
      [-6.38, 49.94],
      [-6.26, 49.95],
      [-6.27, 49.89],
      [-6.39, 49.90],
      [-6.38, 49.94],
    ],
  },
  {
    id: 'jersey-guernsey',
    name: 'Channel Islands',
    coordinates: [
      [-2.24, 49.25],
      [-2.02, 49.24],
      [-2.04, 49.16],
      [-2.24, 49.17],
      [-2.24, 49.25],
    ],
  },
];

export const MARITIME_ZONES: MaritimeZone[] = [
  {
    id: 'zone-celtic-mpa',
    name: 'Celtic Deep Marine Protected Area',
    shortLabel: 'Celtic Deep MPA',
    type: 'mpa',
    polygon: [
      [-6.45, 51.35],
      [-5.55, 51.35],
      [-5.45, 50.72],
      [-6.45, 50.72],
      [-6.45, 51.35],
    ],
    description:
      'Restricted benthic habitat & cetacean conservation zone. Bottom-contact fishing prohibited; transit permitted above 8 kts.',
  },
  {
    id: 'zone-western-mpa',
    name: 'Haig Fras Conservation Zone',
    shortLabel: 'Haig Fras MPA',
    type: 'mpa',
    polygon: [
      [-8.15, 50.48],
      [-7.25, 50.48],
      [-7.25, 49.98],
      [-8.15, 49.98],
      [-8.15, 50.48],
    ],
    description:
      'Offshore rocky reef special area of conservation 95 km WNW of Isles of Scilly.',
  },
  {
    id: 'zone-ushant-tss',
    name: 'Ushant Traffic Separation Scheme',
    shortLabel: 'Ushant TSS',
    type: 'tss',
    polygon: [
      [-5.65, 48.88],
      [-4.95, 48.72],
      [-5.08, 48.42],
      [-5.82, 48.58],
      [-5.65, 48.88],
    ],
    description:
      'IMO-mandated dual-lane separation corridor governing deep-draught tanker & container transits.',
  },
  {
    id: 'zone-dover-tss',
    name: 'Dover Strait TSS',
    shortLabel: 'Dover TSS',
    type: 'tss',
    polygon: [
      [1.15, 51.18],
      [1.82, 51.28],
      [1.92, 50.98],
      [1.22, 50.88],
      [1.15, 51.18],
    ],
    description:
      'High-density mandatory routing strait monitored continuously by Channel Navigation Information Service.',
  },
  {
    id: 'zone-uk-eez',
    name: 'UK Western Approaches EEZ Sector',
    shortLabel: 'UK EEZ Boundary',
    type: 'eez',
    polygon: [
      [-10.8, 52.2],
      [-6.7, 52.05],
      [-6.45, 50.05],
      [-5.4, 48.85],
      [-1.8, 49.85],
      [1.45, 51.1],
      [2.2, 52.4],
      [2.2, 47.4],
      [-10.8, 47.4],
      [-10.8, 52.2],
    ],
    description:
      'Joint UK/French/Irish maritime boundary surveillance boundary across the Western Approaches.',
  },
];

export const SENSOR_STATIONS: SensorStation[] = [
  {
    id: 'sen-hartland',
    name: 'Hartland Point Coastal Radar & AIS',
    kind: 'coastal_radar',
    lon: -4.54,
    lat: 51.01,
    rangeNm: 48,
    azimuthStartDeg: 215,
    azimuthEndDeg: 65,
    description: 'Bristol Channel & Lundy Approaches X-band coastal surveillance radar.',
  },
  {
    id: 'sen-landsend',
    name: "Land's End VTS AIS Base",
    kind: 'coastal_ais',
    lon: -5.71,
    lat: 50.07,
    rangeNm: 62,
    azimuthStartDeg: 140,
    azimuthEndDeg: 35,
    description: 'High-elevation coastal VHF AIS receiver covering Scilly TSS.',
  },
  {
    id: 'sen-milford',
    name: 'Milford Haven VTS Radar',
    kind: 'coastal_radar',
    lon: -5.12,
    lat: 51.69,
    rangeNm: 42,
    azimuthStartDeg: 165,
    azimuthEndDeg: 315,
    description: 'Deep-water tanker terminal harbour & Celtic Deep approach radar.',
  },
  {
    id: 'sen-ushant',
    name: 'Ushant CROSS Corsen Radar',
    kind: 'coastal_radar',
    lon: -4.82,
    lat: 48.45,
    rangeNm: 55,
    azimuthStartDeg: 205,
    azimuthEndDeg: 55,
    description: 'Primary French maritime surveillance station monitoring Ushant TSS.',
  },
  {
    id: 'sen-valentia',
    name: 'Valentia Island Coastal AIS',
    kind: 'coastal_ais',
    lon: -10.38,
    lat: 51.92,
    rangeNm: 68,
    azimuthStartDeg: 150,
    azimuthEndDeg: 15,
    description: 'Irish Southwest Atlantic AIS base covering Fastnet offshore corridor.',
  },
  {
    id: 'sen-dover',
    name: 'Dover Strait CNIS Radar',
    kind: 'coastal_radar',
    lon: 1.32,
    lat: 51.12,
    rangeNm: 38,
    azimuthStartDeg: 55,
    azimuthEndDeg: 235,
    description: 'Dual-band vessel traffic service covering the Dover Strait TSS.',
  },
  {
    id: 'sen-leo-1',
    name: 'LEO Sat-AIS Pass (Polar-04)',
    kind: 'leo_satellite',
    lon: -8.2,
    lat: 49.4,
    rangeNm: 210,
    altitudeKm: 560,
    description: 'Low-Earth Orbit satellite AIS collector providing offshore dark-zone sweeps.',
  },
];

export const SHIPPING_CORRIDORS: ShippingCorridor[] = [
  {
    id: 'corridor-atlantic-channel',
    name: 'Western Approaches — English Channel Mainline',
    trafficIntensity: 'high',
    points: [
      [-11.5, 48.2],
      [-8.4, 48.55],
      [-5.55, 48.78],
      [-3.1, 49.65],
      [-0.4, 50.35],
      [1.45, 51.05],
      [2.65, 51.65],
    ],
  },
  {
    id: 'corridor-biscay-ushant',
    name: 'Bay of Biscay — Ushant Tanker Lane',
    trafficIntensity: 'high',
    points: [
      [-9.6, 44.2],
      [-7.4, 46.2],
      [-5.65, 48.25],
      [-5.42, 48.72],
    ],
  },
  {
    id: 'corridor-bristol-channel',
    name: 'Celtic Sea — Bristol & Milford Haven Approach',
    trafficIntensity: 'medium',
    points: [
      [-9.2, 49.8],
      [-6.8, 50.65],
      [-5.45, 51.25],
      [-4.2, 51.35],
      [-3.25, 51.4],
    ],
  },
  {
    id: 'corridor-irish-sea',
    name: 'St George Channel — Irish Sea Corridor',
    trafficIntensity: 'medium',
    points: [
      [-6.8, 50.65],
      [-6.0, 51.85],
      [-5.45, 53.05],
      [-4.8, 54.15],
    ],
  },
  {
    id: 'corridor-fastnet-north',
    name: 'Fastnet — West Ireland Northbound',
    trafficIntensity: 'medium',
    points: [
      [-11.2, 49.4],
      [-10.4, 50.9],
      [-10.85, 52.3],
      [-10.9, 54.0],
    ],
  },
];
