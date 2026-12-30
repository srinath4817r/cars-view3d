export type CarSilhouetteId = 'amggtbs' | 'a7';
export type CarCategory = 'SUV' | 'Hypercar' | 'Track' | 'GT' | 'Sedan' | 'Luxury';

export type PaintFinish = {
  id: string;
  name: string;
  hex: string;
  uiAccent: string;
  uiBright: string;
  accentHex?: string;
  metalness: number;
  roughness: number;
  clearcoat: number;
  clearcoatRoughness: number;
  priceDelta: number;
};

export type RimOption = {
  id: 'aero-carbon' | 'v-spoke' | 'split-dark' | 'turbine';
  name: string;
  subtitle: string;
  priceDelta: number;
};

export type CaliperOption = {
  id: string;
  name: string;
  hex: string;
};

export type CarModelSpec = {
  id: string;
  silhouette: CarSilhouetteId;
  bayNumber: string;
  shortPill: string;
  backdropTitle: string;
  name: string;
  subtitle: string;
  category: CarCategory;
  badge: string;
  edition: string;
  price: number;
  horsepower: number;
  kw: number;
  torqueNm: number;
  torqueRpm: string;
  weightKg: number;
  cargoLiters: number;
  transmission: string;
  drivetrain: string;
  zeroToHundred: number;
  topSpeedKmh: number;
  lapTime: string;
  engine: string;
  displacement: string;
  redline: string;
  exhaustType: 'v12' | 'v16' | 'v8' | 'v6tt' | 'ev';
  dragCd: number;
  downforceAt300: number;
  frontBalancePct: number;
  coolingKw: number;
  defaultPaintId: string;
  factoryColorOnly?: boolean;
  availablePaintIds?: string[];
  bayImage: string;
  cockpitImage: string;
  deliveryWindow: string;
  highlightColor: string;
  modelUrl: string;
  modelFormat: 'fbx' | 'glb';
  modelSizeLabel: string;
  modelYawOffset?: number;
  interiorCamera: {
    pos: [number, number, number];
    target: [number, number, number];
    fov: number;
  };
  torqueCurve: number[];
  dimensions: {
    length: number;
    width: number;
    height: number;
    wheelbase: number;
  };
};

export const PAINT_FINISHES: PaintFinish[] = [
  { id: 'papaya-amber', name: 'Solar Amber', hex: '#d97d18', uiAccent: '#f59e2d', uiBright: '#ffbe63', accentHex: '#ffc766', metalness: 0.42, roughness: 0.34, clearcoat: 0.65, clearcoatRoughness: 0.16, priceDelta: 0 },
  { id: 'obsidian-carbon', name: 'Obsidian Black', hex: '#1c1f24', uiAccent: '#c49b5a', uiBright: '#e8cfa0', accentHex: '#f59e2d', metalness: 0.48, roughness: 0.34, clearcoat: 0.68, clearcoatRoughness: 0.15, priceDelta: 0 },
  { id: 'violet-metallic', name: 'Violet Metallic', hex: '#57288f', uiAccent: '#9354e8', uiBright: '#c59bff', accentHex: '#d4b5ff', metalness: 0.48, roughness: 0.32, clearcoat: 0.65, clearcoatRoughness: 0.16, priceDelta: 2800 },
  { id: 'electric-cyan', name: 'Electric Cyan', hex: '#1289a3', uiAccent: '#1cb5d6', uiBright: '#72e3fa', accentHex: '#8be9fd', metalness: 0.45, roughness: 0.32, clearcoat: 0.65, clearcoatRoughness: 0.16, priceDelta: 2400 },
  { id: 'crimson-rosso', name: 'Crimson Red', hex: '#9e1c24', uiAccent: '#d92b36', uiBright: '#ff737c', accentHex: '#ff6f61', metalness: 0.44, roughness: 0.32, clearcoat: 0.68, clearcoatRoughness: 0.15, priceDelta: 2200 },
  { id: 'matte-silver', name: 'Satin Silver', hex: '#9299a3', uiAccent: '#9aa4b2', uiBright: '#dde3ec', accentHex: '#f4f1ea', metalness: 0.52, roughness: 0.42, clearcoat: 0.35, clearcoatRoughness: 0.28, priceDelta: 1800 },
  { id: 'glacial-white', name: 'Glacial White', hex: '#cfd3d9', uiAccent: '#b8c2cf', uiBright: '#f1f5f9', accentHex: '#181a1f', metalness: 0.18, roughness: 0.34, clearcoat: 0.55, clearcoatRoughness: 0.18, priceDelta: 1400 },
  { id: 'stealth-grey', name: 'Stealth Grey', hex: '#4f555d', uiAccent: '#7b8491', uiBright: '#c6cdd6', accentHex: '#e12b38', metalness: 0.42, roughness: 0.36, clearcoat: 0.55, clearcoatRoughness: 0.2, priceDelta: 1600 },
];

export const RIM_OPTIONS: RimOption[] = [
  { id: 'aero-carbon', name: '22" 5-V-Spoke Trapezoid', subtitle: 'Forged anthracite', priceDelta: 4500 },
  { id: 'v-spoke', name: '23" Rotor Design', subtitle: 'Machined diamond alloy', priceDelta: 5800 },
  { id: 'split-dark', name: 'Matte Black 5-Spoke', subtitle: 'Track satin finish', priceDelta: 3200 },
  { id: 'turbine', name: 'Turbine Bronze Forged', subtitle: 'Active cooling vanes', priceDelta: 6400 },
];

export const CALIPER_OPTIONS: CaliperOption[] = [
  { id: 'amber-gold', name: 'Amber Gold', hex: '#f59e2d' },
  { id: 'racing-red', name: 'Gloss Red', hex: '#dc2626' },
  { id: 'gloss-black', name: 'Carbon Black', hex: '#1e2024' },
  { id: 'acid-yellow', name: 'Acid Yellow', hex: '#d9ec22' },
];

const CURVE_NA = [0.42, 0.62, 0.78, 0.9, 0.98, 1.0, 0.96, 0.88];
const CURVE_TT = [0.46, 0.84, 0.98, 1.0, 0.98, 0.94, 0.88, 0.78];

function makeCar(
  c: Partial<CarModelSpec> &
    Pick<
      CarModelSpec,
      | 'id'
      | 'bayNumber'
      | 'shortPill'
      | 'backdropTitle'
      | 'name'
      | 'subtitle'
      | 'category'
      | 'price'
      | 'horsepower'
      | 'zeroToHundred'
      | 'topSpeedKmh'
      | 'weightKg'
      | 'engine'
      | 'modelUrl'
      | 'modelSizeLabel'
      | 'defaultPaintId'
      | 'interiorCamera'
    >
): CarModelSpec {
  const isSuv = c.category === 'SUV';
  const isSedan = c.category === 'Sedan' || c.category === 'Luxury';
  return {
    silhouette: 'amggtbs',
    badge: c.category.toUpperCase(),
    edition: `${c.modelFormat === 'fbx' ? 'FBX' : 'GLB'} 3D MODEL`,
    kw: Math.round(c.horsepower * 0.7457),
    torqueNm: Math.round(c.horsepower * 1.12),
    torqueRpm: '3,000 RPM',
    cargoLiters: isSuv ? 1050 : isSedan ? 495 : 220,
    transmission: '7-Speed Dual-Clutch',
    drivetrain: isSuv || isSedan ? 'AWD' : 'RWD',
    lapTime: '1:58.00',
    displacement: c.engine,
    redline: '7,500 RPM Redline',
    exhaustType: c.exhaustType ?? 'v8',
    dragCd: isSuv ? 0.36 : 0.29,
    downforceAt300: isSuv ? 260 : 820,
    frontBalancePct: 46,
    coolingKw: isSuv ? 110 : 145,
    bayImage: '/assets/bay-jesko.jpg',
    cockpitImage: '/assets/cockpit-crimson.jpg',
    deliveryWindow: 'LIVE 3D',
    highlightColor: getPaintById(c.defaultPaintId).hex,
    modelFormat: 'glb',
    torqueCurve: isSuv || isSedan ? CURVE_TT : CURVE_NA,
    dimensions: isSuv
      ? { length: 4.92, width: 1.98, height: 1.92, wheelbase: 2.89 }
      : isSedan
        ? { length: 5.05, width: 1.95, height: 1.48, wheelbase: 3.0 }
        : { length: 4.62, width: 2.0, height: 1.24, wheelbase: 2.68 },
    ...c,
  };
}

/**
 * All 18 verified GLB vehicles with roof-calibrated interiorCamera positions
 * computed directly from each GLB's normalized bounding box & steering/cabin nodes.
 */
export const CAR_MODELS: CarModelSpec[] = [
  makeCar({
    id: 'amg-gt-black-series',
    bayNumber: '01',
    shortPill: 'AMG GT BLACK',
    backdropTitle: 'GT BLACK',
    name: 'Mercedes-AMG GT Black Series',
    subtitle: '4.0L Flat-Plane BiTurbo V8 • Track Aero',
    category: 'Track',
    badge: 'V8 BLACK SERIES',
    edition: '2021 EDITION • GLB 3D MODEL',
    price: 325000,
    horsepower: 720,
    torqueNm: 800,
    torqueRpm: '2,000 RPM',
    weightKg: 1540,
    cargoLiters: 285,
    transmission: '7-Speed AMG Speedshift DCT',
    drivetrain: 'Rear-Wheel Drive',
    zeroToHundred: 3.2,
    topSpeedKmh: 325,
    engine: '4.0L Flat-Plane BiTurbo V8',
    displacement: '3,982 cc M178 LS2 V8',
    redline: '7,200 RPM Redline',
    exhaustType: 'v8',
    dragCd: 0.3,
    downforceAt300: 1080,
    defaultPaintId: 'obsidian-carbon',
    availablePaintIds: ['obsidian-carbon', 'papaya-amber', 'violet-metallic', 'electric-cyan', 'crimson-rosso', 'matte-silver', 'glacial-white', 'stealth-grey'],
    modelUrl: '/models/amg-gt-black-series.glb',
    modelSizeLabel: '18.3 MB GLB',
    interiorCamera: { pos: [0.0, 1.04, -0.46], target: [0.0, 0.86, 1.3], fov: 64 },
    dimensions: { length: 4.55, width: 2.0, height: 1.28, wheelbase: 2.63 },
  }),
  makeCar({
    id: 'ferrari-laferrari',
    bayNumber: '02',
    shortPill: 'LAFERRARI',
    backdropTitle: 'LAFERRARI',
    name: 'Ferrari LaFerrari',
    subtitle: '6.3L V12 HY-KERS • Carbon Monocoque',
    category: 'Hypercar',
    price: 1850000,
    horsepower: 950,
    zeroToHundred: 2.6,
    topSpeedKmh: 352,
    weightKg: 1585,
    engine: '6.3L V12 HY-KERS',
    exhaustType: 'v12',
    defaultPaintId: 'crimson-rosso',
    factoryColorOnly: true,
    modelUrl: '/models/ferrari-laferrari.glb',
    modelSizeLabel: '2.2 MB GLB',
    interiorCamera: { pos: [0.0, 0.8, -0.22], target: [0.0, 0.72, 1.15], fov: 68 },
  }),
  makeCar({
    id: 'lamborghini-revuelto',
    bayNumber: '03',
    shortPill: 'REVUELTO SV',
    backdropTitle: 'REVUELTO',
    name: 'Lamborghini Revuelto SV',
    subtitle: '6.5L V12 Plug-In Hybrid • Tri-Motor',
    category: 'Hypercar',
    price: 608000,
    horsepower: 1001,
    zeroToHundred: 2.5,
    topSpeedKmh: 350,
    weightKg: 1772,
    engine: '6.5L V12 Tri-Motor Hybrid',
    exhaustType: 'v12',
    defaultPaintId: 'papaya-amber',
    availablePaintIds: ['papaya-amber', 'obsidian-carbon', 'violet-metallic', 'electric-cyan', 'crimson-rosso', 'glacial-white'],
    modelUrl: '/models/lamborghini-revuelto.glb',
    modelSizeLabel: '15.4 MB GLB',
    interiorCamera: { pos: [0.0, 0.79, -0.22], target: [0.0, 0.7, 1.15], fov: 68 },
  }),
  makeCar({
    id: 'mclaren-p1',
    bayNumber: '04',
    shortPill: 'MCLAREN P1',
    backdropTitle: 'MCLAREN P1',
    name: 'McLaren P1',
    subtitle: '3.8L Twin-Turbo V8 • Hybrid Active Aero',
    category: 'Hypercar',
    price: 1350000,
    horsepower: 903,
    zeroToHundred: 2.8,
    topSpeedKmh: 350,
    weightKg: 1490,
    engine: '3.8L BiTurbo V8 Hybrid',
    exhaustType: 'v8',
    defaultPaintId: 'papaya-amber',
    availablePaintIds: ['papaya-amber', 'electric-cyan', 'violet-metallic', 'obsidian-carbon', 'glacial-white'],
    modelUrl: '/models/mclaren-p1.glb',
    modelSizeLabel: '10.8 MB GLB',
    interiorCamera: { pos: [0.0, 1.06, -0.28], target: [0.0, 0.9, 1.25], fov: 64 },
  }),
  makeCar({
    id: 'porsche-gt3-rs',
    bayNumber: '05',
    shortPill: '911 GT3 RS',
    backdropTitle: 'GT3 RS',
    name: 'Porsche 911 GT3 RS',
    subtitle: '4.0L Naturally Aspirated Flat-6 • DRS',
    category: 'Track',
    price: 241300,
    horsepower: 518,
    zeroToHundred: 3.0,
    topSpeedKmh: 296,
    weightKg: 1450,
    engine: '4.0L NA Flat-6',
    exhaustType: 'v6tt',
    downforceAt300: 1200,
    defaultPaintId: 'glacial-white',
    availablePaintIds: ['glacial-white', 'papaya-amber', 'crimson-rosso', 'electric-cyan', 'stealth-grey'],
    modelUrl: '/models/porsche-gt3-rs.glb',
    modelSizeLabel: '17.5 MB GLB',
    interiorCamera: { pos: [0.0, 1.02, -0.22], target: [0.0, 0.82, 1.25], fov: 66 },
  }),
  makeCar({
    id: 'bugatti-chiron',
    bayNumber: '06',
    shortPill: 'CHIRON',
    backdropTitle: 'CHIRON',
    name: 'Bugatti Chiron Top Edition',
    subtitle: '8.0L Quad-Turbo W16 • Grand Tourer',
    category: 'Hypercar',
    price: 3300000,
    horsepower: 1500,
    zeroToHundred: 2.4,
    topSpeedKmh: 420,
    weightKg: 1995,
    drivetrain: 'AWD',
    engine: '8.0L Quad-Turbo W16',
    exhaustType: 'v16',
    defaultPaintId: 'electric-cyan',
    factoryColorOnly: true,
    modelUrl: '/models/bugatti-chiron.glb',
    modelSizeLabel: '14.7 MB GLB',
    interiorCamera: { pos: [0.0, 0.9, -0.26], target: [0.0, 0.82, 1.2], fov: 68 },
  }),
  makeCar({
    id: 'porsche-918-spyder',
    bayNumber: '07',
    shortPill: '918 SPYDER',
    backdropTitle: '918 SPYDER',
    name: 'Porsche 918 Spyder',
    subtitle: '4.6L V8 Plug-In Hybrid • Weissach',
    category: 'Hypercar',
    price: 1650000,
    horsepower: 887,
    zeroToHundred: 2.6,
    topSpeedKmh: 345,
    weightKg: 1634,
    drivetrain: 'AWD Hybrid',
    engine: '4.6L V8 PHEV',
    exhaustType: 'v8',
    defaultPaintId: 'matte-silver',
    availablePaintIds: ['matte-silver', 'obsidian-carbon', 'glacial-white', 'crimson-rosso'],
    modelUrl: '/models/porsche-918-spyder.glb',
    modelSizeLabel: '13.2 MB GLB',
    interiorCamera: { pos: [0.0, 0.9, -0.24], target: [0.0, 0.82, 1.2], fov: 66 },
  }),
  makeCar({
    id: 'mclaren-spider',
    bayNumber: '08',
    shortPill: 'MCLAREN SPIDER',
    backdropTitle: 'SPIDER',
    name: 'McLaren Spider',
    subtitle: '4.0L Twin-Turbo V8 • Open-Top Carbon',
    category: 'Hypercar',
    price: 342000,
    horsepower: 710,
    zeroToHundred: 2.9,
    topSpeedKmh: 341,
    weightKg: 1468,
    engine: '4.0L BiTurbo V8',
    exhaustType: 'v8',
    defaultPaintId: 'electric-cyan',
    availablePaintIds: ['electric-cyan', 'papaya-amber', 'crimson-rosso', 'obsidian-carbon', 'matte-silver'],
    modelUrl: '/models/mclaren-spider.glb',
    modelSizeLabel: '10.4 MB GLB',
    interiorCamera: { pos: [0.0, 0.86, -0.24], target: [0.0, 0.78, 1.2], fov: 68 },
  }),
  makeCar({
    id: 'aston-martin-dbs-zagato',
    bayNumber: '09',
    shortPill: 'DBS ZAGATO',
    backdropTitle: 'ZAGATO',
    name: 'Aston Martin DBS GT Zagato',
    subtitle: '5.2L Twin-Turbo V12 • Coachbuilt',
    category: 'GT',
    price: 785000,
    horsepower: 760,
    zeroToHundred: 3.3,
    topSpeedKmh: 340,
    weightKg: 1845,
    engine: '5.2L BiTurbo V12',
    exhaustType: 'v12',
    defaultPaintId: 'crimson-rosso',
    availablePaintIds: ['crimson-rosso', 'obsidian-carbon', 'matte-silver', 'stealth-grey'],
    modelUrl: '/models/aston-martin-dbs-zagato.glb',
    modelSizeLabel: '22.0 MB GLB',
    interiorCamera: { pos: [0.0, 0.92, -0.32], target: [0.0, 0.82, 1.2], fov: 66 },
  }),
  makeCar({
    id: 'koenigsegg-one1',
    bayNumber: '10',
    shortPill: 'ONE:1',
    backdropTitle: 'ONE : 1',
    name: 'Koenigsegg One:1',
    subtitle: '5.0L Twin-Turbo V8 • 1 Megawatt',
    category: 'Hypercar',
    price: 5200000,
    horsepower: 1341,
    zeroToHundred: 2.8,
    topSpeedKmh: 440,
    weightKg: 1360,
    engine: '5.0L BiTurbo V8',
    exhaustType: 'v8',
    defaultPaintId: 'matte-silver',
    factoryColorOnly: true,
    modelUrl: '/models/koenigsegg-one1.glb',
    modelSizeLabel: '9.9 MB GLB',
    interiorCamera: { pos: [0.0, 0.88, -0.2], target: [0.0, 0.8, 1.2], fov: 68 },
  }),
  makeCar({
    id: 'audi-rs6-avant',
    bayNumber: '11',
    shortPill: 'RS6 AVANT',
    backdropTitle: 'RS6 AVANT',
    name: 'Audi RS6 Avant',
    subtitle: '4.0L Twin-Turbo V8 • Performance Wagon',
    category: 'GT',
    price: 126500,
    horsepower: 621,
    zeroToHundred: 3.3,
    topSpeedKmh: 305,
    weightKg: 2075,
    cargoLiters: 565,
    drivetrain: 'Quattro AWD',
    engine: '4.0L BiTurbo V8',
    exhaustType: 'v8',
    defaultPaintId: 'stealth-grey',
    availablePaintIds: ['stealth-grey', 'obsidian-carbon', 'electric-cyan', 'crimson-rosso', 'glacial-white'],
    modelUrl: '/models/audi-rs6-avant.glb',
    modelSizeLabel: '13.3 MB GLB',
    interiorCamera: { pos: [0.0, 1.04, -0.32], target: [0.0, 0.92, 1.2], fov: 64 },
  }),
  makeCar({
    id: 'toyota-supra-lbworks',
    bayNumber: '12',
    shortPill: 'SUPRA LBW',
    backdropTitle: 'SUPRA A90',
    name: 'Toyota Supra A90 LBWorks',
    subtitle: '3.0L Inline-6 Turbo • Widebody Edition',
    category: 'Track',
    price: 94500,
    horsepower: 520,
    zeroToHundred: 3.6,
    topSpeedKmh: 290,
    weightKg: 1540,
    engine: '3.0L B58 Turbo I6',
    exhaustType: 'v6tt',
    defaultPaintId: 'glacial-white',
    availablePaintIds: ['glacial-white', 'papaya-amber', 'crimson-rosso', 'electric-cyan', 'obsidian-carbon'],
    modelUrl: '/models/toyota-supra-lbworks.glb',
    modelSizeLabel: '13.2 MB GLB',
    interiorCamera: { pos: [0.0, 0.95, -0.45], target: [0.0, 0.86, 1.1], fov: 64 },
  }),
  makeCar({
    id: 'bmw-m5-f90',
    bayNumber: '13',
    shortPill: 'BMW M5 F90',
    backdropTitle: 'M5 F90',
    name: 'BMW M5 F90',
    subtitle: '4.4L Twin-Turbo V8 • M xDrive',
    category: 'Sedan',
    price: 112000,
    horsepower: 617,
    zeroToHundred: 3.2,
    topSpeedKmh: 305,
    weightKg: 1855,
    drivetrain: 'M xDrive AWD',
    engine: '4.4L BiTurbo V8',
    exhaustType: 'v8',
    defaultPaintId: 'obsidian-carbon',
    factoryColorOnly: true,
    modelUrl: '/models/bmw-m5-f90.glb',
    modelSizeLabel: '2.8 MB GLB',
    interiorCamera: { pos: [0.0, 1.1, -0.38], target: [0.0, 0.96, 1.25], fov: 64 },
  }),
  makeCar({
    id: 'bmw-i7',
    bayNumber: '14',
    shortPill: 'BMW i7',
    backdropTitle: 'BMW i7',
    name: 'BMW i7 xDrive60',
    subtitle: 'Dual-Motor Electric Flagship Sedan',
    category: 'Luxury',
    price: 124200,
    horsepower: 536,
    zeroToHundred: 4.5,
    topSpeedKmh: 240,
    weightKg: 2640,
    drivetrain: 'Dual-Motor AWD',
    engine: 'Dual-Motor EV',
    exhaustType: 'ev',
    defaultPaintId: 'stealth-grey',
    factoryColorOnly: true,
    modelUrl: '/models/bmw-i7.glb',
    modelSizeLabel: '11.0 MB GLB',
    interiorCamera: { pos: [0.0, 1.06, -0.38], target: [0.0, 0.92, 1.25], fov: 64 },
  }),
  makeCar({
    id: 'mercedes-maybach-s-class',
    bayNumber: '15',
    shortPill: 'MAYBACH S',
    backdropTitle: 'MAYBACH',
    name: 'Mercedes-Maybach S-Class',
    subtitle: '4.0L BiTurbo V8 • Executive Lounge',
    category: 'Luxury',
    price: 204000,
    horsepower: 496,
    zeroToHundred: 4.7,
    topSpeedKmh: 250,
    weightKg: 2290,
    drivetrain: '4MATIC AWD',
    engine: '4.0L BiTurbo V8',
    exhaustType: 'v8',
    defaultPaintId: 'obsidian-carbon',
    factoryColorOnly: true,
    modelUrl: '/models/mercedes-maybach-s-class.glb',
    modelSizeLabel: '17.8 MB GLB',
    interiorCamera: { pos: [0.0, 1.06, -0.35], target: [0.0, 0.92, 1.25], fov: 64 },
  }),
  makeCar({
    id: 'rolls-royce-dawn',
    bayNumber: '16',
    shortPill: 'RR DAWN',
    backdropTitle: 'DAWN',
    name: 'Rolls-Royce Dawn',
    subtitle: '6.6L Twin-Turbo V12 • Drophead Coupe',
    category: 'Luxury',
    price: 365000,
    horsepower: 563,
    zeroToHundred: 4.9,
    topSpeedKmh: 250,
    weightKg: 2560,
    engine: '6.6L BiTurbo V12',
    exhaustType: 'v12',
    defaultPaintId: 'glacial-white',
    availablePaintIds: ['glacial-white', 'obsidian-carbon', 'matte-silver', 'violet-metallic'],
    modelUrl: '/models/rolls-royce-dawn.glb',
    modelSizeLabel: '37.8 MB GLB',
    interiorCamera: { pos: [0.0, 1.08, -0.35], target: [0.0, 0.92, 1.2], fov: 64 },
  }),
  makeCar({
    id: 'mercedes-amg-g63',
    bayNumber: '17',
    shortPill: 'AMG G63',
    backdropTitle: 'AMG G63',
    name: 'Mercedes-AMG G63',
    subtitle: '4.0L BiTurbo V8 • Luxury Off-Roader',
    category: 'SUV',
    price: 186000,
    horsepower: 577,
    zeroToHundred: 4.5,
    topSpeedKmh: 220,
    weightKg: 2560,
    drivetrain: '4MATIC AWD',
    engine: '4.0L BiTurbo V8',
    exhaustType: 'v8',
    defaultPaintId: 'obsidian-carbon',
    availablePaintIds: ['obsidian-carbon', 'matte-silver', 'glacial-white', 'stealth-grey', 'crimson-rosso'],
    modelUrl: '/models/mercedes-amg-g63.glb',
    modelSizeLabel: '15.5 MB GLB',
    interiorCamera: { pos: [0.0, 1.45, -0.35], target: [0.0, 1.28, 1.25], fov: 66 },
  }),
  makeCar({
    id: 'toyota-land-cruiser-300',
    bayNumber: '18',
    shortPill: 'LC300 VX.R',
    backdropTitle: 'LC 300',
    name: 'Toyota Land Cruiser 300 VX.R',
    subtitle: '3.5L Twin-Turbo V6 • Full-Size SUV',
    category: 'SUV',
    price: 92000,
    horsepower: 409,
    zeroToHundred: 6.7,
    topSpeedKmh: 210,
    weightKg: 2500,
    drivetrain: '4WD',
    engine: '3.5L BiTurbo V6',
    exhaustType: 'v6tt',
    defaultPaintId: 'glacial-white',
    factoryColorOnly: true,
    modelUrl: '/models/toyota-land-cruiser-300.glb',
    modelSizeLabel: '17.7 MB GLB',
    interiorCamera: { pos: [0.0, 1.42, -0.35], target: [0.0, 1.24, 1.2], fov: 66 },
  }),
];

export const EXTERNAL_MODEL_SOURCES: {
  id: string;
  title: string;
  provider: string;
  formats: string;
  description: string;
  url: string;
}[] = [];

const USD_TO_INR = 84;
const inrFormatter = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  maximumFractionDigits: 0,
});

export function formatCurrency(amountUsd: number): string {
  const inr = Math.round((amountUsd * USD_TO_INR) / 1000) * 1000;
  return inrFormatter.format(inr);
}

export function getPaintById(id: string): PaintFinish {
  return PAINT_FINISHES.find((p) => p.id === id) ?? PAINT_FINISHES[0];
}
