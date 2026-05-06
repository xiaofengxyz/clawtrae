import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { useDashboardStore } from '../state/useDashboardStore';
import {
  createMockDifferenceItem,
  createMultipleDifferences,
  createMockBatchSuccessResult,
  createMockBatchPartialResult,
  createMockBatchFailureResult,
} from '../test-utils';

describe('useDashboardStore - 乐观更新和回滚', () => {
  beforeEach(() => {
    useDashboardStore.setState({
      differences: [],
      selectedItems: [],
      batchResult: null,
      detailedBatchResult: null,
      optimisticUpdateState: null,
    });
  });

  describe('startOptimisticUpdate', () => {
    it('应该立即更新状态为目标状态', () => {
      const testDifferences = createMultipleDifferences(3);
      useDashboardStore.setState({
        differences: testDifferences,
        selectedItems: ['diff-1', 'diff-2'],
      });

      const { startOptimisticUpdate } = useDashboardStore.getState();
      startOptimisticUpdate(['diff-1', 'diff-2'], 'resolved');

      const { differences, optimisticUpdateState } = useDashboardStore.getState();
      
      expect(differences[0].status).toBe('resolved');
      expect(differences[1].status).toBe('resolved');
      expect(differences[2].status).toBe('pending');
      expect(optimisticUpdateState).not.toBeNull();
      expect(optimisticUpdateState?.targetStatus).toBe('resolved');
      expect(optimisticUpdateState?.affectedIds).toEqual(['diff-1', 'diff-2']);
    });

    it('应该保存原始状态以便回滚', () => {
      const originalDifferences = createMultipleDifferences(2);
      useDashboardStore.setState({
        differences: originalDifferences,
        selectedItems: ['diff-1'],
      });

      const { startOptimisticUpdate } = useDashboardStore.getState();
      startOptimisticUpdate(['diff-1'], 'ignored');

      const { optimisticUpdateState } = useDashboardStore.getState();
      
      expect(optimisticUpdateState?.previousDifferences[0].status).toBe('pending');
      expect(optimisticUpdateState?.previousSelectedItems).toEqual(['diff-1']);
    });
  });

  describe('confirmOptimisticUpdate', () => {
    it('应该确认更新并清除乐观更新状态', () => {
      const testDifferences = createMultipleDifferences(2);
      useDashboardStore.setState({
        differences: testDifferences,
        selectedItems: ['diff-1', 'diff-2'],
      });

      const { startOptimisticUpdate, confirmOptimisticUpdate } = useDashboardStore.getState();
      startOptimisticUpdate(['diff-1', 'diff-2'], 'resolved');
      
      const successResult = createMockBatchSuccessResult(2);
      confirmOptimisticUpdate(successResult);

      const { optimisticUpdateState, batchResult, detailedBatchResult, selectedItems } = useDashboardStore.getState();
      
      expect(optimisticUpdateState).toBeNull();
      expect(batchResult?.success).toBe(true);
      expect(detailedBatchResult?.success).toBe(true);
      expect(detailedBatchResult?.processedIds).toEqual(['diff-1', 'diff-2']);
      expect(selectedItems).toEqual([]);
    });

    it('当没有乐观更新状态时不应该崩溃', () => {
      const { confirmOptimisticUpdate } = useDashboardStore.getState();
      const successResult = createMockBatchSuccessResult(2);
      
      expect(() => confirmOptimisticUpdate(successResult)).not.toThrow();
    });
  });

  describe('rollbackOptimisticUpdate', () => {
    it('应该完全回滚到原始状态', () => {
      const testDifferences = createMultipleDifferences(3);
      const originalStatus = testDifferences.map(d => d.status);
      
      useDashboardStore.setState({
        differences: testDifferences,
        selectedItems: ['diff-1', 'diff-2'],
      });

      const { startOptimisticUpdate, rollbackOptimisticUpdate } = useDashboardStore.getState();
      startOptimisticUpdate(['diff-1', 'diff-2'], 'resolved');
      
      const { differences: afterOptimistic } = useDashboardStore.getState();
      expect(afterOptimistic[0].status).toBe('resolved');
      expect(afterOptimistic[1].status).toBe('resolved');

      rollbackOptimisticUpdate();

      const { differences, optimisticUpdateState, selectedItems, batchResult } = useDashboardStore.getState();
      
      expect(differences[0].status).toBe(originalStatus[0]);
      expect(differences[1].status).toBe(originalStatus[1]);
      expect(optimisticUpdateState).toBeNull();
      expect(selectedItems).toEqual(['diff-1', 'diff-2']);
      expect(batchResult).toBeNull();
    });

    it('当没有乐观更新状态时不应该崩溃', () => {
      const { rollbackOptimisticUpdate } = useDashboardStore.getState();
      
      expect(() => rollbackOptimisticUpdate()).not.toThrow();
    });
  });

  describe('applyPartialUpdate', () => {
    it('应该部分更新成功的项目，回滚失败的项目', () => {
      const testDifferences = createMultipleDifferences(5);
      
      useDashboardStore.setState({
        differences: testDifferences,
        selectedItems: ['diff-1', 'diff-2', 'diff-3', 'diff-4', 'diff-5'],
      });

      const { startOptimisticUpdate, applyPartialUpdate } = useDashboardStore.getState();
      startOptimisticUpdate(['diff-1', 'diff-2', 'diff-3', 'diff-4', 'diff-5'], 'resolved');
      
      const partialResult = createMockBatchPartialResult(3, 2, ['diff-4', 'diff-5']);
      applyPartialUpdate(partialResult, 'resolved');

      const { differences, detailedBatchResult, selectedItems, optimisticUpdateState } = useDashboardStore.getState();
      
      expect(differences[0].status).toBe('resolved');
      expect(differences[1].status).toBe('resolved');
      expect(differences[2].status).toBe('resolved');
      expect(differences[3].status).toBe('pending');
      expect(differences[4].status).toBe('pending');
      
      expect(detailedBatchResult?.success).toBe(false);
      expect(detailedBatchResult?.processed).toBe(3);
      expect(detailedBatchResult?.failed).toBe(2);
      expect(detailedBatchResult?.processedIds).toEqual(['diff-1', 'diff-2', 'diff-3']);
      expect(detailedBatchResult?.failedItems.length).toBe(2);
      
      expect(selectedItems).toEqual(['diff-4', 'diff-5']);
      expect(optimisticUpdateState).toBeNull();
    });

    it('当没有乐观更新状态时不应该崩溃', () => {
      const { applyPartialUpdate } = useDashboardStore.getState();
      const partialResult = createMockBatchPartialResult(2, 1, ['diff-3']);
      
      expect(() => applyPartialUpdate(partialResult, 'resolved')).not.toThrow();
    });
  });

  describe('applyBatchUpdate (传统方式)', () => {
    it('应该在成功时更新所有项目并清除选中', () => {
      const testDifferences = createMultipleDifferences(3);
      useDashboardStore.setState({
        differences: testDifferences,
        selectedItems: ['diff-1', 'diff-2'],
      });

      const { applyBatchUpdate } = useDashboardStore.getState();
      const successResult = createMockBatchSuccessResult(2);
      applyBatchUpdate(['diff-1', 'diff-2'], 'resolved', successResult);

      const { differences, selectedItems, detailedBatchResult } = useDashboardStore.getState();
      
      expect(differences[0].status).toBe('resolved');
      expect(differences[1].status).toBe('resolved');
      expect(differences[2].status).toBe('pending');
      expect(selectedItems).toEqual([]);
      expect(detailedBatchResult?.success).toBe(true);
    });

    it('应该在失败时保持选中状态并只更新部分项目', () => {
      const testDifferences = createMultipleDifferences(5);
      useDashboardStore.setState({
        differences: testDifferences,
        selectedItems: ['diff-1', 'diff-2', 'diff-3', 'diff-4', 'diff-5'],
      });

      const { applyBatchUpdate } = useDashboardStore.getState();
      const partialResult = createMockBatchPartialResult(3, 2, ['diff-4', 'diff-5']);
      applyBatchUpdate(['diff-1', 'diff-2', 'diff-3', 'diff-4', 'diff-5'], 'resolved', partialResult);

      const { differences, selectedItems } = useDashboardStore.getState();
      
      expect(differences[0].status).toBe('resolved');
      expect(differences[1].status).toBe('resolved');
      expect(differences[2].status).toBe('resolved');
      expect(differences[3].status).toBe('pending');
      expect(differences[4].status).toBe('pending');
      expect(selectedItems).toEqual(['diff-1', 'diff-2', 'diff-3', 'diff-4', 'diff-5']);
    });
  });

  describe('完整流程测试', () => {
    it('乐观更新成功流程', async () => {
      const testDifferences = createMultipleDifferences(2);
      useDashboardStore.setState({
        differences: testDifferences,
        selectedItems: ['diff-1', 'diff-2'],
      });

      const { startOptimisticUpdate, confirmOptimisticUpdate, differences: initialDiffs } = useDashboardStore.getState();
      
      startOptimisticUpdate(['diff-1', 'diff-2'], 'resolved');
      
      const { differences: duringUpdate } = useDashboardStore.getState();
      expect(duringUpdate[0].status).toBe('resolved');
      expect(duringUpdate[1].status).toBe('resolved');
      
      await new Promise(resolve => setTimeout(resolve, 10));
      
      const successResult = createMockBatchSuccessResult(2);
      confirmOptimisticUpdate(successResult);
      
      const { differences: afterConfirm, optimisticUpdateState } = useDashboardStore.getState();
      expect(afterConfirm[0].status).toBe('resolved');
      expect(afterConfirm[1].status).toBe('resolved');
      expect(optimisticUpdateState).toBeNull();
    });

    it('乐观更新失败完全回滚流程', async () => {
      const testDifferences = createMultipleDifferences(3);
      useDashboardStore.setState({
        differences: testDifferences,
        selectedItems: ['diff-1', 'diff-2', 'diff-3'],
      });

      const { startOptimisticUpdate, rollbackOptimisticUpdate } = useDashboardStore.getState();
      
      startOptimisticUpdate(['diff-1', 'diff-2', 'diff-3'], 'resolved');
      
      const { differences: duringUpdate } = useDashboardStore.getState();
      expect(duringUpdate[0].status).toBe('resolved');
      expect(duringUpdate[1].status).toBe('resolved');
      expect(duringUpdate[2].status).toBe('resolved');
      
      await new Promise(resolve => setTimeout(resolve, 10));
      
      rollbackOptimisticUpdate();
      
      const { differences: afterRollback } = useDashboardStore.getState();
      expect(afterRollback[0].status).toBe('pending');
      expect(afterRollback[1].status).toBe('pending');
      expect(afterRollback[2].status).toBe('pending');
    });
  });
});
