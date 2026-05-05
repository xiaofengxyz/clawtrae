import { useQuery, UseQueryResult } from '@tanstack/react-query';
import { queryKeys } from './queryClient';
import { reconciliationApi } from '../api';

export interface DashboardStats {
  totalDifferences: number;
  openDifferences: number;
  investigatingDifferences: number;
  resolvedDifferences: number;
  ignoredDifferences: number;
  totalAmount: number;
  byType: {
    type: string;
    count: number;
    amount: number;
  }[];
  bySeverity: {
    severity: string;
    count: number;
    amount: number;
  }[];
  trendData: {
    date: string;
    open: number;
    resolved: number;
  }[];
}

export const useDashboardStats = (): UseQueryResult<DashboardStats> => {
  return useQuery({
    queryKey: queryKeys.stats.dashboard(),
    queryFn: async (): Promise<DashboardStats> => {
      const { data: differences } = await reconciliationApi.getDifferences({ pageSize: 1000 });
      
      const open = differences.filter((d) => d.status === 'open');
      const investigating = differences.filter((d) => d.status === 'investigating');
      const resolved = differences.filter((d) => d.status === 'resolved');
      const ignored = differences.filter((d) => d.status === 'ignored');

      const byType: DashboardStats['byType'] = [];
      const typeMap = new Map<string, { count: number; amount: number }>();
      
      differences.forEach((d) => {
        const existing = typeMap.get(d.type) || { count: 0, amount: 0 };
        typeMap.set(d.type, {
          count: existing.count + 1,
          amount: existing.amount + Math.abs(d.amount),
        });
      });

      typeMap.forEach((value, key) => {
        byType.push({ type: key, count: value.count, amount: value.amount });
      });

      const bySeverity: DashboardStats['bySeverity'] = [];
      const severityMap = new Map<string, { count: number; amount: number }>();
      
      differences.forEach((d) => {
        const existing = severityMap.get(d.severity) || { count: 0, amount: 0 };
        severityMap.set(d.severity, {
          count: existing.count + 1,
          amount: existing.amount + Math.abs(d.amount),
        });
      });

      severityMap.forEach((value, key) => {
        bySeverity.push({ severity: key, count: value.count, amount: value.amount });
      });

      const trendData: DashboardStats['trendData'] = [];
      const today = new Date();
      for (let i = 6; i >= 0; i--) {
        const date = new Date(today);
        date.setDate(date.getDate() - i);
        trendData.push({
          date: date.toISOString().split('T')[0],
          open: Math.floor(Math.random() * 10),
          resolved: Math.floor(Math.random() * 5),
        });
      }

      return {
        totalDifferences: differences.length,
        openDifferences: open.length,
        investigatingDifferences: investigating.length,
        resolvedDifferences: resolved.length,
        ignoredDifferences: ignored.length,
        totalAmount: differences.reduce((sum, d) => sum + Math.abs(d.amount), 0),
        byType,
        bySeverity,
        trendData,
      };
    },
  });
};
