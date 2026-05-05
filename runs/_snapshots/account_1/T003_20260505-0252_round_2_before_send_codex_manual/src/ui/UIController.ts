import { LocationData, LocationClickEvent, WarehouseSceneConfig } from '../types';
import { WarehouseScene } from '../core/WarehouseScene';
import { DataGenerator } from '../utils/DataGenerator';

export class UIController {
  private scene: WarehouseScene;
  private config: WarehouseSceneConfig;
  private locations: LocationData[] = [];
  
  private detailsPanel: HTMLElement;
  private locationIdDisplay: HTMLElement;
  private inventoryDisplay: HTMLElement;
  private statusDisplay: HTMLElement;
  private productDisplay: HTMLElement;
  private lastUpdatedDisplay: HTMLElement;
  private utilizationBar: HTMLElement;
  private closeDetailsBtn: HTMLElement;
  
  private toggleHeatmapBtn: HTMLElement;
  private colorSchemeSelect: HTMLSelectElement;
  
  private statsPanel: HTMLElement;
  private totalLocationsDisplay: HTMLElement;
  private totalInventoryDisplay: HTMLElement;
  private utilizationRateDisplay: HTMLElement;
  
  private isHeatmapEnabled: boolean = false;

  constructor(scene: WarehouseScene, config: WarehouseSceneConfig) {
    this.scene = scene;
    this.config = config;
    
    try {
      this.detailsPanel = this.getElementById('details-panel');
      this.locationIdDisplay = this.getElementById('location-id');
      this.inventoryDisplay = this.getElementById('inventory-display');
      this.statusDisplay = this.getElementById('status-display');
      this.productDisplay = this.getElementById('product-display');
      this.lastUpdatedDisplay = this.getElementById('last-updated');
      this.utilizationBar = this.getElementById('utilization-bar');
      this.closeDetailsBtn = this.getElementById('close-details');
      
      this.toggleHeatmapBtn = this.getElementById('toggle-heatmap');
      this.colorSchemeSelect = this.getElementById('color-scheme') as HTMLSelectElement;
      
      this.statsPanel = this.getElementById('stats-panel');
      this.totalLocationsDisplay = this.getElementById('total-locations');
      this.totalInventoryDisplay = this.getElementById('total-inventory');
      this.utilizationRateDisplay = this.getElementById('utilization-rate');
      
      this.setupEventListeners();
      console.log('UIController 初始化成功');
    } catch (error) {
      this.handleError(error, '初始化 UIController');
      throw error;
    }
  }

  private getElementById(id: string): HTMLElement {
    const element = document.getElementById(id);
    if (!element) {
      throw new Error(`找不到 ID 为 "${id}" 的 DOM 元素`);
    }
    return element;
  }

  private handleError(error: unknown, context: string): void {
    const errorMessage = error instanceof Error 
      ? error.message 
      : String(error);
    
    console.error(`UIController 错误 (${context}):`, errorMessage);
  }

  private setupEventListeners(): void {
    this.closeDetailsBtn.addEventListener('click', () => {
      this.hideDetailsPanel();
    });
    
    this.toggleHeatmapBtn.addEventListener('click', () => {
      this.toggleHeatmap();
    });
    
    this.colorSchemeSelect.addEventListener('change', () => {
      this.updateColorScheme();
    });
    
    this.scene.setLocationClickHandler((event: LocationClickEvent) => {
      this.showLocationDetails(event.location);
    });
    
    this.scene.setLocationHoverHandler((location: LocationData | null) => {
      this.updateHoverDisplay(location);
    });
  }

  public loadLocations(locations: LocationData[]): void {
    this.locations = [...locations];
    this.updateStatistics();
  }

  private updateStatistics(): void {
    const utilization = DataGenerator.calculateUtilization(this.locations);
    
    this.totalLocationsDisplay.textContent = this.locations.length.toString();
    
    const totalInventory = this.locations.reduce(
      (sum, loc) => sum + loc.inventoryCount, 
      0
    );
    this.totalInventoryDisplay.textContent = totalInventory.toString();
    
    this.utilizationRateDisplay.textContent = 
      `${(utilization.total * 100).toFixed(1)}%`;
  }

  private showLocationDetails(location: LocationData): void {
    const statusText = this.getStatusText(location.status);
    const statusClass = this.getStatusClass(location.status);
    
    this.locationIdDisplay.textContent = location.id;
    this.inventoryDisplay.textContent = 
      `${location.inventoryCount} / ${location.maxCapacity}`;
    
    this.statusDisplay.textContent = statusText;
    this.statusDisplay.className = `status-badge ${statusClass}`;
    
    this.productDisplay.textContent = 
      location.productName || '无库存';
    
    this.lastUpdatedDisplay.textContent = 
      new Date(location.lastUpdated).toLocaleString('zh-CN');
    
    const utilization = location.maxCapacity > 0 
      ? location.inventoryCount / location.maxCapacity 
      : 0;
    const utilizationPercent = Math.min(utilization * 100, 100);
    
    this.utilizationBar.style.width = `${utilizationPercent}%`;
    this.utilizationBar.style.backgroundColor = 
      this.getUtilizationColor(utilization);
    
    this.detailsPanel.classList.remove('hidden');
  }

  private hideDetailsPanel(): void {
    this.detailsPanel.classList.add('hidden');
  }

  private updateHoverDisplay(location: LocationData | null): void {
    if (location) {
      document.body.style.cursor = 'pointer';
    } else {
      document.body.style.cursor = 'default';
    }
  }

  private getStatusText(status: LocationData['status']): string {
    const statusMap: Record<LocationData['status'], string> = {
      'empty': '空',
      'partial': '部分占用',
      'full': '已满',
      'overloaded': '超载'
    };
    return statusMap[status] || '未知';
  }

  private getStatusClass(status: LocationData['status']): string {
    const classMap: Record<LocationData['status'], string> = {
      'empty': 'status-empty',
      'partial': 'status-partial',
      'full': 'status-full',
      'overloaded': 'status-overloaded'
    };
    return classMap[status] || '';
  }

  private getUtilizationColor(utilization: number): string {
    if (utilization > 1) {
      return '#ef4444';
    } else if (utilization > 0.8) {
      return '#f59e0b';
    } else if (utilization > 0.5) {
      return '#10b981';
    } else {
      return '#3b82f6';
    }
  }

  private toggleHeatmap(): void {
    this.isHeatmapEnabled = !this.isHeatmapEnabled;
    
    this.scene.updateHeatmap(this.isHeatmapEnabled);
    
    if (this.isHeatmapEnabled) {
      this.toggleHeatmapBtn.textContent = '关闭热力图';
      this.toggleHeatmapBtn.classList.add('active');
    } else {
      this.toggleHeatmapBtn.textContent = '显示热力图';
      this.toggleHeatmapBtn.classList.remove('active');
    }
  }

  private updateColorScheme(): void {
    const value = this.colorSchemeSelect.value;
    let colorScheme: 'blueToRed' | 'greenToRed' | 'custom';
    
    switch (value) {
      case 'blueToRed':
        colorScheme = 'blueToRed';
        break;
      case 'custom':
        colorScheme = 'custom';
        break;
      case 'greenToRed':
      default:
        colorScheme = 'greenToRed';
        break;
    }
    
    this.scene.updateColorScheme(colorScheme);
  }
}
