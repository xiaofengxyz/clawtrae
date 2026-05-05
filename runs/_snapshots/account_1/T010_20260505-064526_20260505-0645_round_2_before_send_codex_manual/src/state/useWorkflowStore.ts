import { create } from 'zustand';
import { Id, ReconciliationDifference, DifferenceGroup, ProcessingRule } from '../types';
import { reconciliationApi } from '../api';

export interface WorkflowState {
  differences: ReconciliationDifference[];
  groups: DifferenceGroup[];
  rules: ProcessingRule[];
  isLoading: boolean;
  error: string | null;
}

export interface WorkflowActions {
  loadDifferences: () => Promise<void>;
  loadGroups: () => Promise<void>;
  loadRules: () => Promise<void>;
  loadAll: () => Promise<void>;
  
  addDifferenceToGroup: (groupId: Id, differenceId: Id) => Promise<void>;
  removeDifferenceFromGroup: (groupId: Id, differenceId: Id) => Promise<void>;
  
  runRule: (ruleId: Id, dryRun?: boolean) => Promise<void>;
  
  clearError: () => void;
}

const initialWorkflowState: WorkflowState = {
  differences: [],
  groups: [],
  rules: [],
  isLoading: false,
  error: null,
};

export const useWorkflowStore = create<WorkflowState & WorkflowActions>((set, get) => ({
  ...initialWorkflowState,
  
  loadDifferences: async () => {
    set({ isLoading: true, error: null });
    try {
      const { data } = await reconciliationApi.getDifferences({ pageSize: 1000 });
      set({ differences: data, isLoading: false });
    } catch (error) {
      set({
        isLoading: false,
        error: error instanceof Error ? error.message : 'Failed to load differences',
      });
    }
  },
  
  loadGroups: async () => {
    set({ isLoading: true, error: null });
    try {
      const groups = await reconciliationApi.getGroups();
      set({ groups, isLoading: false });
    } catch (error) {
      set({
        isLoading: false,
        error: error instanceof Error ? error.message : 'Failed to load groups',
      });
    }
  },
  
  loadRules: async () => {
    set({ isLoading: true, error: null });
    try {
      const rules = await reconciliationApi.getRules();
      set({ rules, isLoading: false });
    } catch (error) {
      set({
        isLoading: false,
        error: error instanceof Error ? error.message : 'Failed to load rules',
      });
    }
  },
  
  loadAll: async () => {
    set({ isLoading: true, error: null });
    try {
      const [differencesResult, groups, rules] = await Promise.all([
        reconciliationApi.getDifferences({ pageSize: 1000 }),
        reconciliationApi.getGroups(),
        reconciliationApi.getRules(),
      ]);
      set({
        differences: differencesResult.data,
        groups,
        rules,
        isLoading: false,
      });
    } catch (error) {
      set({
        isLoading: false,
        error: error instanceof Error ? error.message : 'Failed to load data',
      });
    }
  },
  
  addDifferenceToGroup: async (groupId, differenceId) => {
    set({ isLoading: true, error: null });
    try {
      await reconciliationApi.addDifferencesToGroup(groupId, [differenceId]);
      
      set((state) => ({
        groups: state.groups.map((g) => {
          if (g.id === groupId) {
            const newDifferenceIds = [...new Set([...g.differenceIds, differenceId])];
            const addedDifference = state.differences.find((d) => d.id === differenceId);
            return {
              ...g,
              differenceIds: newDifferenceIds,
              differenceCount: newDifferenceIds.length,
              totalAmount: g.totalAmount + (addedDifference ? Math.abs(addedDifference.amount) : 0),
            };
          }
          return g;
        }),
        isLoading: false,
      }));
    } catch (error) {
      set({
        isLoading: false,
        error: error instanceof Error ? error.message : 'Failed to add difference to group',
      });
    }
  },
  
  removeDifferenceFromGroup: async (groupId, differenceId) => {
    set({ isLoading: true, error: null });
    try {
      await reconciliationApi.removeDifferencesFromGroup(groupId, [differenceId]);
      
      set((state) => ({
        groups: state.groups.map((g) => {
          if (g.id === groupId) {
            const newDifferenceIds = g.differenceIds.filter((id) => id !== differenceId);
            const removedDifference = state.differences.find((d) => d.id === differenceId);
            return {
              ...g,
              differenceIds: newDifferenceIds,
              differenceCount: newDifferenceIds.length,
              totalAmount: g.totalAmount - (removedDifference ? Math.abs(removedDifference.amount) : 0),
            };
          }
          return g;
        }),
        isLoading: false,
      }));
    } catch (error) {
      set({
        isLoading: false,
        error: error instanceof Error ? error.message : 'Failed to remove difference from group',
      });
    }
  },
  
  runRule: async (ruleId, dryRun = false) => {
    set({ isLoading: true, error: null });
    try {
      const result = await reconciliationApi.runRule(ruleId, dryRun);
      
      if (!dryRun) {
        const { data: differences } = await reconciliationApi.getDifferences({ pageSize: 1000 });
        set((state) => ({
          differences,
          rules: state.rules.map((r) =>
            r.id === ruleId ? { ...r, lastRunAt: new Date().toISOString() } : r
          ),
          isLoading: false,
        }));
      } else {
        set({ isLoading: false });
      }
    } catch (error) {
      set({
        isLoading: false,
        error: error instanceof Error ? error.message : 'Failed to run rule',
      });
    }
  },
  
  clearError: () => set({ error: null }),
}));
