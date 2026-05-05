import { describe, it, expect, beforeEach } from 'vitest';
import { HistoryManager } from '../src/utils/HistoryManager';
import { PuzzleError } from '../src/types';

describe('HistoryManager', () => {
  describe('基本功能', () => {
    it('应该能够正确初始化', () => {
      const manager = new HistoryManager();
      expect(manager.getHistoryCount()).toBe(0);
      expect(manager.canUndo()).toBe(false);
    });

    it('应该能够保存状态', () => {
      const manager = new HistoryManager();
      manager.saveState({ x: 1, y: 2 }, 0);
      
      expect(manager.getHistoryCount()).toBe(1);
      expect(manager.canUndo()).toBe(true);
    });

    it('应该能够撤销到之前的状态', () => {
      const manager = new HistoryManager();
      manager.saveState({ x: 1, y: 2 }, 0);
      manager.saveState({ x: 2, y: 2 }, 1);
      
      const entry = manager.undo();
      expect(entry.playerPosition).toEqual({ x: 2, y: 2 });
      expect(entry.moveCount).toBe(1);
      expect(manager.getHistoryCount()).toBe(1);
    });

    it('撤销后应该正确减少历史记录数量', () => {
      const manager = new HistoryManager();
      manager.saveState({ x: 1, y: 1 }, 0);
      manager.saveState({ x: 1, y: 2 }, 1);
      manager.saveState({ x: 1, y: 3 }, 2);
      
      expect(manager.getHistoryCount()).toBe(3);
      
      manager.undo();
      expect(manager.getHistoryCount()).toBe(2);
      
      manager.undo();
      expect(manager.getHistoryCount()).toBe(1);
      
      manager.undo();
      expect(manager.getHistoryCount()).toBe(0);
    });
  });

  describe('边界情况', () => {
    it('从空历史记录撤销应该抛出错误', () => {
      const manager = new HistoryManager();
      expect(() => manager.undo()).toThrow(PuzzleError);
      expect(() => manager.undo()).toThrow('没有可撤销的历史记录');
    });

    it('空历史记录时 canUndo 应该返回 false', () => {
      const manager = new HistoryManager();
      expect(manager.canUndo()).toBe(false);
    });

    it('clear 方法应该清空所有历史记录', () => {
      const manager = new HistoryManager();
      manager.saveState({ x: 1, y: 1 }, 0);
      manager.saveState({ x: 2, y: 1 }, 1);
      
      expect(manager.getHistoryCount()).toBe(2);
      
      manager.clear();
      expect(manager.getHistoryCount()).toBe(0);
      expect(manager.canUndo()).toBe(false);
    });

    it('getLastEntry 在空历史时返回 null', () => {
      const manager = new HistoryManager();
      expect(manager.getLastEntry()).toBeNull();
    });

    it('getLastEntry 应该返回最后保存的状态', () => {
      const manager = new HistoryManager();
      manager.saveState({ x: 1, y: 1 }, 0);
      manager.saveState({ x: 2, y: 1 }, 1);
      
      const lastEntry = manager.getLastEntry();
      expect(lastEntry).not.toBeNull();
      expect(lastEntry!.playerPosition).toEqual({ x: 2, y: 1 });
      expect(lastEntry!.moveCount).toBe(1);
    });

    it('保存的状态应该是副本而不是引用', () => {
      const manager = new HistoryManager();
      const position = { x: 1, y: 1 };
      manager.saveState(position, 0);
      
      position.x = 99;
      position.y = 99;
      
      const entry = manager.getLastEntry();
      expect(entry!.playerPosition).toEqual({ x: 1, y: 1 });
    });
  });

  describe('历史记录限制', () => {
    it('应该尊重最大历史记录限制', () => {
      const manager = new HistoryManager(3);
      
      manager.saveState({ x: 1, y: 1 }, 0);
      manager.saveState({ x: 2, y: 1 }, 1);
      manager.saveState({ x: 3, y: 1 }, 2);
      
      expect(manager.getHistoryCount()).toBe(3);
      
      manager.saveState({ x: 4, y: 1 }, 3);
      expect(manager.getHistoryCount()).toBe(3);
    });

    it('超出限制时应该移除最早的记录', () => {
      const manager = new HistoryManager(2);
      
      manager.saveState({ x: 1, y: 1 }, 0);
      manager.saveState({ x: 2, y: 1 }, 1);
      manager.saveState({ x: 3, y: 1 }, 2);
      
      const entry1 = manager.undo();
      expect(entry1.playerPosition).toEqual({ x: 3, y: 1 });
      
      const entry2 = manager.undo();
      expect(entry2.playerPosition).toEqual({ x: 2, y: 1 });
      
      expect(manager.canUndo()).toBe(false);
    });
  });

  describe('错误类型', () => {
    it('撤销错误应该有正确的 type', () => {
      const manager = new HistoryManager();
      
      try {
        manager.undo();
        expect.fail('应该抛出错误');
      } catch (error) {
        expect(error).toBeInstanceOf(PuzzleError);
        if (error instanceof PuzzleError) {
          expect(error.type).toBe('undo_error');
        }
      }
    });

    it('撤销错误应该包含正确的 details', () => {
      const manager = new HistoryManager();
      
      try {
        manager.undo();
        expect.fail('应该抛出错误');
      } catch (error) {
        expect(error).toBeInstanceOf(PuzzleError);
        if (error instanceof PuzzleError) {
          expect(error.message).toBe('没有可撤销的历史记录');
        }
      }
    });
  });

  describe('连续操作', () => {
    it('保存和撤销多次应该正确工作', () => {
      const manager = new HistoryManager();
      
      for (let i = 0; i < 10; i++) {
        manager.saveState({ x: i, y: i }, i);
      }
      
      expect(manager.getHistoryCount()).toBe(10);
      
      for (let i = 9; i >= 0; i--) {
        const entry = manager.undo();
        expect(entry.playerPosition).toEqual({ x: i, y: i });
        expect(entry.moveCount).toBe(i);
      }
      
      expect(manager.canUndo()).toBe(false);
    });

    it('混合保存和撤销应该正确工作', () => {
      const manager = new HistoryManager();
      
      manager.saveState({ x: 1, y: 1 }, 0);
      manager.saveState({ x: 2, y: 1 }, 1);
      
      const entry1 = manager.undo();
      expect(entry1.playerPosition).toEqual({ x: 2, y: 1 });
      
      manager.saveState({ x: 3, y: 1 }, 2);
      
      const entry2 = manager.undo();
      expect(entry2.playerPosition).toEqual({ x: 3, y: 1 });
      
      const entry3 = manager.undo();
      expect(entry3.playerPosition).toEqual({ x: 1, y: 1 });
      
      expect(manager.canUndo()).toBe(false);
    });
  });
});
