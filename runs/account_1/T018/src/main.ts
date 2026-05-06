import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';

interface StorageLocation {
  id: string;
  row: number;
  col: number;
  level: number;
  inventory: number;
  mesh: THREE.Mesh | null;
}

interface Rack {
  id: string;
  positions: { x: number; z: number };
  dimensions: { width: number; depth: number; height: number };
  locations: StorageLocation[];
  mesh: THREE.Group | null;
}

interface HeatmapConfig {
  minValue: number;
  maxValue: number;
  colorStops: { position: number; color: THREE.Color }[];
  emptyColor: THREE.Color;
  emptyOpacity: number;
  filledOpacity: number;
}

interface Coordinate2D {
  x: number;
  y: number;
}

interface WarehouseConfig {
  rackConfigs: Array<{
    x: number;
    z: number;
    rows: number;
    cols: number;
    levels: number;
  }>;
  heatmapConfig: Partial<HeatmapConfig>;
}

declare global {
  interface Window {
    warehouseVisualization: WarehouseVisualization | undefined;
  }
}

type LocationSelectCallback = (location: StorageLocation | null) => void;
type ErrorCallback = (error: Error) => void;
type LoadingCallback = (isLoading: boolean) => void;

class WarehouseVisualization {
  private scene: THREE.Scene;
  private camera: THREE.OrthographicCamera;
  private renderer: THREE.WebGLRenderer;
  private controls: OrbitControls;
  private raycaster: THREE.Raycaster;
  private mouse: THREE.Vector2;
  private racks: Rack[] = [];
  private selectedLocation: StorageLocation | null = null;
  private onLocationSelect: LocationSelectCallback | null = null;
  private onError: ErrorCallback | null = null;
  private onLoading: LoadingCallback | null = null;
  private heatmapConfig: HeatmapConfig;
  private warehouseConfig: WarehouseConfig | null = null;
  private isInitialized: boolean = false;
  private animationFrameId: number | null = null;
  
  constructor(container: HTMLElement, config?: Partial<WarehouseConfig>) {
    this.heatmapConfig = this.getDefaultHeatmapConfig();
    
    if (config?.heatmapConfig) {
      this.applyHeatmapConfig(config.heatmapConfig);
    }
    
    this.warehouseConfig = config || null;
    
    if (!container) {
      const error = new Error('Container element is required');
      this.handleError(error);
      throw error;
    }
    
    if (!(container instanceof HTMLElement)) {
      const error = new Error('Container must be an HTMLElement');
      this.handleError(error);
      throw error;
    }
    
    this.notifyLoading(true);
    
    try {
      this.scene = new THREE.Scene();
      this.scene.background = new THREE.Color(0xf0f0f0);
      
      const aspect = this.validateAspectRatio(container.clientWidth / container.clientHeight);
      const frustumSize = 50;
      
      this.camera = new THREE.OrthographicCamera(
        (frustumSize * aspect) / -2,
        (frustumSize * aspect) / 2,
        frustumSize / 2,
        frustumSize / -2,
        0.1,
        1000
      );
      this.camera.position.set(50, 50, 50);
      this.camera.lookAt(0, 0, 0);
      
      this.renderer = new THREE.WebGLRenderer({ antialias: true });
      this.renderer.setSize(container.clientWidth, container.clientHeight);
      this.renderer.setPixelRatio(this.validatePixelRatio(window.devicePixelRatio));
      container.appendChild(this.renderer.domElement);
      
      this.controls = new OrbitControls(this.camera, this.renderer.domElement);
      this.controls.enableDamping = true;
      this.controls.dampingFactor = 0.05;
      this.controls.screenSpacePanning = true;
      this.controls.minZoom = 0.5;
      this.controls.maxZoom = 5;
      
      this.raycaster = new THREE.Raycaster();
      this.mouse = new THREE.Vector2();
      
      this.setupLighting();
      this.createWarehouse();
      this.setupEventListeners(container);
      this.animate();
      
      this.isInitialized = true;
      this.notifyLoading(false);
    } catch (error) {
      this.notifyLoading(false);
      this.handleError(error as Error);
      throw error;
    }
  }
  
  private getDefaultHeatmapConfig(): HeatmapConfig {
    return {
      minValue: 0,
      maxValue: 100,
      colorStops: [
        { position: 0, color: new THREE.Color(0x00ff00) },
        { position: 0.5, color: new THREE.Color(0xffff00) },
        { position: 1, color: new THREE.Color(0xff0000) }
      ],
      emptyColor: new THREE.Color(0xcccccc),
      emptyOpacity: 0.3,
      filledOpacity: 0.8
    };
  }
  
  private applyHeatmapConfig(config: Partial<HeatmapConfig>): void {
    if (config.minValue !== undefined) {
      this.heatmapConfig.minValue = Math.max(0, config.minValue);
    }
    
    if (config.maxValue !== undefined) {
      this.heatmapConfig.maxValue = Math.max(this.heatmapConfig.minValue + 1, config.maxValue);
    }
    
    if (config.colorStops && config.colorStops.length >= 2) {
      this.heatmapConfig.colorStops = config.colorStops
        .map(stop => ({
          position: this.clamp(stop.position, 0, 1),
          color: stop.color
        }))
        .sort((a, b) => a.position - b.position);
    }
    
    if (config.emptyColor) {
      this.heatmapConfig.emptyColor = config.emptyColor;
    }
    
    if (config.emptyOpacity !== undefined) {
      this.heatmapConfig.emptyOpacity = this.clamp(config.emptyOpacity, 0, 1);
    }
    
    if (config.filledOpacity !== undefined) {
      this.heatmapConfig.filledOpacity = this.clamp(config.filledOpacity, 0, 1);
    }
  }
  
  private validateAspectRatio(aspect: number): number {
    if (!isFinite(aspect) || aspect <= 0) {
      return 1;
    }
    return this.clamp(aspect, 0.1, 10);
  }
  
  private validatePixelRatio(ratio: number): number {
    if (!isFinite(ratio) || ratio <= 0) {
      return 1;
    }
    return this.clamp(ratio, 1, 4);
  }
  
  private clamp(value: number, min: number, max: number): number {
    return Math.min(Math.max(value, min), max);
  }
  
  private handleError(error: Error): void {
    console.error('WarehouseVisualization error:', error);
    if (this.onError) {
      this.onError(error);
    }
  }
  
  private notifyLoading(isLoading: boolean): void {
    if (this.onLoading) {
      this.onLoading(isLoading);
    }
  }
  
  private setupLighting(): void {
    const ambientLight = new THREE.AmbientLight(0xffffff, 0.6);
    this.scene.add(ambientLight);
    
    const directionalLight = new THREE.DirectionalLight(0xffffff, 0.8);
    directionalLight.position.set(50, 100, 50);
    directionalLight.castShadow = true;
    this.scene.add(directionalLight);
  }
  
  private createWarehouse(): void {
    const rackConfigs = [
      { x: -20, z: 0, rows: 3, cols: 4, levels: 2 },
      { x: 0, z: 0, rows: 3, cols: 4, levels: 2 },
      { x: 20, z: 0, rows: 3, cols: 4, levels: 2 }
    ];
    
    rackConfigs.forEach((config, index) => {
      const rack = this.createRack(
        `rack-${index}`,
        config.x,
        config.z,
        config.rows,
        config.cols,
        config.levels
      );
      this.racks.push(rack);
    });
  }
  
  private createRack(
    id: string,
    x: number,
    z: number,
    rows: number,
    cols: number,
    levels: number
  ): Rack {
    const rackGroup = new THREE.Group();
    const locations: StorageLocation[] = [];
    
    const rackWidth = cols * 2.2;
    const rackDepth = rows * 1.2;
    const rackHeight = levels * 2.5;
    
    const frameMaterial = new THREE.MeshStandardMaterial({ 
      color: 0x808080,
      metalness: 0.3,
      roughness: 0.7
    });
    
    const verticalPoleGeometry = new THREE.BoxGeometry(0.1, rackHeight, 0.1);
    const horizontalBeamGeometry = new THREE.BoxGeometry(rackWidth, 0.1, 0.1);
    const depthBeamGeometry = new THREE.BoxGeometry(0.1, 0.1, rackDepth);
    
    const corners = [
      { x: -rackWidth/2, z: -rackDepth/2 },
      { x: rackWidth/2, z: -rackDepth/2 },
      { x: -rackWidth/2, z: rackDepth/2 },
      { x: rackWidth/2, z: rackDepth/2 }
    ];
    
    corners.forEach(corner => {
      const pole = new THREE.Mesh(verticalPoleGeometry, frameMaterial);
      pole.position.set(corner.x, rackHeight/2, corner.z);
      rackGroup.add(pole);
    });
    
    for (let level = 0; level <= levels; level++) {
      const y = level * 2.5;
      
      [-rackDepth/2, rackDepth/2].forEach(zPos => {
        const beam = new THREE.Mesh(horizontalBeamGeometry, frameMaterial);
        beam.position.set(0, y, zPos);
        rackGroup.add(beam);
      });
      
      [-rackWidth/2, rackWidth/2].forEach(xPos => {
        const beam = new THREE.Mesh(depthBeamGeometry, frameMaterial);
        beam.position.set(xPos, y, 0);
        rackGroup.add(beam);
      });
    }
    
    for (let row = 0; row < rows; row++) {
      for (let col = 0; col < cols; col++) {
        for (let level = 0; level < levels; level++) {
          const inventory = this.getRandomInventory();
          const location: StorageLocation = {
            id: `${id}-${row}-${col}-${level}`,
            row,
            col,
            level,
            inventory,
            mesh: null
          };
          
          const locationMesh = this.createLocationMesh(location, rackWidth, rackDepth, rows, cols, levels);
          location.mesh = locationMesh;
          rackGroup.add(locationMesh);
          locations.push(location);
        }
      }
    }
    
    rackGroup.position.set(x, 0, z);
    this.scene.add(rackGroup);
    
    return {
      id,
      positions: { x, z },
      dimensions: { width: rackWidth, depth: rackDepth, height: rackHeight },
      locations,
      mesh: rackGroup
    };
  }
  
  private getRandomInventory(): number {
    const rand = Math.random();
    if (rand < 0.2) return 0;
    if (rand < 0.5) return Math.floor(Math.random() * 20);
    if (rand < 0.8) return Math.floor(Math.random() * 50) + 20;
    return Math.floor(Math.random() * 50) + 50;
  }
  
  private createLocationMesh(
    location: StorageLocation,
    rackWidth: number,
    rackDepth: number,
    rows: number,
    cols: number,
    levels: number
  ): THREE.Mesh {
    const validatedInventory = this.validateInventory(location.inventory);
    
    const cellWidth = rackWidth / cols;
    const cellDepth = rackDepth / rows;
    const cellHeight = 2.5;
    
    const geometry = new THREE.BoxGeometry(
      cellWidth * 0.9,
      cellHeight * 0.8,
      cellDepth * 0.9
    );
    
    const color = this.getHeatmapColor(validatedInventory);
    const opacity = this.getInventoryOpacity(validatedInventory);
    
    const material = new THREE.MeshStandardMaterial({
      color,
      transparent: true,
      opacity,
      metalness: 0.1,
      roughness: 0.8
    });
    
    const mesh = new THREE.Mesh(geometry, material);
    mesh.userData = { location };
    
    const x = (location.col - cols/2 + 0.5) * cellWidth;
    const y = location.level * cellHeight + cellHeight/2;
    const z = (location.row - rows/2 + 0.5) * cellDepth;
    
    mesh.position.set(x, y, z);
    
    return mesh;
  }
  
  private getHeatmapColor(inventory: number): THREE.Color {
    if (!isFinite(inventory) || inventory <= this.heatmapConfig.minValue) {
      return this.heatmapConfig.emptyColor.clone();
    }
    
    const range = this.heatmapConfig.maxValue - this.heatmapConfig.minValue;
    if (range <= 0) {
      return this.heatmapConfig.emptyColor.clone();
    }
    
    const normalizedValue = this.clamp(
      (inventory - this.heatmapConfig.minValue) / range,
      0,
      1
    );
    
    const colorStops = this.heatmapConfig.colorStops;
    if (colorStops.length === 0) {
      return this.heatmapConfig.emptyColor.clone();
    }
    
    if (colorStops.length === 1) {
      return colorStops[0].color.clone();
    }
    
    let lowerStop = colorStops[0];
    let upperStop = colorStops[colorStops.length - 1];
    
    for (let i = 0; i < colorStops.length - 1; i++) {
      if (normalizedValue >= colorStops[i].position && normalizedValue <= colorStops[i + 1].position) {
        lowerStop = colorStops[i];
        upperStop = colorStops[i + 1];
        break;
      }
    }
    
    const stopRange = upperStop.position - lowerStop.position;
    if (stopRange <= 0) {
      return lowerStop.color.clone();
    }
    
    const t = (normalizedValue - lowerStop.position) / stopRange;
    return lowerStop.color.clone().lerp(upperStop.color, t);
  }
  
  private getInventoryOpacity(inventory: number): number {
    if (!isFinite(inventory) || inventory <= this.heatmapConfig.minValue) {
      return this.heatmapConfig.emptyOpacity;
    }
    return this.heatmapConfig.filledOpacity;
  }
  
  private validateInventory(inventory: number): number {
    if (!isFinite(inventory)) {
      return 0;
    }
    return Math.max(this.heatmapConfig.minValue, inventory);
  }
  
  private setupEventListeners(container: HTMLElement): void {
    container.addEventListener('click', (event) => {
      this.onMouseClick(event, container);
    });
    
    window.addEventListener('resize', () => {
      this.onWindowResize(container);
    });
  }
  
  private onMouseClick(event: MouseEvent, container: HTMLElement): void {
    if (!this.isInitialized) {
      return;
    }
    
    const rect = container.getBoundingClientRect();
    
    if (rect.width <= 0 || rect.height <= 0) {
      return;
    }
    
    const x = event.clientX - rect.left;
    const y = event.clientY - rect.top;
    
    if (x < 0 || x > rect.width || y < 0 || y > rect.height) {
      return;
    }
    
    this.mouse.x = (x / rect.width) * 2 - 1;
    this.mouse.y = -(y / rect.height) * 2 + 1;
    
    this.mouse.x = this.clamp(this.mouse.x, -1, 1);
    this.mouse.y = this.clamp(this.mouse.y, -1, 1);
    
    try {
      this.raycaster.setFromCamera(this.mouse, this.camera);
    } catch (error) {
      this.handleError(error as Error);
      return;
    }
    
    const allLocationMeshes: THREE.Object3D[] = [];
    this.racks.forEach(rack => {
      if (rack.locations && Array.isArray(rack.locations)) {
        rack.locations.forEach(location => {
          if (location && location.mesh) {
            allLocationMeshes.push(location.mesh);
          }
        });
      }
    });
    
    if (allLocationMeshes.length === 0) {
      this.deselectLocation();
      return;
    }
    
    try {
      const intersects = this.raycaster.intersectObjects(allLocationMeshes);
      
      if (intersects.length > 0) {
        const intersectedObject = intersects[0].object;
        
        if (intersectedObject && intersectedObject.userData) {
          const userData = intersectedObject.userData as { location?: StorageLocation };
          
          if (userData.location) {
            this.selectLocation(userData.location);
            return;
          }
        }
      }
      
      this.deselectLocation();
    } catch (error) {
      this.handleError(error as Error);
    }
  }
  
  public screenToWorld(screenX: number, screenY: number, container: HTMLElement): THREE.Vector3 | null {
    if (!this.isInitialized || !container) {
      return null;
    }
    
    const rect = container.getBoundingClientRect();
    
    if (rect.width <= 0 || rect.height <= 0) {
      return null;
    }
    
    const x = screenX - rect.left;
    const y = screenY - rect.top;
    
    if (x < 0 || x > rect.width || y < 0 || y > rect.height) {
      return null;
    }
    
    const ndcX = (x / rect.width) * 2 - 1;
    const ndcY = -(y / rect.height) * 2 + 1;
    
    const worldPos = new THREE.Vector3();
    worldPos.set(
      ndcX * (this.camera.right - this.camera.left) / 2 + (this.camera.left + this.camera.right) / 2,
      ndcY * (this.camera.top - this.camera.bottom) / 2 + (this.camera.top + this.camera.bottom) / 2,
      0
    );
    
    worldPos.applyQuaternion(this.camera.quaternion);
    worldPos.add(this.camera.position);
    
    return worldPos;
  }
  
  public worldToScreen(worldPosition: THREE.Vector3, container: HTMLElement): Coordinate2D | null {
    if (!this.isInitialized || !container || !worldPosition) {
      return null;
    }
    
    const rect = container.getBoundingClientRect();
    
    if (rect.width <= 0 || rect.height <= 0) {
      return null;
    }
    
    try {
      const projected = worldPosition.clone().project(this.camera);
      
      const screenX = (projected.x * 0.5 + 0.5) * rect.width + rect.left;
      const screenY = (-projected.y * 0.5 + 0.5) * rect.height + rect.top;
      
      return { x: screenX, y: screenY };
    } catch (error) {
      this.handleError(error as Error);
      return null;
    }
  }
  
  private selectLocation(location: StorageLocation): void {
    if (!location) {
      return;
    }
    
    if (this.selectedLocation && this.selectedLocation.mesh) {
      const material = this.selectedLocation.mesh.material as THREE.MeshStandardMaterial;
      if (material) {
        material.emissive = new THREE.Color(0x000000);
      }
    }
    
    this.selectedLocation = location;
    
    if (location.mesh) {
      const material = location.mesh.material as THREE.MeshStandardMaterial;
      if (material) {
        material.emissive = new THREE.Color(0x0000ff);
        material.emissiveIntensity = 0.5;
      }
    }
    
    console.log(`Selected location: ${location.id}, Inventory: ${location.inventory}`);
    
    if (this.onLocationSelect) {
      try {
        this.onLocationSelect(location);
      } catch (error) {
        this.handleError(error as Error);
      }
    }
  }
  
  private deselectLocation(): void {
    if (this.selectedLocation && this.selectedLocation.mesh) {
      const material = this.selectedLocation.mesh.material as THREE.MeshStandardMaterial;
      if (material) {
        material.emissive = new THREE.Color(0x000000);
        material.emissiveIntensity = 1;
      }
    }
    
    const previousLocation = this.selectedLocation;
    this.selectedLocation = null;
    
    if (this.onLocationSelect && previousLocation) {
      try {
        this.onLocationSelect(null);
      } catch (error) {
        this.handleError(error as Error);
      }
    }
  }
  
  private onWindowResize(container: HTMLElement): void {
    if (!container) {
      return;
    }
    
    const aspect = this.validateAspectRatio(container.clientWidth / container.clientHeight);
    const frustumSize = 50;
    
    this.camera.left = (frustumSize * aspect) / -2;
    this.camera.right = (frustumSize * aspect) / 2;
    this.camera.top = frustumSize / 2;
    this.camera.bottom = frustumSize / -2;
    this.camera.updateProjectionMatrix();
    
    if (container.clientWidth > 0 && container.clientHeight > 0) {
      this.renderer.setSize(container.clientWidth, container.clientHeight);
    }
  }
  
  private animate(): void {
    if (!this.isInitialized) {
      return;
    }
    
    this.animationFrameId = requestAnimationFrame(() => this.animate());
    
    try {
      this.controls.update();
      this.renderer.render(this.scene, this.camera);
    } catch (error) {
      this.handleError(error as Error);
    }
  }
  
  public getRacks(): Rack[] {
    return [...this.racks];
  }
  
  public getSelectedLocation(): StorageLocation | null {
    return this.selectedLocation;
  }
  
  public setOnLocationSelect(callback: LocationSelectCallback): void {
    this.onLocationSelect = callback;
  }
  
  public setOnError(callback: ErrorCallback): void {
    this.onError = callback;
  }
  
  public setOnLoading(callback: LoadingCallback): void {
    this.onLoading = callback;
  }
  
  public updateLocationInventory(locationId: string, inventory: number): boolean {
    if (!locationId || typeof locationId !== 'string') {
      this.handleError(new Error('Invalid locationId'));
      return false;
    }
    
    const validatedInventory = this.validateInventory(inventory);
    
    for (const rack of this.racks) {
      if (!rack.locations || !Array.isArray(rack.locations)) {
        continue;
      }
      
      const location = rack.locations.find(loc => loc && loc.id === locationId);
      
      if (location) {
        location.inventory = validatedInventory;
        
        if (location.mesh) {
          const material = location.mesh.material as THREE.MeshStandardMaterial;
          if (material) {
            material.color = this.getHeatmapColor(validatedInventory);
            material.opacity = this.getInventoryOpacity(validatedInventory);
          }
        }
        
        if (this.selectedLocation && this.selectedLocation.id === locationId) {
          this.selectedLocation.inventory = validatedInventory;
        }
        
        return true;
      }
    }
    
    console.warn(`Location with id '${locationId}' not found`);
    return false;
  }
  
  public getLocationById(locationId: string): StorageLocation | null {
    if (!locationId || typeof locationId !== 'string') {
      return null;
    }
    
    for (const rack of this.racks) {
      if (!rack.locations || !Array.isArray(rack.locations)) {
        continue;
      }
      
      const location = rack.locations.find(loc => loc && loc.id === locationId);
      if (location) {
        return location;
      }
    }
    
    return null;
  }
  
  public getTotalLocations(): number {
    let count = 0;
    for (const rack of this.racks) {
      if (rack.locations && Array.isArray(rack.locations)) {
        count += rack.locations.length;
      }
    }
    return count;
  }
  
  public getEmptyLocations(): number {
    let count = 0;
    for (const rack of this.racks) {
      if (!rack.locations || !Array.isArray(rack.locations)) {
        continue;
      }
      
      for (const location of rack.locations) {
        if (location && location.inventory <= this.heatmapConfig.minValue) {
          count++;
        }
      }
    }
    return count;
  }
  
  public getFilledLocations(): number {
    return this.getTotalLocations() - this.getEmptyLocations();
  }
  
  public updateHeatmapConfig(config: Partial<HeatmapConfig>): void {
    this.applyHeatmapConfig(config);
    this.refreshAllLocationColors();
  }
  
  private refreshAllLocationColors(): void {
    for (const rack of this.racks) {
      if (!rack.locations || !Array.isArray(rack.locations)) {
        continue;
      }
      
      for (const location of rack.locations) {
        if (location && location.mesh) {
          const material = location.mesh.material as THREE.MeshStandardMaterial;
          if (material) {
            material.color = this.getHeatmapColor(location.inventory);
            material.opacity = this.getInventoryOpacity(location.inventory);
          }
        }
      }
    }
  }
  
  public getHeatmapConfig(): Readonly<HeatmapConfig> {
    return Object.freeze({ ...this.heatmapConfig });
  }
  
  public dispose(): void {
    if (this.animationFrameId !== null) {
      cancelAnimationFrame(this.animationFrameId);
      this.animationFrameId = null;
    }
    
    this.controls.dispose();
    this.renderer.dispose();
    
    this.racks.forEach(rack => {
      if (rack.locations) {
        rack.locations.forEach(location => {
          if (location.mesh) {
            location.mesh.geometry.dispose();
            if (Array.isArray(location.mesh.material)) {
              location.mesh.material.forEach(m => m.dispose());
            } else {
              location.mesh.material.dispose();
            }
            location.mesh = null;
          }
        });
      }
      
      if (rack.mesh) {
        rack.mesh.clear();
        rack.mesh = null;
      }
    });
    
    this.racks = [];
    this.isInitialized = false;
    
    console.log('WarehouseVisualization disposed');
  }
  
  public getIsInitialized(): boolean {
    return this.isInitialized;
  }

export function createScene(): THREE.Scene {
  const scene = new THREE.Scene();
  scene.add(new THREE.AmbientLight(0xffffff, 0.8));
  return scene;
}

export function initWarehouseVisualization(containerId: string): WarehouseVisualization {
  const container = document.getElementById(containerId);
  if (!container) {
    throw new Error(`Container with id '${containerId}' not found`);
  }
  return new WarehouseVisualization(container);
}

if (typeof window !== 'undefined') {
  window.addEventListener('DOMContentLoaded', () => {
    const container = document.createElement('div');
    container.id = 'warehouse-container';
    container.style.width = '100vw';
    container.style.height = '100vh';
    container.style.margin = '0';
    container.style.padding = '0';
    container.style.overflow = 'hidden';
    document.body.style.margin = '0';
    document.body.style.padding = '0';
    document.body.appendChild(container);
    
    try {
      const visualization = initWarehouseVisualization('warehouse-container');
      console.log('Warehouse visualization initialized');
      
      window.warehouseVisualization = visualization;
    } catch (error) {
      console.error('Failed to initialize warehouse visualization:', error);
    }
  });
}
