import { Color } from 'three';

export type ColorValidationResult = {
  isValid: boolean;
  validColors: string[];
  errors: string[];
};

export class ColorUtils {
  private static readonly BLUE_TO_RED_COLORS: string[] = [
    '#0000ff',
    '#007fff',
    '#00ffff',
    '#7fff00',
    '#ffff00',
    '#ff7f00',
    '#ff0000'
  ];

  private static readonly GREEN_TO_RED_COLORS: string[] = [
    '#00ff00',
    '#3fff00',
    '#7fff00',
    '#bfff00',
    '#ffff00',
    '#ffbf00',
    '#ff7f00',
    '#ff3f00',
    '#ff0000'
  ];

  private static readonly DEFAULT_COLOR = '#888888';
  private static readonly EMPTY_COLOR = '#cccccc';
  private static readonly OVERLOADED_COLOR = '#ff4444';
  private static readonly MIN_COLOR_COUNT = 2;
  private static readonly MAX_COLOR_COUNT = 16;

  public static validateHexColor(hex: string): boolean {
    if (!hex || typeof hex !== 'string') {
      return false;
    }
    
    const trimmedHex = hex.trim();
    
    if (!/^#?([a-f\d]{3}|[a-f\d]{6})$/i.test(trimmedHex)) {
      return false;
    }
    
    try {
      const color = new Color(trimmedHex);
      return isFinite(color.r) && isFinite(color.g) && isFinite(color.b);
    } catch {
      return false;
    }
  }

  public static validateColors(colors: string[]): ColorValidationResult {
    const result: ColorValidationResult = {
      isValid: true,
      validColors: [],
      errors: []
    };
    
    if (!colors || !Array.isArray(colors)) {
      result.isValid = false;
      result.errors.push('颜色数组无效');
      return result;
    }
    
    if (colors.length < ColorUtils.MIN_COLOR_COUNT) {
      result.isValid = false;
      result.errors.push(`颜色数量不足，需要至少 ${ColorUtils.MIN_COLOR_COUNT} 种颜色`);
    }
    
    if (colors.length > ColorUtils.MAX_COLOR_COUNT) {
      result.errors.push(`颜色数量超过最大值 ${ColorUtils.MAX_COLOR_COUNT}，将使用前 ${ColorUtils.MAX_COLOR_COUNT} 种`);
    }
    
    colors.forEach((color, index) => {
      if (ColorUtils.validateHexColor(color)) {
        result.validColors.push(color);
      } else {
        result.isValid = false;
        result.errors.push(`第 ${index + 1} 种颜色 "${color}" 格式无效`);
      }
    });
    
    if (result.validColors.length < ColorUtils.MIN_COLOR_COUNT) {
      result.isValid = false;
      result.errors.push(`有效颜色数量不足，需要至少 ${ColorUtils.MIN_COLOR_COUNT} 种有效颜色`);
    }
    
    return result;
  }

  public static normalizeColorRange(value: number, min: number, max: number): { normalized: number; isOutOfBounds: boolean; boundary: 'min' | 'max' | null } {
    const result = {
      normalized: 0,
      isOutOfBounds: false,
      boundary: null as 'min' | 'max' | null
    };
    
    if (!isFinite(value) || !isFinite(min) || !isFinite(max)) {
      return result;
    }
    
    let actualMin = min;
    let actualMax = max;
    
    if (min > max) {
      actualMin = max;
      actualMax = min;
    }
    
    if (actualMin === actualMax) {
      return result;
    }
    
    if (value < actualMin) {
      result.normalized = 0;
      result.isOutOfBounds = true;
      result.boundary = 'min';
    } else if (value > actualMax) {
      result.normalized = 1;
      result.isOutOfBounds = true;
      result.boundary = 'max';
    } else {
      result.normalized = (value - actualMin) / (actualMax - actualMin);
    }
    
    return result;
  }

  public static interpolateColor(
    value: number,
    min: number,
    max: number,
    colorScheme: 'blueToRed' | 'greenToRed' | 'custom' = 'greenToRed',
    customColors?: string[]
  ): Color {
    try {
      if (!isFinite(value) || !isFinite(min) || !isFinite(max)) {
        return new Color(ColorUtils.DEFAULT_COLOR);
      }
      
      let colors: string[];
      
      if (colorScheme === 'custom' && customColors) {
        const validation = ColorUtils.validateColors(customColors);
        
        if (validation.isValid) {
          colors = validation.validColors.slice(0, ColorUtils.MAX_COLOR_COUNT);
        } else {
          console.warn('自定义颜色验证失败，使用默认绿色到红色方案:', validation.errors);
          colors = ColorUtils.GREEN_TO_RED_COLORS;
        }
      } else if (colorScheme === 'blueToRed') {
        colors = ColorUtils.BLUE_TO_RED_COLORS;
      } else {
        colors = ColorUtils.GREEN_TO_RED_COLORS;
      }
      
      const rangeResult = ColorUtils.normalizeColorRange(value, min, max);
      const normalizedValue = rangeResult.normalized;
      
      const index = normalizedValue * (colors.length - 1);
      const lowerIndex = Math.floor(index);
      const upperIndex = Math.min(lowerIndex + 1, colors.length - 1);
      const fraction = index - lowerIndex;
      
      const lowerColor = new Color(colors[lowerIndex]);
      const upperColor = new Color(colors[upperIndex]);
      
      const resultColor = lowerColor.clone().lerp(upperColor, fraction);
      
      if (rangeResult.isOutOfBounds) {
        const boundaryColor = rangeResult.boundary === 'min' 
          ? new Color(colors[0]) 
          : new Color(colors[colors.length - 1]);
        
        resultColor.copy(boundaryColor);
      }
      
      return resultColor;
    } catch (error) {
      console.error('颜色插值计算失败:', error);
      return new Color(ColorUtils.DEFAULT_COLOR);
    }
  }

  public static getInventoryColor(
    inventoryCount: number,
    maxCapacity: number,
    colorScheme: 'blueToRed' | 'greenToRed' | 'custom' = 'greenToRed',
    customColors?: string[]
  ): Color {
    try {
      if (!isFinite(inventoryCount) || !isFinite(maxCapacity)) {
        return new Color(ColorUtils.DEFAULT_COLOR);
      }
      
      if (maxCapacity <= 0) {
        console.warn('最大容量值无效:', maxCapacity);
        return new Color(ColorUtils.DEFAULT_COLOR);
      }
      
      if (inventoryCount < 0) {
        console.warn('库存数量为负数:', inventoryCount);
        return new Color(ColorUtils.EMPTY_COLOR);
      }
      
      const utilizationRate = inventoryCount / maxCapacity;
      
      if (utilizationRate <= 0) {
        return new Color(ColorUtils.EMPTY_COLOR);
      }
      
      if (utilizationRate > 1) {
        console.warn('库存超载，使用率:', utilizationRate);
        return new Color(ColorUtils.OVERLOADED_COLOR);
      }
      
      return ColorUtils.interpolateColor(
        utilizationRate,
        0,
        1,
        colorScheme,
        customColors
      );
    } catch (error) {
      console.error('获取库存颜色失败:', error);
      return new Color(ColorUtils.DEFAULT_COLOR);
    }
  }

  public static getStatusColor(status: 'empty' | 'partial' | 'full' | 'overloaded'): Color {
    switch (status) {
      case 'empty':
        return new Color(ColorUtils.EMPTY_COLOR);
      case 'partial':
        return new Color(0x4ade80);
      case 'full':
        return new Color(0x3b82f6);
      case 'overloaded':
        return new Color(ColorUtils.OVERLOADED_COLOR);
      default:
        return new Color(ColorUtils.DEFAULT_COLOR);
    }
  }

  public static hexToRgb(hex: string): { r: number; g: number; b: number } {
    const result = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(hex);
    if (!result) {
      return { r: 0, g: 0, b: 0 };
    }
    return {
      r: parseInt(result[1], 16),
      g: parseInt(result[2], 16),
      b: parseInt(result[3], 16)
    };
  }

  public static rgbToHex(r: number, g: number, b: number): string {
    return '#' + [r, g, b].map(x => {
      const hex = Math.round(Math.max(0, Math.min(255, x))).toString(16);
      return hex.length === 1 ? '0' + hex : hex;
    }).join('');
  }

  public static getColorStops(
    colorScheme: 'blueToRed' | 'greenToRed' | 'custom' = 'greenToRed',
    customColors?: string[]
  ): { value: number; color: string }[] {
    let colors: string[];
    
    if (colorScheme === 'custom' && customColors) {
      const validation = ColorUtils.validateColors(customColors);
      if (validation.isValid) {
        colors = validation.validColors;
      } else {
        colors = ColorUtils.GREEN_TO_RED_COLORS;
      }
    } else if (colorScheme === 'blueToRed') {
      colors = ColorUtils.BLUE_TO_RED_COLORS;
    } else {
      colors = ColorUtils.GREEN_TO_RED_COLORS;
    }
    
    return colors.map((color, index) => ({
      value: index / (colors.length - 1),
      color: color
    }));
  }
}
