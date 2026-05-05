import { WarehouseScene } from './core/WarehouseScene';
import { UIController } from './ui/UIController';
import { DataGenerator } from './utils/DataGenerator';
import { WarehouseSceneConfig, RackConfig, HeatmapConfig, CameraConfig } from './types';

document.addEventListener('DOMContentLoaded', () => {
  try {
    console.log('初始化仓库库位 3D 可视化系统...');
    
    const rackConfig: RackConfig = {
      rowCount: 3,
      bayCount: 5,
      levelCount: 4,
      unitWidth: 2.5,
      unitDepth: 1.2,
      unitHeight: 1.5,
      gap: 0.8
    };
    
    const heatmapConfig: HeatmapConfig = {
      enabled: false,
      colorScheme: 'greenToRed'
    };
    
    const cameraConfig: CameraConfig = {
      initialPosition: { x: 15, y: 12, z: 15 },
      target: { x: 0, y: 3, z: 0 }
    };
    
    const sceneConfig: WarehouseSceneConfig = {
      canvasId: 'warehouse-canvas',
      rackConfig,
      heatmapConfig,
      cameraConfig
    };
    
    const scene = new WarehouseScene(sceneConfig);
    
    const uiController = new UIController(scene, sceneConfig);
    
    const locations = DataGenerator.generateLocationData(rackConfig);
    
    scene.loadLocations(locations);
    uiController.loadLocations(locations);
    
    scene.animate();
    
    window.addEventListener('beforeunload', () => {
      scene.dispose();
    });
    
    console.log('仓库库位 3D 可视化系统初始化完成');
    console.log(`已生成 ${locations.length} 个库位`);
    
  } catch (error) {
    const errorMessage = error instanceof Error 
      ? error.message 
      : String(error);
    
    console.error('初始化失败:', errorMessage);
    
    const errorContainer = document.createElement('div');
    errorContainer.style.cssText = `
      position: fixed;
      top: 50%;
      left: 50%;
      transform: translate(-50%, -50%);
      background: #ef4444;
      color: white;
      padding: 20px 30px;
      border-radius: 8px;
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
      box-shadow: 0 4px 20px rgba(0, 0, 0, 0.3);
      z-index: 10000;
    `;
    
    errorContainer.innerHTML = `
      <h3 style="margin: 0 0 10px 0; font-size: 18px;">初始化失败</h3>
      <p style="margin: 0; font-size: 14px; opacity: 0.9;">${errorMessage}</p>
    `;
    
    document.body.appendChild(errorContainer);
  }
});
