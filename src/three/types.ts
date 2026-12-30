import type * as THREE from 'three';
import type { PaintFinish, RimOption } from '../data/cars';

export type OpenablePartId =
  | 'doorLeft'
  | 'doorRight'
  | 'doorRearLeft'
  | 'doorRearRight'
  | 'hood'
  | 'trunk';

export interface CarRig {
  group: THREE.Group;
  bodyPaintMaterials: THREE.MeshPhysicalMaterial[];
  carbonToggleMaterials: THREE.MeshPhysicalMaterial[];
  caliperMaterials: THREE.MeshStandardMaterial[];
  wingGroup: THREE.Group;
  wheelGroups: THREE.Group[];
  xrayGroup: THREE.Group;
  exteriorMeshes: THREE.Mesh[];
  anchorPointsLocal: THREE.Vector3[];
  accentLightMaterials: THREE.MeshStandardMaterial[];
  openableParts: OpenablePartId[];
  setPartOpen: (part: OpenablePartId, amount: number) => void;
  setPaint: (paint: PaintFinish) => void;
  setCaliperColor: (hex: string) => void;
  setCarbonPackage: (enabled: boolean) => void;
  setAeroWing: (enabled: boolean) => void;
  setWingAngle: (radians: number) => void;
  setXRayFactor: (factor: number) => void;
  setThermalMode: (enabled: boolean) => void;
  setRimStyle: (style: RimOption['id']) => void;
  dispose: () => void;
}
