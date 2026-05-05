import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { 
  WarehouseSceneConfig, 
  LocationData, 
  LocationClickEvent,
  RackConfig 
} from '../types';
import { RackRenderer } from './RackRenderer';
import { ColorUtils } from '../utils/ColorUtils';

export class WarehouseScene {
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private renderer: THREE.WebGLRenderer;
  private controls: OrbitControls;
  private canvas: HTMLCanvasElement;
  private config: WarehouseSceneConfig;
  
  private rackRenderer: RackRenderer;
  private locations: LocationData[] = [];
  
  private raycaster: THREE.Raycaster;
  private mouse: THREE.Vector2;
  
  private onLocationClick?: (event: LocationClickEvent) => void;
  private onLocationHover?: (location: LocationData | null) => void;
  
  private hoveredLocation: LocationData | null = null;
  private highlightedMesh: THREE.Mesh | null = null;
  private originalColor: THREE.Color | null = null;
  
  private isDisposed: boolean = false;

  constructor(config: WarehouseSceneConfig) {
    this.config = config;
    
    try {
      this.canvas = this.getCanvasElement(config.canvasId);
      this.validateCanvas(this.canvas);
      
      this.scene = new THREE.Scene();
      this.scene.background = new THREE.Color(0x1a1a2e);
      
      this.camera = new THREE.PerspectiveCamera(
        60,
        window.innerWidth / window.innerHeight,
        0.1,
        1000
      );
      this.camera.position.set(
        config.cameraConfig.initialPosition.x,
        config.cameraConfig.initialPosition.y,
        config.cameraConfig.initialPosition.z
      );
      this.camera.lookAt(
        config.cameraConfig.target.x,
        config.cameraConfig.target.y,
        config.cameraConfig.target.z
      );
      
      this.renderer = new THREE.WebGLRenderer({
        canvas: this.canvas,
        antialias: true
      });
      this.renderer.setSize(window.innerWidth, window.innerHeight);
      this.renderer.setPixelRatio(window.devicePixelRatio);
      this.renderer.shadowMap.enabled = true;
      
      this.controls = new OrbitControls(this.camera, this.renderer.domElement);
      this.controls.enableDamping = true;
      this.controls.dampingFactor = 0.05;
      this.controls.screenSpacePanning = true;
      
      this.raycaster = new THREE.Raycaster();
      this.mouse = new THREE.Vector2();
      
      this.rackRenderer = new RackRenderer(config.rackConfig, config.heatmapConfig);
      
      this.setupLighting();
      this.setupGround();
      this.setupEventListeners();
      
      console.log('WarehouseScene 初始化成功');
    } catch (error) {
      this.handleError(error, '初始化 WarehouseScene');
      throw error;
    }
  }

  private getCanvasElement(canvasId: string): HTMLCanvasElement {
    const canvas = document.getElementById(canvasId);
    if (!canvas) {
      throw new Error(`找不到 ID 为 "${canvasId}" 的 canvas 元素`);
    }
    if (!(canvas instanceof HTMLCanvasElement)) {
      throw new Error(`ID 为 "${canvasId}" 的元素不是 HTMLCanvasElement`);
    }
    return canvas;
  }

  private validateCanvas(canvas: HTMLCanvasElement): void {
    if (!canvas.getContext('webgl') && !canvas.getContext('experimental-webgl')) {
      throw new Error('当前浏览器不支持 WebGL');
    }
  }

  private setupLighting(): void {
    const ambientLight = new THREE.AmbientLight(0x404040, 0.6);
    this.scene.add(ambientLight);
    
    const directionalLight = new THREE.DirectionalLight(0xffffff, 0.8);
    directionalLight.position.set(50, 100, 50);
    directionalLight.castShadow = true;
    directionalLight.shadow.mapSize.width = 2048;
    directionalLight.shadow.mapSize.height = 2048;
    directionalLight.shadow.camera.near = 0.5;
    directionalLight.shadow.camera.far = 500;
    directionalLight.shadow.camera.left = -100;
    directionalLight.shadow.camera.right = 100;
    directionalLight.shadow.camera.top = 100;
    directionalLight.shadow.camera.bottom = -100;
    this.scene.add(directionalLight);
    
    const fillLight = new THREE.DirectionalLight(0x8888ff, 0.3);
    fillLight.position.set(-50, 50, -50);
    this.scene.add(fillLight);
  }

  private setupGround(): void {
    const groundGeometry = new THREE.PlaneGeometry(200, 200);
    const groundMaterial = new THREE.MeshStandardMaterial({
      color: 0x16213e,
      roughness: 0.8,
      metalness: 0.2
    });
    const ground = new THREE.Mesh(groundGeometry, groundMaterial);
    ground.rotation.x = -Math.PI / 2;
    ground.position.y = -0.1;
    ground.receiveShadow = true;
    this.scene.add(ground);
    
    const gridHelper = new THREE.GridHelper(200, 50, 0x0f3460, 0x0f3460);
    gridHelper.position.y = 0.01;
    this.scene.add(gridHelper);
  }

  private setupEventListeners(): void {
    window.addEventListener('resize', this.onWindowResize.bind(this));
    this.canvas.addEventListener('click', this.onMouseClick.bind(this));
    this.canvas.addEventListener('mousemove', this.onMouseMove.bind(this));
  }

  private onWindowResize(): void {
    if (this.isDisposed) return;
    
    this.camera.aspect = window.innerWidth / window.innerHeight;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(window.innerWidth, window.innerHeight);
  }

  private onMouseClick(event: MouseEvent): void {
    if (this.isDisposed || !this.onLocationClick) return;
    
    const locationData = this.pickLocation(event);
    if (locationData) {
      const worldPosition = locationData.mesh.position.clone();
      const screenPosition = this.worldToScreen(worldPosition);
      
      this.onLocationClick({
        location: locationData.location,
        worldPosition: {
          x: worldPosition.x,
          y: worldPosition.y,
          z: worldPosition.z
        },
        screenPosition: {
          x: screenPosition.x,
          y: screenPosition.y
        }
      });
    }
  }

  private onMouseMove(event: MouseEvent): void {
    if (this.isDisposed) return;
    
    const locationData = this.pickLocation(event);
    
    if (locationData) {
      if (this.hoveredLocation !== locationData.location) {
        this.restoreHighlightedMesh();
        
        this.hoveredLocation = locationData.location;
        this.highlightedMesh = locationData.mesh;
        
        const material = locationData.mesh.material;
        if (material instanceof THREE.MeshStandardMaterial) {
          this.originalColor = material.color.clone();
          
          const highlightColor = new THREE.Color(0xffff00);
          material.color.lerp(highlightColor, 0.3);
          material.emissive.copy(highlightColor);
          material.emissiveIntensity = 0.3;
        }
        
        if (this.onLocationHover) {
          this.onLocationHover(locationData.location);
        }
      }
    } else {
      if (this.hoveredLocation !== null) {
        this.restoreHighlightedMesh();
        this.hoveredLocation = null;
        
        if (this.onLocationHover) {
          this.onLocationHover(null);
        }
      }
    }
  }

  private restoreHighlightedMesh(): void {
    if (this.highlightedMesh && this.originalColor) {
      const material = this.highlightedMesh.material;
      if (material instanceof THREE.MeshStandardMaterial) {
        material.color.copy(this.originalColor);
        material.emissive.set(0x000000);
        material.emissiveIntensity = 0;
      }
      this.highlightedMesh = null;
      this.originalColor = null;
    }
  }

  private pickLocation(event: MouseEvent): { mesh: THREE.Mesh; location: LocationData } | null {
    const rect = this.canvas.getBoundingClientRect();
    this.mouse.x = ((event.clientX - rect.left) / this.canvas.clientWidth) * 2 - 1;
    this.mouse.y = -((event.clientY - rect.top) / this.canvas.clientHeight) * 2 + 1;
    
    this.raycaster.setFromCamera(this.mouse, this.camera);
    
    const locationMeshes = this.rackRenderer.getLocationMeshes();
    const intersects = this.raycaster.intersectObjects(locationMeshes, false);
    
    if (intersects.length > 0) {
      const intersectedObject = intersects[0].object;
      if (intersectedObject instanceof THREE.Mesh) {
        const locationId = this.rackRenderer.getLocationIdByMesh(intersectedObject);
        if (locationId) {
          const location = this.locations.find(loc => loc.id === locationId);
          if (location) {
            return {
              mesh: intersectedObject,
              location: location
            };
          }
        }
      }
    }
    
    return null;
  }

  private worldToScreen(position: THREE.Vector3): { x: number; y: number } {
    const vector = position.clone();
    vector.project(this.camera);
    
    return {
      x: (vector.x + 1) / 2 * this.canvas.clientWidth,
      y: (-vector.y + 1) / 2 * this.canvas.clientHeight
    };
  }

  private handleError(error: unknown, context: string): void {
    const errorMessage = error instanceof Error 
      ? error.message 
      : String(error);
    
    console.error(`WarehouseScene 错误 (${context}):`, errorMessage);
  }

  public loadLocations(locations: LocationData[]): void {
    try {
      this.locations = [...locations];
      
      const rackGroup = this.rackRenderer.createRacks(this.locations);
      this.scene.add(rackGroup);
      
      console.log(`已加载 ${locations.length} 个库位数据`);
    } catch (error) {
      this.handleError(error, '加载库位数据');
      throw error;
    }
  }

  public updateHeatmap(enabled: boolean): void {
    try {
      this.rackRenderer.updateHeatmap(enabled, this.locations);
    } catch (error) {
      this.handleError(error, '更新热力图');
      throw error;
    }
  }

  public updateColorScheme(
    colorScheme: 'blueToRed' | 'greenToRed' | 'custom',
    customColors?: string[]
  ): void {
    try {
      this.rackRenderer.updateColorScheme(colorScheme, customColors, this.locations);
    } catch (error) {
      this.handleError(error, '更新颜色方案');
      throw error;
    }
  }

  public setLocationClickHandler(handler: (event: LocationClickEvent) => void): void {
    this.onLocationClick = handler;
  }

  public setLocationHoverHandler(handler: (location: LocationData | null) => void): void {
    this.onLocationHover = handler;
  }

  public animate(): void {
    if (this.isDisposed) return;
    
    requestAnimationFrame(this.animate.bind(this));
    this.controls.update();
    this.renderer.render(this.scene, this.camera);
  }

  public dispose(): void {
    if (this.isDisposed) return;
    
    this.isDisposed = true;
    
    window.removeEventListener('resize', this.onWindowResize.bind(this));
    if (this.canvas) {
      this.canvas.removeEventListener('click', this.onMouseClick.bind(this));
      this.canvas.removeEventListener('mousemove', this.onMouseMove.bind(this));
    }
    
    this.controls.dispose();
    this.renderer.dispose();
    
    this.scene.traverse((object) => {
      if (object instanceof THREE.Mesh) {
        object.geometry.dispose();
        if (Array.isArray(object.material)) {
          object.material.forEach(material => material.dispose());
        } else {
          object.material.dispose();
        }
      }
    });
    
    console.log('WarehouseScene 已销毁');
  }

  public getRackConfig(): RackConfig {
    return { ...this.config.rackConfig };
  }

  public getLocations(): LocationData[] {
    return [...this.locations];
  }
}
