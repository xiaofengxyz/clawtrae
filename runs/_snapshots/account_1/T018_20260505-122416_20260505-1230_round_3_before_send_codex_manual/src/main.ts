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

declare global {
  interface Window {
    warehouseVisualization: WarehouseVisualization | undefined;
  }
}

type LocationSelectCallback = (location: StorageLocation | null) => void;

class WarehouseVisualization {
  private scene: THREE.Scene;
  private camera: THREE.OrthographicCamera;
  private renderer: THREE.WebGLRenderer;
  private controls: OrbitControls;
  private raycaster: THREE.Raycaster;
  private mouse: THREE.Vector2;
  private racks: Rack[] = [];
  private selectedLocation: StorageLocation | null = null;
  private maxInventory: number = 100;
  private onLocationSelect: LocationSelectCallback | null = null;
  
  constructor(container: HTMLElement) {
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0xf0f0f0);
    
    const aspect = container.clientWidth / container.clientHeight;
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
    this.renderer.setPixelRatio(window.devicePixelRatio);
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
    const cellWidth = rackWidth / cols;
    const cellDepth = rackDepth / rows;
    const cellHeight = 2.5;
    
    const geometry = new THREE.BoxGeometry(
      cellWidth * 0.9,
      cellHeight * 0.8,
      cellDepth * 0.9
    );
    
    const color = this.getHeatmapColor(location.inventory);
    const material = new THREE.MeshStandardMaterial({
      color,
      transparent: true,
      opacity: location.inventory === 0 ? 0.3 : 0.8,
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
    if (inventory === 0) {
      return new THREE.Color(0xcccccc);
    }
    
    const normalizedInventory = Math.min(inventory / this.maxInventory, 1);
    
    const coldColor = new THREE.Color(0x00ff00);
    const warmColor = new THREE.Color(0xffff00);
    const hotColor = new THREE.Color(0xff0000);
    
    let color: THREE.Color;
    if (normalizedInventory < 0.5) {
      const t = normalizedInventory * 2;
      color = coldColor.clone().lerp(warmColor, t);
    } else {
      const t = (normalizedInventory - 0.5) * 2;
      color = warmColor.clone().lerp(hotColor, t);
    }
    
    return color;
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
    const rect = container.getBoundingClientRect();
    
    this.mouse.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
    this.mouse.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
    
    this.raycaster.setFromCamera(this.mouse, this.camera);
    
    const allLocationMeshes: THREE.Object3D[] = [];
    this.racks.forEach(rack => {
      rack.locations.forEach(location => {
        if (location.mesh) {
          allLocationMeshes.push(location.mesh);
        }
      });
    });
    
    const intersects = this.raycaster.intersectObjects(allLocationMeshes);
    
    if (intersects.length > 0) {
      const intersectedObject = intersects[0].object;
      const location = (intersectedObject.userData as { location: StorageLocation }).location;
      
      if (location) {
        this.selectLocation(location);
      }
    } else {
      this.deselectLocation();
    }
  }
  
  private selectLocation(location: StorageLocation): void {
    if (this.selectedLocation && this.selectedLocation.mesh) {
      const material = this.selectedLocation.mesh.material as THREE.MeshStandardMaterial;
      material.emissive = new THREE.Color(0x000000);
    }
    
    this.selectedLocation = location;
    
    if (location.mesh) {
      const material = location.mesh.material as THREE.MeshStandardMaterial;
      material.emissive = new THREE.Color(0x0000ff);
      material.emissiveIntensity = 0.5;
    }
    
    console.log(`Selected location: ${location.id}, Inventory: ${location.inventory}`);
    
    if (this.onLocationSelect) {
      this.onLocationSelect(location);
    }
  }
  
  private deselectLocation(): void {
    if (this.selectedLocation && this.selectedLocation.mesh) {
      const material = this.selectedLocation.mesh.material as THREE.MeshStandardMaterial;
      material.emissive = new THREE.Color(0x000000);
      material.emissiveIntensity = 1;
    }
    
    this.selectedLocation = null;
    
    if (this.onLocationSelect) {
      this.onLocationSelect(null);
    }
  }
  
  private onWindowResize(container: HTMLElement): void {
    const aspect = container.clientWidth / container.clientHeight;
    const frustumSize = 50;
    
    this.camera.left = (frustumSize * aspect) / -2;
    this.camera.right = (frustumSize * aspect) / 2;
    this.camera.top = frustumSize / 2;
    this.camera.bottom = frustumSize / -2;
    this.camera.updateProjectionMatrix();
    
    this.renderer.setSize(container.clientWidth, container.clientHeight);
  }
  
  private animate(): void {
    requestAnimationFrame(() => this.animate());
    this.controls.update();
    this.renderer.render(this.scene, this.camera);
  }
  
  public getRacks(): Rack[] {
    return this.racks;
  }
  
  public getSelectedLocation(): StorageLocation | null {
    return this.selectedLocation;
  }
  
  public setOnLocationSelect(callback: LocationSelectCallback): void {
    this.onLocationSelect = callback;
  }
  
  public updateLocationInventory(locationId: string, inventory: number): void {
    for (const rack of this.racks) {
      const location = rack.locations.find(loc => loc.id === locationId);
      if (location) {
        location.inventory = inventory;
        if (location.mesh) {
          const material = location.mesh.material as THREE.MeshStandardMaterial;
          material.color = this.getHeatmapColor(inventory);
          material.opacity = inventory === 0 ? 0.3 : 0.8;
        }
        break;
      }
    }
  }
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
