import * as THREE from 'three';
import { RackConfig, HeatmapConfig, LocationData, LocationStatistics, ValidationResult } from '../types';
import { ColorUtils } from '../utils/ColorUtils';

export class RackRenderer {
  private rackConfig: RackConfig;
  private heatmapConfig: HeatmapConfig;
  private rackGroup: THREE.Group;
  
  private locationMeshMap: Map<string, THREE.Mesh> = new Map();
  private meshToLocationMap: Map<THREE.Mesh, string> = new Map();
  private originalColors: Map<string, THREE.Color> = new Map();
  private inventoryBoxMap: Map<string, THREE.Mesh[]> = new Map();
  
  private emptyStateIndicatorMap: Map<string, THREE.Mesh> = new Map();
  
  private static readonly MIN_CONFIG_VALUE = 0.1;
  private static readonly MAX_CONFIG_VALUE = 100;

  constructor(rackConfig: RackConfig, heatmapConfig: HeatmapConfig) {
    const configValidation = this.validateRackConfig(rackConfig);
    if (!configValidation.isValid) {
      console.warn('货架配置验证警告:', configValidation.warnings);
    }
    
    this.rackConfig = this.sanitizeRackConfig(rackConfig);
    this.heatmapConfig = { ...heatmapConfig };
    this.rackGroup = new THREE.Group();
    this.rackGroup.name = 'RackGroup';
  }

  public validateRackConfig(config: RackConfig): ValidationResult {
    const result: ValidationResult = {
      isValid: true,
      errors: [],
      warnings: []
    };
    
    if (!config) {
      result.isValid = false;
      result.errors.push('货架配置不能为空');
      return result;
    }
    
    const requiredFields = ['rowCount', 'bayCount', 'levelCount', 'unitWidth', 'unitDepth', 'unitHeight', 'gap'];
    requiredFields.forEach(field => {
      if ((config as any)[field] === undefined) {
        result.isValid = false;
        result.errors.push(`缺少必填字段: ${field}`);
      }
    });
    
    if (config.rowCount < 1 || !isFinite(config.rowCount)) {
      result.warnings.push(`行数 (rowCount: ${config.rowCount}) 无效，将使用默认值 1`);
    }
    
    if (config.bayCount < 1 || !isFinite(config.bayCount)) {
      result.warnings.push(`列数 (bayCount: ${config.bayCount}) 无效，将使用默认值 1`);
    }
    
    if (config.levelCount < 1 || !isFinite(config.levelCount)) {
      result.warnings.push(`层数 (levelCount: ${config.levelCount}) 无效，将使用默认值 1`);
    }
    
    const dimensionFields = [
      { name: 'unitWidth', value: config.unitWidth },
      { name: 'unitDepth', value: config.unitDepth },
      { name: 'unitHeight', value: config.unitHeight }
    ];
    
    dimensionFields.forEach(field => {
      if (field.value < RackRenderer.MIN_CONFIG_VALUE || field.value > RackRenderer.MAX_CONFIG_VALUE || !isFinite(field.value)) {
        result.warnings.push(`${field.name} (${field.value}) 超出有效范围 [${RackRenderer.MIN_CONFIG_VALUE}, ${RackRenderer.MAX_CONFIG_VALUE}]`);
      }
    });
    
    return result;
  }

  private sanitizeRackConfig(config: RackConfig): RackConfig {
    return {
      rowCount: Math.max(1, Math.min(100, isFinite(config.rowCount) ? config.rowCount : 1)),
      bayCount: Math.max(1, Math.min(100, isFinite(config.bayCount) ? config.bayCount : 1)),
      levelCount: Math.max(1, Math.min(100, isFinite(config.levelCount) ? config.levelCount : 1)),
      unitWidth: Math.max(RackRenderer.MIN_CONFIG_VALUE, Math.min(RackRenderer.MAX_CONFIG_VALUE, isFinite(config.unitWidth) ? config.unitWidth : 2.5)),
      unitDepth: Math.max(RackRenderer.MIN_CONFIG_VALUE, Math.min(RackRenderer.MAX_CONFIG_VALUE, isFinite(config.unitDepth) ? config.unitDepth : 1.2)),
      unitHeight: Math.max(RackRenderer.MIN_CONFIG_VALUE, Math.min(RackRenderer.MAX_CONFIG_VALUE, isFinite(config.unitHeight) ? config.unitHeight : 1.5)),
      gap: Math.max(0, Math.min(10, isFinite(config.gap) ? config.gap : 0.8))
    };
  }

  public validateLocationData(location: LocationData): ValidationResult {
    const result: ValidationResult = {
      isValid: true,
      errors: [],
      warnings: []
    };
    
    if (!location) {
      result.isValid = false;
      result.errors.push('库位数据不能为空');
      return result;
    }
    
    if (!location.id || typeof location.id !== 'string' || location.id.trim() === '') {
      result.isValid = false;
      result.errors.push('库位 ID 无效');
    }
    
    if (!isFinite(location.inventoryCount)) {
      result.isValid = false;
      result.errors.push('库存数量 (inventoryCount) 不是有效数字');
    } else if (location.inventoryCount < 0) {
      result.warnings.push(`库存数量 (${location.inventoryCount}) 为负数，将被视为 0`);
    }
    
    if (!isFinite(location.maxCapacity)) {
      result.isValid = false;
      result.errors.push('最大容量 (maxCapacity) 不是有效数字');
    } else if (location.maxCapacity <= 0) {
      result.warnings.push(`最大容量 (${location.maxCapacity}) 无效，将被视为 1`);
    }
    
    const validStatuses = ['empty', 'partial', 'full', 'overloaded'];
    if (!validStatuses.includes(location.status)) {
      result.warnings.push(`状态值 "${location.status}" 无效，将根据库存数量重新计算`);
    }
    
    if (location.maxCapacity > 0 && location.inventoryCount > location.maxCapacity) {
      if (location.status !== 'overloaded') {
        result.warnings.push(`库位 ${location.id} 库存数量 (${location.inventoryCount}) 超过最大容量 (${location.maxCapacity})，但状态不是 "overloaded"`);
      }
    }
    
    return result;
  }

  public calculateStatistics(locations: LocationData[]): LocationStatistics {
    const stats: LocationStatistics = {
      total: 0,
      empty: 0,
      partial: 0,
      full: 0,
      overloaded: 0,
      totalInventory: 0,
      totalCapacity: 0,
      utilizationRate: 0,
      emptyRate: 0
    };
    
    if (!locations || !Array.isArray(locations)) {
      return stats;
    }
    
    locations.forEach(location => {
      if (!location) return;
      
      const validation = this.validateLocationData(location);
      
      if (!validation.isValid) {
        console.warn(`库位数据验证失败: ${location.id}`, validation.errors);
        return;
      }
      
      stats.total++;
      
      const inventoryCount = Math.max(0, isFinite(location.inventoryCount) ? location.inventoryCount : 0);
      const maxCapacity = Math.max(1, isFinite(location.maxCapacity) ? location.maxCapacity : 1);
      
      stats.totalInventory += inventoryCount;
      stats.totalCapacity += maxCapacity;
      
      const utilization = inventoryCount / maxCapacity;
      
      if (inventoryCount === 0) {
        stats.empty++;
      } else if (utilization > 1) {
        stats.overloaded++;
      } else if (utilization >= 0.8) {
        stats.full++;
      } else {
        stats.partial++;
      }
    });
    
    if (stats.total > 0) {
      stats.emptyRate = stats.empty / stats.total;
      stats.utilizationRate = stats.totalCapacity > 0 ? stats.totalInventory / stats.totalCapacity : 0;
    }
    
    return stats;
  }

  public createRacks(locations: LocationData[]): THREE.Group {
    this.clearExistingRacks();
    
    if (!locations || !Array.isArray(locations) || locations.length === 0) {
      console.warn('没有有效的库位数据可渲染');
      this.createEmptyStateIndicator();
      return this.rackGroup;
    }
    
    const statistics = this.calculateStatistics(locations);
    console.log('库位统计:', statistics);
    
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
            const validation = this.validateLocationData(location);
            if (!validation.isValid) {
              console.warn(`跳过无效库位 ${locationId}:`, validation.errors);
              continue;
            }
            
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
  
  private createEmptyStateIndicator(): void {
    const geometry = new THREE.BoxGeometry(2, 2, 2);
    const material = new THREE.MeshStandardMaterial({
      color: 0x666666,
      transparent: true,
      opacity: 0.3,
      wireframe: true
    });
    
    const indicator = new THREE.Mesh(geometry, material);
    indicator.position.set(0, 1, 0);
    indicator.name = 'EmptyStateIndicator';
    
    this.rackGroup.add(indicator);
    console.log('已创建空状态指示器');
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
    try {
      const padding = 0.1;
      const slotWidth = Math.max(0.1, this.rackConfig.unitWidth - padding * 2);
      const slotDepth = Math.max(0.1, this.rackConfig.unitDepth - padding * 2);
      const slotHeight = Math.max(0.1, this.rackConfig.unitHeight - padding * 2);
      
      const baseY = y + padding;
      
      const slotGeometry = new THREE.BoxGeometry(slotWidth, slotHeight, slotDepth);
      
      const baseColor = this.getLocationColor(location);
      
      const isEmpty = location.inventoryCount <= 0 || location.status === 'empty';
      const isOverloaded = location.inventoryCount > location.maxCapacity || location.status === 'overloaded';
      
      const slotMaterial = new THREE.MeshStandardMaterial({
        color: baseColor,
        roughness: 0.6,
        metalness: 0.2,
        transparent: isEmpty,
        opacity: isEmpty ? 0.5 : 0.9,
        wireframe: isOverloaded
      });
      
      const slotMesh = new THREE.Mesh(slotGeometry, slotMaterial);
      slotMesh.position.set(x, baseY + slotHeight / 2, z);
      slotMesh.castShadow = true;
      slotMesh.receiveShadow = true;
      slotMesh.name = `Location_${location.id}`;
      
      this.locationMeshMap.set(location.id, slotMesh);
      this.meshToLocationMap.set(slotMesh, location.id);
      this.originalColors.set(location.id, baseColor.clone());
      
      const inventoryCount = Math.max(0, isFinite(location.inventoryCount) ? location.inventoryCount : 0);
      
      if (inventoryCount > 0) {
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
      } else {
        this.createEmptySlotIndicator(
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
    } catch (error) {
      console.error(`创建库位槽位失败: ${location.id}`, error);
    }
  }
  
  private createEmptySlotIndicator(
    parent: THREE.Group,
    location: LocationData,
    x: number,
    y: number,
    z: number,
    slotWidth: number,
    slotHeight: number,
    slotDepth: number
  ): void {
    const indicatorGeometry = new THREE.RingGeometry(
      Math.min(slotWidth, slotDepth) * 0.2,
      Math.min(slotWidth, slotDepth) * 0.3,
      8
    );
    
    const indicatorMaterial = new THREE.MeshBasicMaterial({
      color: 0x888888,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.5
    });
    
    const indicator = new THREE.Mesh(indicatorGeometry, indicatorMaterial);
    indicator.rotation.x = -Math.PI / 2;
    indicator.position.set(x, y + slotHeight * 0.5, z);
    indicator.name = `EmptyIndicator_${location.id}`;
    
    parent.add(indicator);
    this.emptyStateIndicatorMap.set(location.id, indicator);
    
    indicatorGeometry.dispose();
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
    try {
      const inventoryCount = Math.max(0, isFinite(location.inventoryCount) ? location.inventoryCount : 0);
      const maxCapacity = Math.max(1, isFinite(location.maxCapacity) ? location.maxCapacity : 1);
      
      if (inventoryCount <= 0) {
        return;
      }
      
      const utilization = inventoryCount / maxCapacity;
      const boxHeight = slotHeight * Math.min(utilization, 1);
      
      if (boxHeight <= 0.001) {
        return;
      }
      
      const boxGeometry = new THREE.BoxGeometry(
        slotWidth * 0.9,
        boxHeight * 0.9,
        slotDepth * 0.9
      );
      
      const boxColor = this.getInventoryBoxColor(utilization);
      
      const isOverloaded = utilization > 1;
      const boxMaterial = new THREE.MeshStandardMaterial({
        color: boxColor,
        roughness: 0.5,
        metalness: 0.1,
        wireframe: isOverloaded
      });
      
      const boxMesh = new THREE.Mesh(boxGeometry, boxMaterial);
      
      const actualBoxHeight = Math.min(utilization, 1) * slotHeight;
      boxMesh.position.set(x, y + actualBoxHeight * 0.45, z);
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
      
      if (isOverloaded) {
        this.createOverloadIndicator(
          parent,
          x,
          y + actualBoxHeight + 0.1,
          z,
          slotWidth
        );
      }
    } catch (error) {
      console.error(`创建库存盒子失败: ${location.id}`, error);
    }
  }
  
  private createOverloadIndicator(
    parent: THREE.Group,
    x: number,
    y: number,
    z: number,
    slotWidth: number
  ): void {
    const indicatorGeometry = new THREE.ConeGeometry(
      slotWidth * 0.15,
      slotWidth * 0.3,
      4
    );
    
    const indicatorMaterial = new THREE.MeshBasicMaterial({
      color: 0xff0000,
      transparent: true,
      opacity: 0.8
    });
    
    const indicator = new THREE.Mesh(indicatorGeometry, indicatorMaterial);
    indicator.position.set(x, y, z);
    indicator.rotation.y = Math.PI / 4;
    indicator.name = 'OverloadIndicator';
    
    parent.add(indicator);
    indicatorGeometry.dispose();
  }

  private getLocationColor(location: LocationData): THREE.Color {
    try {
      if (!this.heatmapConfig.enabled) {
        return ColorUtils.getStatusColor(location.status);
      }
      
      const inventoryCount = Math.max(0, isFinite(location.inventoryCount) ? location.inventoryCount : 0);
      const maxCapacity = Math.max(1, isFinite(location.maxCapacity) ? location.maxCapacity : 1);
      
      return ColorUtils.getInventoryColor(
        inventoryCount,
        maxCapacity,
        this.heatmapConfig.colorScheme,
        this.heatmapConfig.customColors
      );
    } catch (error) {
      console.error('获取库位颜色失败:', error);
      return new Color(0x888888);
    }
  }

  private getInventoryBoxColor(utilization: number): THREE.Color {
    if (!isFinite(utilization)) {
      return new THREE.Color(0x888888);
    }
    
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
    try {
      const previousState = this.heatmapConfig.enabled;
      this.heatmapConfig.enabled = enabled;
      
      if (previousState !== enabled) {
        console.log(`热力图状态已${enabled ? '启用' : '禁用'}`);
      }
      
      this.updateLocationColors(locations);
    } catch (error) {
      console.error('更新热力图状态失败:', error);
    }
  }

  public updateColorScheme(
    colorScheme: 'blueToRed' | 'greenToRed' | 'custom',
    customColors: string[] | undefined,
    locations: LocationData[]
  ): void {
    try {
      const validSchemes = ['blueToRed', 'greenToRed', 'custom'];
      if (!validSchemes.includes(colorScheme)) {
        console.warn(`无效的颜色方案: ${colorScheme}，使用默认值 'greenToRed'`);
        colorScheme = 'greenToRed';
      }
      
      if (colorScheme === 'custom' && customColors) {
        const validation = ColorUtils.validateColors(customColors);
        if (!validation.isValid) {
          console.warn('自定义颜色验证失败:', validation.errors);
          return;
        }
      }
      
      this.heatmapConfig.colorScheme = colorScheme;
      if (customColors) {
        this.heatmapConfig.customColors = customColors;
      }
      
      console.log(`颜色方案已更新为: ${colorScheme}`);
      this.updateLocationColors(locations);
    } catch (error) {
      console.error('更新颜色方案失败:', error);
    }
  }

  private updateLocationColors(locations: LocationData[]): void {
    try {
      if (!locations || !Array.isArray(locations)) {
        console.warn('没有有效的库位数据可更新颜色');
        return;
      }
      
      let updatedCount = 0;
      
      locations.forEach(location => {
        if (!location || !location.id) {
          return;
        }
        
        const mesh = this.locationMeshMap.get(location.id);
        if (mesh && mesh.material instanceof THREE.MeshStandardMaterial) {
          const newColor = this.getLocationColor(location);
          mesh.material.color.copy(newColor);
          this.originalColors.set(location.id, newColor.clone());
          
          const isEmpty = location.inventoryCount <= 0 || location.status === 'empty';
          mesh.material.opacity = isEmpty ? 0.5 : 0.9;
          mesh.material.transparent = isEmpty;
          
          updatedCount++;
        }
      });
      
      console.log(`已更新 ${updatedCount} 个库位的颜色`);
    } catch (error) {
      console.error('更新库位颜色失败:', error);
    }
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
