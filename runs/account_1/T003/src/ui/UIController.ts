import { LocationData, LocationClickEvent, WarehouseSceneConfig, LocationStatistics, ValidationResult } from '../types';
import { WarehouseScene } from '../core/WarehouseScene';
import { DataGenerator } from '../utils/DataGenerator';

export type ToastType = 'success' | 'warning' | 'error' | 'info';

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
  private emptyLocationsDisplay: HTMLElement;
  private partialLocationsDisplay: HTMLElement;
  private overloadedLocationsDisplay: HTMLElement;
  
  private emptyState: HTMLElement;
  private emptyStateMessage: HTMLElement;
  private toastContainer: HTMLElement;
  private loadingOverlay: HTMLElement;
  private loadingMessage: HTMLElement;
  
  private isHeatmapEnabled: boolean = false;
  private toastTimeoutMap: Map<HTMLElement, number> = new Map();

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
      this.emptyLocationsDisplay = this.getElementById('empty-locations');
      this.partialLocationsDisplay = this.getElementById('partial-locations');
      this.overloadedLocationsDisplay = this.getElementById('overloaded-locations');
      
      this.emptyState = this.getElementById('empty-state');
      this.emptyStateMessage = this.getElementById('empty-state-message');
      this.toastContainer = this.getElementById('toast-container');
      this.loadingOverlay = this.getElementById('loading-overlay');
      this.loadingMessage = this.getElementById('loading-message');
      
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
    this.showToast('错误', errorMessage, 'error');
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
    
    document.addEventListener('keydown', (event) => {
      if (event.key === 'Escape') {
        this.hideDetailsPanel();
      }
    });
  }

  public loadLocations(locations: LocationData[]): void {
    try {
      this.showLoading('正在加载库位数据...');
      
      if (!locations || !Array.isArray(locations)) {
        this.hideLoading();
        this.showEmptyState('库位数据格式无效');
        this.showToast('警告', '库位数据格式无效', 'warning');
        return;
      }
      
      if (locations.length === 0) {
        this.hideLoading();
        this.showEmptyState('当前没有可用的库位数据');
        this.showToast('提示', '没有找到库位数据', 'info');
        return;
      }
      
      const validLocations = locations.filter(loc => {
        if (!loc) return false;
        
        const isValid = loc.id 
          && typeof loc.id === 'string' 
          && isFinite(loc.inventoryCount) 
          && isFinite(loc.maxCapacity);
        
        if (!isValid) {
          console.warn(`过滤无效库位数据:`, loc);
        }
        
        return isValid;
      });
      
      if (validLocations.length === 0) {
        this.hideLoading();
        this.showEmptyState('所有库位数据都无效');
        this.showToast('警告', '没有有效的库位数据', 'warning');
        return;
      }
      
      this.hideEmptyState();
      this.locations = [...validLocations];
      this.updateStatistics();
      
      this.hideLoading();
      
      const invalidCount = locations.length - validLocations.length;
      if (invalidCount > 0) {
        this.showToast(
          '数据加载完成', 
          `成功加载 ${validLocations.length} 个库位，跳过 ${invalidCount} 个无效数据`, 
          'warning'
        );
      } else {
        this.showToast('数据加载完成', `成功加载 ${validLocations.length} 个库位`, 'success');
      }
    } catch (error) {
      this.hideLoading();
      this.handleError(error, '加载库位数据');
    }
  }

  private updateStatistics(): void {
    try {
      const stats = this.calculateStatistics(this.locations);
      
      this.totalLocationsDisplay.textContent = stats.total.toString();
      this.totalInventoryDisplay.textContent = stats.totalInventory.toString();
      this.utilizationRateDisplay.textContent = `${(stats.utilizationRate * 100).toFixed(1)}%`;
      this.emptyLocationsDisplay.textContent = stats.empty.toString();
      this.partialLocationsDisplay.textContent = stats.partial.toString();
      this.overloadedLocationsDisplay.textContent = stats.overloaded.toString();
      
      if (stats.overloaded > 0) {
        this.showToast(
          '注意', 
          `有 ${stats.overloaded} 个库位处于超载状态`, 
          'warning'
        );
      }
      
      if (stats.emptyRate > 0.5) {
        this.showToast(
          '提示', 
          `空库位比例较高: ${(stats.emptyRate * 100).toFixed(1)}%`, 
          'info'
        );
      }
    } catch (error) {
      this.handleError(error, '更新统计信息');
    }
  }
  
  private calculateStatistics(locations: LocationData[]): LocationStatistics {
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
  
  public showToast(title: string, message: string, type: ToastType = 'info'): void {
    try {
      const toast = document.createElement('div');
      toast.className = `toast toast-${type}`;
      
      const icons: Record<ToastType, string> = {
        success: '✓',
        warning: '⚠',
        error: '✕',
        info: 'ℹ'
      };
      
      toast.innerHTML = `
        <span class="toast-icon">${icons[type]}</span>
        <div class="toast-content">
          <h4 class="toast-title">${this.escapeHtml(title)}</h4>
          <p class="toast-message">${this.escapeHtml(message)}</p>
        </div>
      `;
      
      this.toastContainer.appendChild(toast);
      
      const timeoutId = window.setTimeout(() => {
        this.removeToast(toast);
      }, 5000);
      
      this.toastTimeoutMap.set(toast, timeoutId);
      
      toast.addEventListener('click', () => {
        this.removeToast(toast);
      });
    } catch (error) {
      console.error('显示 Toast 失败:', error);
    }
  }
  
  private removeToast(toast: HTMLElement): void {
    const timeoutId = this.toastTimeoutMap.get(toast);
    if (timeoutId) {
      clearTimeout(timeoutId);
      this.toastTimeoutMap.delete(toast);
    }
    
    toast.style.animation = 'slideOut 0.3s ease forwards';
    
    setTimeout(() => {
      if (toast.parentNode) {
        toast.parentNode.removeChild(toast);
      }
    }, 300);
  }
  
  private escapeHtml(text: string): string {
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
  }
  
  public showLoading(message: string = '加载中...'): void {
    try {
      this.loadingMessage.textContent = message;
      this.loadingOverlay.classList.remove('hidden');
    } catch (error) {
      console.error('显示加载状态失败:', error);
    }
  }
  
  public hideLoading(): void {
    try {
      this.loadingOverlay.classList.add('hidden');
    } catch (error) {
      console.error('隐藏加载状态失败:', error);
    }
  }
  
  public showEmptyState(message: string): void {
    try {
      this.emptyStateMessage.textContent = message;
      this.emptyState.classList.remove('hidden');
    } catch (error) {
      console.error('显示空状态失败:', error);
    }
  }
  
  public hideEmptyState(): void {
    try {
      this.emptyState.classList.add('hidden');
    } catch (error) {
      console.error('隐藏空状态失败:', error);
    }
  }

  private showLocationDetails(location: LocationData): void {
    try {
      if (!location) {
        this.showToast('错误', '无效的库位数据', 'error');
        return;
      }
      
      const statusText = this.getStatusText(location.status);
      const statusClass = this.getStatusClass(location.status);
      
      this.locationIdDisplay.textContent = location.id || '未知';
      
      const inventoryCount = isFinite(location.inventoryCount) ? location.inventoryCount : 0;
      const maxCapacity = isFinite(location.maxCapacity) ? Math.max(1, location.maxCapacity) : 1;
      
      this.inventoryDisplay.textContent = `${inventoryCount} / ${maxCapacity}`;
      
      this.statusDisplay.textContent = statusText;
      this.statusDisplay.className = `status-badge ${statusClass}`;
      
      this.productDisplay.textContent = location.productName || '无库存';
      
      try {
        const lastUpdated = new Date(location.lastUpdated);
        if (isFinite(lastUpdated.getTime())) {
          this.lastUpdatedDisplay.textContent = lastUpdated.toLocaleString('zh-CN');
        } else {
          this.lastUpdatedDisplay.textContent = '未知';
        }
      } catch {
        this.lastUpdatedDisplay.textContent = '未知';
      }
      
      const utilization = maxCapacity > 0 
        ? inventoryCount / maxCapacity 
        : 0;
      const utilizationPercent = Math.min(Math.max(0, utilization * 100), 100);
      
      this.utilizationBar.style.width = `${utilizationPercent}%`;
      this.utilizationBar.style.backgroundColor = this.getUtilizationColor(utilization);
      
      this.detailsPanel.classList.remove('hidden');
      
      if (location.status === 'overloaded') {
        this.showToast('警告', `库位 ${location.id} 处于超载状态`, 'warning');
      }
    } catch (error) {
      this.handleError(error, '显示库位详情');
    }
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
    try {
      this.isHeatmapEnabled = !this.isHeatmapEnabled;
      
      this.scene.updateHeatmap(this.isHeatmapEnabled);
      
      if (this.isHeatmapEnabled) {
        this.toggleHeatmapBtn.textContent = '关闭热力图';
        this.toggleHeatmapBtn.classList.add('active');
        this.showToast('热力图', '热力图已启用', 'info');
      } else {
        this.toggleHeatmapBtn.textContent = '显示热力图';
        this.toggleHeatmapBtn.classList.remove('active');
        this.showToast('热力图', '热力图已关闭', 'info');
      }
    } catch (error) {
      this.handleError(error, '切换热力图');
    }
  }

  private updateColorScheme(): void {
    try {
      const value = this.colorSchemeSelect.value;
      let colorScheme: 'blueToRed' | 'greenToRed' | 'custom';
      
      const validSchemes = ['blueToRed', 'greenToRed', 'custom'];
      if (!validSchemes.includes(value)) {
        this.showToast('警告', '无效的颜色方案', 'warning');
        colorScheme = 'greenToRed';
      } else {
        colorScheme = value as 'blueToRed' | 'greenToRed' | 'custom';
      }
      
      const schemeNames: Record<string, string> = {
        'blueToRed': '蓝 → 红',
        'greenToRed': '绿 → 红',
        'custom': '自定义'
      };
      
      this.scene.updateColorScheme(colorScheme);
      this.showToast('颜色方案', `已切换为 ${schemeNames[colorScheme]}`, 'success');
    } catch (error) {
      this.handleError(error, '更新颜色方案');
    }
  }
}
