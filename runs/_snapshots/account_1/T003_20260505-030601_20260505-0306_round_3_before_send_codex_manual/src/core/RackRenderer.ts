import * as THREE from 'three';
import { RackConfig, HeatmapConfig, LocationData } from '../types';
import { ColorUtils } from '../utils/ColorUtils';

export class RackRenderer {
  private rackConfig: RackConfig;
  private heatmapConfig: HeatmapConfig;
  private rackGroup: THREE.Group;
  
  private locationMeshMap: Map<string, THREE.Mesh> = new Map();
  private meshToLocationMap: Map<THREE.Mesh, string> = new Map();
  private originalColors: Map<string, THREE.Color> = new Map();
  private inventoryBoxMap: Map<string, THREE.Mesh[]> = new Map();

  constructor(rackConfig: RackConfig, heatmapConfig: HeatmapConfig) {
    this.rackConfig = { ...rackConfig };
    this.heatmapConfig = { ...heatmapConfig };
    this.rackGroup = new THREE.Group();
    this.rackGroup.name = 'RackGroup';
  }

  public createRacks(locations: LocationData[]): THREE.Group {
    this.clearExistingRacks();
    
    const unitWidth = this.rackConfig.unitWidth;
    const unitDepth = this.rackConfig.unitDepth;
    const unitHeight = this.rackConfig.unitHeight;
    const gap = this.rackConfig.gap;
    
    const totalBaysWidth = this.rackConfig.bayCount * unitWidth + (this.rackConfig.bayCount - 1) * gap;
    const totalRowsDepth = this.rackConfig.rowCount * (unitDepth + gap);
    
    const startX = -totalBaysWidth / 2 + unitWidth / 2;
    const startZ = -totalRowsDepth / 2 + (unitDepth + gap) / 2;
    
    for (let row = 0; row < this.rackConfig.rowCount; row++) {
      const rowGroup = new THREE.Group();
      rowGroup.name = `Row_${row + 1}`;
      
      for (let bay = 0; bay < this.rackConfig.bayCount; bay++) {
        const bayGroup = new THREE.Group();
        bayGroup.name = `Bay_${bay + 1}`;
        
        const x = startX + bay * (unitWidth + gap);
        const z = startZ + row * (unitDepth + gap);
        
        this.createRackFrame(bayGroup, x, z);
        
        for (let level = 0; level < this.rackConfig.levelCount; level++) {
          const locationId = `R${row + 1}-B${bay + 1}-L${level + 1}`;
          const location = locations.find(loc => loc.id === locationId);
          
          if (location) {
            this.createLocationSlot(
              bayGroup,
              location,
              x,
              level * unitHeight,
              z
            );
          }
        }
        
        rowGroup.add(bayGroup);
      }
      
      this.rackGroup.add(rowGroup);
    }
    
    return this.rackGroup;
  }

  private clearExistingRacks(): void {
    while (this.rackGroup.children.length > 0) {
      const child = this.rackGroup.children[0];
      this.rackGroup.remove(child);
    }
    
    this.locationMeshMap.clear();
    this.meshToLocationMap.clear();
    this.originalColors.clear();
    this.inventoryBoxMap.clear();
  }

  private createRackFrame(parent: THREE.Group, x: number, z: number): void {
    const frameMaterial = new THREE.MeshStandardMaterial({
      color: 0x4a5568,
      roughness: 0.7,
      metalness: 0.3
    });
    
    const poleRadius = 0.05;
    const poleHeight = this.rackConfig.levelCount * this.rackConfig.unitHeight;
    const poleGeometry = new THREE.CylinderGeometry(
      poleRadius, 
      poleRadius, 
      poleHeight, 
      8
    );
    
    const halfWidth = this.rackConfig.unitWidth / 2;
    const halfDepth = this.rackConfig.unitDepth / 2;
    const halfHeight = poleHeight / 2;
    
    const polePositions = [
      { x: x - halfWidth, z: z - halfDepth },
      { x: x + halfWidth, z: z - halfDepth },
      { x: x - halfWidth, z: z + halfDepth },
      { x: x + halfWidth, z: z + halfDepth }
    ];
    
    polePositions.forEach(pos => {
      const pole = new THREE.Mesh(poleGeometry, frameMaterial);
      pole.position.set(pos.x, halfHeight, pos.z);
      pole.castShadow = true;
      pole.receiveShadow = true;
      parent.add(pole);
    });
    
    for (let level = 0; level <= this.rackConfig.levelCount; level++) {
      const shelfGeometry = new THREE.BoxGeometry(
        this.rackConfig.unitWidth,
        0.02,
        this.rackConfig.unitDepth
      );
      
      const shelf = new THREE.Mesh(shelfGeometry, frameMaterial);
      shelf.position.set(x, level * this.rackConfig.unitHeight, z);
      shelf.receiveShadow = true;
      shelf.castShadow = true;
      parent.add(shelf);
    }
    
    poleGeometry.dispose();
  }

  private createLocationSlot(
    parent: THREE.Group,
    location: LocationData,
    x: number,
    y: number,
    z: number
  ): void {
    const padding = 0.1;
    const slotWidth = this.rackConfig.unitWidth - padding * 2;
    const slotDepth = this.rackConfig.unitDepth - padding * 2;
    const slotHeight = this.rackConfig.unitHeight - padding * 2;
    
    const baseY = y + padding;
    
    const slotGeometry = new THREE.BoxGeometry(slotWidth, slotHeight, slotDepth);
    
    const baseColor = this.getLocationColor(location);
    const slotMaterial = new THREE.MeshStandardMaterial({
      color: baseColor,
      roughness: 0.6,
      metalness: 0.2,
      transparent: true,
      opacity: 0.9
    });
    
    const slotMesh = new THREE.Mesh(slotGeometry, slotMaterial);
    slotMesh.position.set(x, baseY + slotHeight / 2, z);
    slotMesh.castShadow = true;
    slotMesh.receiveShadow = true;
    slotMesh.name = `Location_${location.id}`;
    
    this.locationMeshMap.set(location.id, slotMesh);
    this.meshToLocationMap.set(slotMesh, location.id);
    this.originalColors.set(location.id, baseColor.clone());
    
    if (location.inventoryCount > 0) {
      this.createInventoryBoxes(
        parent,
        location,
        x,
        baseY,
        z,
        slotWidth,
        slotHeight,
        slotDepth
      );
    }
    
    parent.add(slotMesh);
  }

  private createInventoryBoxes(
    parent: THREE.Group,
    location: LocationData,
    x: number,
    y: number,
    z: number,
    slotWidth: number,
    slotHeight: number,
    slotDepth: number
  ): void {
    const utilization = location.inventoryCount / location.maxCapacity;
    const boxHeight = slotHeight * Math.min(utilization, 1);
    
    if (boxHeight <= 0) return;
    
    const boxGeometry = new THREE.BoxGeometry(
      slotWidth * 0.9,
      boxHeight * 0.9,
      slotDepth * 0.9
    );
    
    const boxColor = this.getInventoryBoxColor(utilization);
    const boxMaterial = new THREE.MeshStandardMaterial({
      color: boxColor,
      roughness: 0.5,
      metalness: 0.1
    });
    
    const boxMesh = new THREE.Mesh(boxGeometry, boxMaterial);
    boxMesh.position.set(x, y + boxHeight * 0.45, z);
    boxMesh.castShadow = true;
    boxMesh.receiveShadow = true;
    boxMesh.name = `Inventory_${location.id}`;
    
    this.meshToLocationMap.set(boxMesh, location.id);
    if (!this.inventoryBoxMap.has(location.id)) {
      this.inventoryBoxMap.set(location.id, []);
    }
    this.inventoryBoxMap.get(location.id)!.push(boxMesh);
    
    parent.add(boxMesh);
    boxGeometry.dispose();
  }

  private getLocationColor(location: LocationData): THREE.Color {
    if (!this.heatmapConfig.enabled) {
      switch (location.status) {
        case 'empty':
          return new THREE.Color(0xcccccc);
        case 'partial':
          return new THREE.Color(0x4ade80);
        case 'full':
          return new THREE.Color(0x3b82f6);
        case 'overloaded':
          return new THREE.Color(0xef4444);
        default:
          return new THREE.Color(0x888888);
      }
    }
    
    return ColorUtils.getInventoryColor(
      location.inventoryCount,
      location.maxCapacity,
      this.heatmapConfig.colorScheme,
      this.heatmapConfig.customColors
    );
  }

  private getInventoryBoxColor(utilization: number): THREE.Color {
    if (utilization > 1) {
      return new THREE.Color(0xff4444);
    } else if (utilization > 0.8) {
      return new THREE.Color(0xff8844);
    } else if (utilization > 0.5) {
      return new THREE.Color(0x88cc44);
    } else {
      return new THREE.Color(0x44aa44);
    }
  }

  public updateHeatmap(enabled: boolean, locations: LocationData[]): void {
    this.heatmapConfig.enabled = enabled;
    this.updateLocationColors(locations);
  }

  public updateColorScheme(
    colorScheme: 'blueToRed' | 'greenToRed' | 'custom',
    customColors: string[] | undefined,
    locations: LocationData[]
  ): void {
    this.heatmapConfig.colorScheme = colorScheme;
    if (customColors) {
      this.heatmapConfig.customColors = customColors;
    }
    this.updateLocationColors(locations);
  }

  private updateLocationColors(locations: LocationData[]): void {
    locations.forEach(location => {
      const mesh = this.locationMeshMap.get(location.id);
      if (mesh && mesh.material instanceof THREE.MeshStandardMaterial) {
        const newColor = this.getLocationColor(location);
        mesh.material.color.copy(newColor);
        this.originalColors.set(location.id, newColor.clone());
      }
    });
  }

  public getLocationMeshes(): THREE.Object3D[] {
    const allMeshes: THREE.Object3D[] = [];
    
    allMeshes.push(...Array.from(this.locationMeshMap.values()));
    
    this.inventoryBoxMap.forEach(boxes => {
      allMeshes.push(...boxes);
    });
    
    return allMeshes;
  }

  public getLocationIdByMesh(mesh: THREE.Mesh): string | undefined {
    return this.meshToLocationMap.get(mesh);
  }

  public getMeshByLocationId(locationId: string): THREE.Mesh | undefined {
    return this.locationMeshMap.get(locationId);
  }

  public highlightLocation(locationId: string, color: THREE.Color): void {
    const mesh = this.locationMeshMap.get(locationId);
    if (mesh && mesh.material instanceof THREE.MeshStandardMaterial) {
      const originalColor = this.originalColors.get(locationId);
      if (originalColor) {
        mesh.material.color.copy(originalColor).lerp(color, 0.5);
        mesh.material.emissive.copy(color);
        mesh.material.emissiveIntensity = 0.3;
      }
    }
  }

  public resetHighlight(locationId: string): void {
    const mesh = this.locationMeshMap.get(locationId);
    if (mesh && mesh.material instanceof THREE.MeshStandardMaterial) {
      const originalColor = this.originalColors.get(locationId);
      if (originalColor) {
        mesh.material.color.copy(originalColor);
        mesh.material.emissive.set(0x000000);
        mesh.material.emissiveIntensity = 0;
      }
    }
  }
}
