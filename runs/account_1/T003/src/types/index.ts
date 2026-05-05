export interface LocationData {
  id: string;
  row: number;
  bay: number;
  level: number;
  inventoryCount: number;
  maxCapacity: number;
  productName?: string;
  lastUpdated: string;
  status: 'empty' | 'partial' | 'full' | 'overloaded';
}

export interface RackConfig {
  rowCount: number;
  bayCount: number;
  levelCount: number;
  unitWidth: number;
  unitDepth: number;
  unitHeight: number;
  gap: number;
}

export interface HeatmapConfig {
  enabled: boolean;
  colorScheme: 'blueToRed' | 'greenToRed' | 'custom';
  customColors?: string[];
}

export interface CameraConfig {
  initialPosition: { x: number; y: number; z: number };
  target: { x: number; y: number; z: number };
}

export interface WarehouseSceneConfig {
  canvasId: string;
  rackConfig: RackConfig;
  heatmapConfig: HeatmapConfig;
  cameraConfig: CameraConfig;
}

export interface LocationClickEvent {
  location: LocationData;
  worldPosition: { x: number; y: number; z: number };
  screenPosition: { x: number; y: number };
}

export interface LocationStatistics {
  total: number;
  empty: number;
  partial: number;
  full: number;
  overloaded: number;
  totalInventory: number;
  totalCapacity: number;
  utilizationRate: number;
  emptyRate: number;
}

export interface ValidationResult {
  isValid: boolean;
  errors: string[];
  warnings: string[];
}
