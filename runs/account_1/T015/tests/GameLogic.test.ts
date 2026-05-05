import { describe, it, expect, beforeEach } from 'vitest';
import { GameLogic } from '../src/logic/GameLogic';
import { Direction, Level, Cell, PuzzleError } from '../src/types';

const createTestLevel = (overrides: Partial<Level> = {}): Level => {
  const defaultGrid: Cell[][] = [
    [{ type: 'wall' }, { type: 'wall' }, { type: 'wall' }, { type: 'wall' }, { type: 'wall' }],
    [{ type: 'wall' }, { type: 'empty' }, { type: 'empty' }, { type: 'empty' }, { type: 'wall' }],
    [{ type: 'wall' }, { type: 'empty' }, { type: 'wall' }, { type: 'empty' }, { type: 'wall' }],
    [{ type: 'wall' }, { type: 'empty' }, { type: 'empty' }, { type: 'goal' }, { type: 'wall' }],
    [{ type: 'wall' }, { type: 'wall' }, { type: 'wall' }, { type: 'wall' }, { type: 'wall' }],
  ];

  return {
    id: 1,
    name: 'Test Level',
    grid: defaultGrid,
    playerStart: { x: 1, y: 1 },
    portals: [],
    threeStarMoves: 3,
    twoStarMoves: 5,
    ...overrides
  };
};

const createLevelWithPortal = (): Level => {
  return {
    id: 2,
    name: 'Portal Level',
    grid: [
      [{ type: 'wall' }, { type: 'wall' }, { type: 'wall' }, { type: 'wall' }, { type: 'wall' }, { type: 'wall' }],
      [{ type: 'wall' }, { type: 'empty' }, { type: 'empty' }, { type: 'wall' }, { type: 'empty' }, { type: 'wall' }],
      [{ type: 'wall' }, { type: 'portal', portalId: 'blue1' }, { type: 'wall' }, { type: 'wall' }, { type: 'empty' }, { type: 'wall' }],
      [{ type: 'wall' }, { type: 'wall' }, { type: 'wall' }, { type: 'wall' }, { type: 'empty' }, { type: 'wall' }],
      [{ type: 'wall' }, { type: 'empty' }, { type: 'empty' }, { type: 'empty' }, { type: 'goal' }, { type: 'wall' }],
      [{ type: 'wall' }, { type: 'wall' }, { type: 'wall' }, { type: 'wall' }, { type: 'wall' }, { type: 'wall' }],
    ],
    playerStart: { x: 1, y: 1 },
    portals: [
      {
        id: 'blue1',
        entrance: { x: 1, y: 2 },
        exit: { x: 1, y: 4 },
        color: 0x00aaff
      }
    ],
    threeStarMoves: 4,
    twoStarMoves: 8
  };
};

const createInvalidLevel = (): Level => {
  return {
    id: 99,
    name: 'Invalid Level (No Goal)',
    grid: [
      [{ type: 'wall' }, { type: 'wall' }, { type: 'wall' }],
      [{ type: 'wall' }, { type: 'empty' }, { type: 'wall' }],
      [{ type: 'wall' }, { type: 'wall' }, { type: 'wall' }],
    ],
    playerStart: { x: 1, y: 1 },
    portals: [],
    threeStarMoves: 1,
    twoStarMoves: 2
  };
};

describe('GameLogic', () => {
  describe('初始化', () => {
    it('应该能够正确初始化一个有效的关卡', () => {
      const level = createTestLevel();
      const game = new GameLogic(level);
      
      expect(game).toBeDefined();
      expect(game.getPlayerPosition()).toEqual({ x: 1, y: 1 });
      expect(game.getMoveCount()).toBe(0);
      expect(game.getState().isComplete).toBe(false);
    });

    it('没有目标点的关卡应该抛出错误', () => {
      const invalidLevel = createInvalidLevel();
      expect(() => new GameLogic(invalidLevel)).toThrow(PuzzleError);
    });

    it('错误应该有正确的类型', () => {
      const invalidLevel = createInvalidLevel();
      
      try {
        new GameLogic(invalidLevel);
        expect.fail('应该抛出错误');
      } catch (error) {
        expect(error).toBeInstanceOf(PuzzleError);
        if (error instanceof PuzzleError) {
          expect(error.type).toBe('level_error');
          expect(error.message).toBe('关卡中没有找到目标点');
        }
      }
    });
  });

  describe('基本移动', () => {
    it('应该能够向右移动', () => {
      const game = new GameLogic(createTestLevel());
      const result = game.move(Direction.RIGHT);
      
      expect(result.success).toBe(true);
      expect(result.moved).toBe(true);
      expect(game.getPlayerPosition()).toEqual({ x: 2, y: 1 });
      expect(game.getMoveCount()).toBe(1);
    });

    it('应该能够向下移动', () => {
      const game = new GameLogic(createTestLevel());
      const result = game.move(Direction.DOWN);
      
      expect(result.success).toBe(true);
      expect(result.moved).toBe(true);
      expect(game.getPlayerPosition()).toEqual({ x: 1, y: 2 });
    });

    it('应该能够向左移动', () => {
      const game = new GameLogic(createTestLevel());
      game.move(Direction.RIGHT);
      const result = game.move(Direction.LEFT);
      
      expect(result.success).toBe(true);
      expect(result.moved).toBe(true);
      expect(game.getPlayerPosition()).toEqual({ x: 1, y: 1 });
    });

    it('应该能够向上移动', () => {
      const game = new GameLogic(createTestLevel());
      game.move(Direction.DOWN);
      const result = game.move(Direction.UP);
      
      expect(result.success).toBe(true);
      expect(result.moved).toBe(true);
      expect(game.getPlayerPosition()).toEqual({ x: 1, y: 1 });
    });
  });

  describe('碰撞检测 - 墙壁', () => {
    it('应该不能移动到墙壁上', () => {
      const game = new GameLogic(createTestLevel());
      const initialPos = game.getPlayerPosition();
      
      game.move(Direction.DOWN);
      const result = game.move(Direction.RIGHT);
      
      expect(result.success).toBe(true);
      expect(result.moved).toBe(false);
      expect(game.getPlayerPosition()).toEqual({ x: 1, y: 2 });
      expect(game.getMoveCount()).toBe(1);
    });

    it('向上移动到边界墙壁应该失败', () => {
      const game = new GameLogic(createTestLevel());
      const initialPos = game.getPlayerPosition();
      const result = game.move(Direction.UP);
      
      expect(result.moved).toBe(false);
      expect(game.getPlayerPosition()).toEqual(initialPos);
    });

    it('向左移动到边界墙壁应该失败', () => {
      const game = new GameLogic(createTestLevel());
      const initialPos = game.getPlayerPosition();
      const result = game.move(Direction.LEFT);
      
      expect(result.moved).toBe(false);
      expect(game.getPlayerPosition()).toEqual(initialPos);
    });

    it('向下移动到边界墙壁应该失败', () => {
      const game = new GameLogic(createTestLevel());
      game.move(Direction.DOWN);
      game.move(Direction.DOWN);
      const initialPos = game.getPlayerPosition();
      const result = game.move(Direction.DOWN);
      
      expect(result.moved).toBe(false);
      expect(game.getPlayerPosition()).toEqual(initialPos);
    });

    it('向右移动到边界墙壁应该失败', () => {
      const game = new GameLogic(createTestLevel());
      game.move(Direction.RIGHT);
      game.move(Direction.RIGHT);
      const initialPos = game.getPlayerPosition();
      const result = game.move(Direction.RIGHT);
      
      expect(result.moved).toBe(false);
      expect(game.getPlayerPosition()).toEqual(initialPos);
    });
  });

  describe('胜利条件', () => {
    it('到达目标点应该标记关卡完成', () => {
      const game = new GameLogic(createTestLevel());
      
      game.move(Direction.DOWN);
      game.move(Direction.DOWN);
      const result = game.move(Direction.RIGHT);
      
      expect(result.isComplete).toBe(true);
      expect(game.getState().isComplete).toBe(true);
    });

    it('到达目标点后应该不能再移动', () => {
      const game = new GameLogic(createTestLevel());
      
      game.move(Direction.DOWN);
      game.move(Direction.DOWN);
      game.move(Direction.RIGHT);
      
      const result = game.move(Direction.LEFT);
      expect(result.success).toBe(false);
      expect(result.moved).toBe(false);
      expect(result.isComplete).toBe(true);
    });

    it('到达目标点后状态应该正确', () => {
      const game = new GameLogic(createTestLevel());
      
      game.move(Direction.DOWN);
      game.move(Direction.DOWN);
      game.move(Direction.RIGHT);
      
      const state = game.getState();
      expect(state.isComplete).toBe(true);
      expect(state.playerPosition).toEqual({ x: 3, y: 3 });
      expect(state.moveCount).toBe(3);
      expect(state.stars).toBe(3);
    });
  });

  describe('传送门功能', () => {
    it('进入传送门入口应该传送到出口', () => {
      const game = new GameLogic(createLevelWithPortal());
      
      game.move(Direction.DOWN);
      const result = game.move(Direction.DOWN);
      
      expect(result.teleported).toBe(true);
      expect(game.getPlayerPosition()).toEqual({ x: 1, y: 4 });
    });

    it('传送后应该继续检查胜利条件', () => {
      const game = new GameLogic(createLevelWithPortal());
      
      game.move(Direction.DOWN);
      game.move(Direction.DOWN);
      
      game.move(Direction.RIGHT);
      game.move(Direction.RIGHT);
      const result = game.move(Direction.RIGHT);
      
      expect(result.isComplete).toBe(true);
    });

    it('传送步数应该只算一次', () => {
      const game = new GameLogic(createLevelWithPortal());
      
      game.move(Direction.DOWN);
      const moveCountBefore = game.getMoveCount();
      game.move(Direction.DOWN);
      
      expect(game.getMoveCount()).toBe(moveCountBefore + 1);
    });
  });

  describe('撤销功能', () => {
    it('移动后应该可以撤销', () => {
      const game = new GameLogic(createTestLevel());
      const initialPos = game.getPlayerPosition();
      
      game.move(Direction.RIGHT);
      expect(game.getPlayerPosition()).not.toEqual(initialPos);
      
      const entry = game.undo();
      expect(entry).not.toBeNull();
      expect(game.getPlayerPosition()).toEqual(initialPos);
      expect(game.getMoveCount()).toBe(0);
    });

    it('撤销后历史记录应该正确', () => {
      const game = new GameLogic(createTestLevel());
      
      game.move(Direction.RIGHT);
      game.move(Direction.RIGHT);
      
      expect(game.getState().historyCount).toBe(2);
      
      game.undo();
      expect(game.getState().historyCount).toBe(1);
      
      game.undo();
      expect(game.getState().historyCount).toBe(0);
    });

    it('没有历史记录时撤销应该返回 null', () => {
      const game = new GameLogic(createTestLevel());
      const result = game.undo();
      expect(result).toBeNull();
    });

    it('关卡完成后不能撤销', () => {
      const game = new GameLogic(createTestLevel());
      
      game.move(Direction.DOWN);
      game.move(Direction.DOWN);
      game.move(Direction.RIGHT);
      
      expect(game.getState().isComplete).toBe(true);
      
      const result = game.undo();
      expect(result).toBeNull();
    });

    it('canUndo 应该正确反映撤销状态', () => {
      const game = new GameLogic(createTestLevel());
      
      expect(game.canUndo()).toBe(false);
      
      game.move(Direction.RIGHT);
      expect(game.canUndo()).toBe(true);
      
      game.undo();
      expect(game.canUndo()).toBe(false);
    });
  });

  describe('重置功能', () => {
    it('重置后应该回到初始状态', () => {
      const game = new GameLogic(createTestLevel());
      const initialState = game.getState();
      
      game.move(Direction.RIGHT);
      game.move(Direction.DOWN);
      game.move(Direction.RIGHT);
      
      game.reset();
      
      const afterReset = game.getState();
      expect(afterReset.playerPosition).toEqual(initialState.playerPosition);
      expect(afterReset.moveCount).toBe(0);
      expect(afterReset.isComplete).toBe(false);
      expect(afterReset.historyCount).toBe(0);
    });

    it('重置后应该可以重新开始游戏', () => {
      const game = new GameLogic(createTestLevel());
      
      game.move(Direction.RIGHT);
      game.reset();
      
      const result = game.move(Direction.DOWN);
      expect(result.moved).toBe(true);
    });
  });

  describe('状态获取', () => {
    it('getState 应该返回完整的游戏状态', () => {
      const game = new GameLogic(createTestLevel());
      
      game.move(Direction.RIGHT);
      
      const state = game.getState();
      expect(state.playerPosition).toEqual({ x: 2, y: 1 });
      expect(state.moveCount).toBe(1);
      expect(state.historyCount).toBe(1);
      expect(state.isComplete).toBe(false);
      expect(state.stars).toBe(3);
      expect(state.canUndo).toBe(true);
    });

    it('getLevel 应该返回关卡数据', () => {
      const level = createTestLevel();
      const game = new GameLogic(level);
      
      expect(game.getLevel()).toEqual(level);
    });

    it('getGoalPosition 应该返回目标位置', () => {
      const game = new GameLogic(createTestLevel());
      expect(game.getGoalPosition()).toEqual({ x: 3, y: 3 });
    });
  });

  describe('积分系统集成', () => {
    it('应该根据步数正确计算星级', () => {
      const game = new GameLogic(createTestLevel());
      
      game.move(Direction.DOWN);
      game.move(Direction.DOWN);
      game.move(Direction.RIGHT);
      
      expect(game.getStars()).toBe(3);
    });

    it('超过三星步数后星级应该正确', () => {
      const game = new GameLogic(createTestLevel());
      
      game.move(Direction.RIGHT);
      game.move(Direction.LEFT);
      game.move(Direction.DOWN);
      game.move(Direction.DOWN);
      game.move(Direction.RIGHT);
      
      expect(game.getStars()).toBe(2);
    });
  });

  describe('连续操作测试', () => {
    it('连续移动应该正确工作', () => {
      const game = new GameLogic(createTestLevel());
      
      const moves = [
        Direction.RIGHT,
        Direction.DOWN,
        Direction.DOWN,
        Direction.LEFT,
        Direction.RIGHT
      ];
      
      for (const move of moves) {
        game.move(move);
      }
      
      expect(game.getPlayerPosition()).toEqual({ x: 3, y: 3 });
      expect(game.getState().isComplete).toBe(true);
    });

    it('连续撤销应该正确工作', () => {
      const game = new GameLogic(createTestLevel());
      const initialPos = game.getPlayerPosition();
      
      game.move(Direction.RIGHT);
      game.move(Direction.RIGHT);
      game.move(Direction.DOWN);
      
      game.undo();
      game.undo();
      game.undo();
      
      expect(game.getPlayerPosition()).toEqual(initialPos);
      expect(game.getMoveCount()).toBe(0);
    });

    it('混合移动和撤销应该正确工作', () => {
      const game = new GameLogic(createTestLevel());
      
      game.move(Direction.RIGHT);
      game.undo();
      game.move(Direction.DOWN);
      game.move(Direction.DOWN);
      game.undo();
      game.move(Direction.RIGHT);
      
      expect(game.getPlayerPosition()).toEqual({ x: 2, y: 2 });
      expect(game.getMoveCount()).toBe(3);
    });
  });

  describe('边界情况', () => {
    it('从起点向所有方向尝试移动', () => {
      const game = new GameLogic(createTestLevel());
      const startPos = game.getPlayerPosition();
      
      game.move(Direction.UP);
      expect(game.getPlayerPosition()).toEqual(startPos);
      
      game.move(Direction.LEFT);
      expect(game.getPlayerPosition()).toEqual(startPos);
      
      game.move(Direction.DOWN);
      expect(game.getPlayerPosition()).not.toEqual(startPos);
    });

    it('目标位置上不能移动', () => {
      const game = new GameLogic(createTestLevel());
      
      game.move(Direction.DOWN);
      game.move(Direction.DOWN);
      game.move(Direction.RIGHT);
      
      const finalPos = game.getPlayerPosition();
      const result = game.move(Direction.RIGHT);
      
      expect(result.moved).toBe(false);
      expect(game.getPlayerPosition()).toEqual(finalPos);
    });
  });
});
