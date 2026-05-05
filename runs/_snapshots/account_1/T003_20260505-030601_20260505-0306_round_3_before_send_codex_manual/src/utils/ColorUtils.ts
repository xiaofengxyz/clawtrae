import { Color } from 'three';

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

  public static interpolateColor(
    value: number,
    min: number,
    max: number,
    colorScheme: 'blueToRed' | 'greenToRed' | 'custom' = 'greenToRed',
    customColors?: string[]
  ): Color {
    const clampedValue = Math.max(min, Math.min(max, value));
    const normalizedValue = (clampedValue - min) / (max - min);
    
    const colors = colorScheme === 'custom' && customColors 
      ? customColors 
      : colorScheme === 'blueToRed' 
        ? ColorUtils.BLUE_TO_RED_COLORS 
        : ColorUtils.GREEN_TO_RED_COLORS;
    
    const index = normalizedValue * (colors.length - 1);
    const lowerIndex = Math.floor(index);
    const upperIndex = Math.min(lowerIndex + 1, colors.length - 1);
    const fraction = index - lowerIndex;
    
    const lowerColor = new Color(colors[lowerIndex]);
    const upperColor = new Color(colors[upperIndex]);
    
    return lowerColor.lerp(upperColor, fraction);
  }

  public static getInventoryColor(
    inventoryCount: number,
    maxCapacity: number,
    colorScheme: 'blueToRed' | 'greenToRed' | 'custom' = 'greenToRed',
    customColors?: string[]
  ): Color {
    if (maxCapacity <= 0) {
      return new Color(0x888888);
    }
    
    const utilizationRate = inventoryCount / maxCapacity;
    
    if (utilizationRate <= 0) {
      return new Color(0xcccccc);
    }
    
    return ColorUtils.interpolateColor(
      utilizationRate,
      0,
      1,
      colorScheme,
      customColors
    );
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
}
