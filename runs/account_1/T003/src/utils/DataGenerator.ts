import { LocationData, RackConfig } from '../types';

export class DataGenerator {
  private static readonly PRODUCT_NAMES = [
    '电子元器件 A',
    '机械部件 B',
    '包装材料 C',
    '化工原料 D',
    '食品原料 E',
    '服装面料 F',
    '五金配件 G',
    '塑料制品 H'
  ];

  public static generateLocationData(rackConfig: RackConfig): LocationData[] {
    const locations: LocationData[] = [];
    
    for (let row = 0; row < rackConfig.rowCount; row++) {
      for (let bay = 0; bay < rackConfig.bayCount; bay++) {
        for (let level = 0; level < rackConfig.levelCount; level++) {
          const maxCapacity = 10 + Math.floor(Math.random() * 20);
          const inventoryCount = Math.floor(Math.random() * (maxCapacity + 5));
          
          let status: LocationData['status'];
          if (inventoryCount === 0) {
            status = 'empty';
          } else if (inventoryCount < maxCapacity * 0.3) {
            status = 'partial';
          } else if (inventoryCount > maxCapacity) {
            status = 'overloaded';
          } else {
            status = 'full';
          }
          
          const location: LocationData = {
            id: `R${row + 1}-B${bay + 1}-L${level + 1}`,
            row: row + 1,
            bay: bay + 1,
            level: level + 1,
            inventoryCount,
            maxCapacity,
            productName: inventoryCount > 0 
              ? this.PRODUCT_NAMES[Math.floor(Math.random() * this.PRODUCT_NAMES.length)]
              : undefined,
            lastUpdated: this.generateRandomDate(),
            status
          };
          
          locations.push(location);
        }
      }
    }
    
    return locations;
  }

  private static generateRandomDate(): string {
    const now = new Date();
    const daysAgo = Math.floor(Math.random() * 30);
    const hoursAgo = Math.floor(Math.random() * 24);
    
    const date = new Date(now);
    date.setDate(date.getDate() - daysAgo);
    date.setHours(date.getHours() - hoursAgo);
    
    return date.toISOString();
  }

  public static getLocationByCoordinates(
    locations: LocationData[],
    row: number,
    bay: number,
    level: number
  ): LocationData | undefined {
    return locations.find(
      loc => loc.row === row && loc.bay === bay && loc.level === level
    );
  }

  public static getLocationById(
    locations: LocationData[],
    id: string
  ): LocationData | undefined {
    return locations.find(loc => loc.id === id);
  }

  public static calculateUtilization(locations: LocationData[]): {
    total: number;
    byRow: { row: number; utilization: number }[];
    byLevel: { level: number; utilization: number }[];
  } {
    let totalInventory = 0;
    let totalCapacity = 0;
    
    const rowStats: Map<number, { inventory: number; capacity: number }> = new Map();
    const levelStats: Map<number, { inventory: number; capacity: number }> = new Map();
    
    locations.forEach(loc => {
      totalInventory += loc.inventoryCount;
      totalCapacity += loc.maxCapacity;
      
      if (!rowStats.has(loc.row)) {
        rowStats.set(loc.row, { inventory: 0, capacity: 0 });
      }
      const rowStat = rowStats.get(loc.row)!;
      rowStat.inventory += loc.inventoryCount;
      rowStat.capacity += loc.maxCapacity;
      
      if (!levelStats.has(loc.level)) {
        levelStats.set(loc.level, { inventory: 0, capacity: 0 });
      }
      const levelStat = levelStats.get(loc.level)!;
      levelStat.inventory += loc.inventoryCount;
      levelStat.capacity += loc.maxCapacity;
    });
    
    return {
      total: totalCapacity > 0 ? totalInventory / totalCapacity : 0,
      byRow: Array.from(rowStats.entries()).map(([row, stats]) => ({
        row,
        utilization: stats.capacity > 0 ? stats.inventory / stats.capacity : 0
      })),
      byLevel: Array.from(levelStats.entries()).map(([level, stats]) => ({
        level,
        utilization: stats.capacity > 0 ? stats.inventory / stats.capacity : 0
      }))
    };
  }
}
