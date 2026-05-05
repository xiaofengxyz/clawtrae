import { HistoryManager } from './src/utils/HistoryManager';
import { StarRating } from './src/utils/StarRating';
import { GameLogic } from './src/logic/GameLogic';
import { Direction, Level, Cell, PuzzleError } from './src/types';

console.log('='.repeat(60));
console.log('网格解谜游戏测试套件');
console.log('='.repeat(60));

let totalTests = 0;
let passedTests = 0;
let failedTests = 0;

interface TestResult {
  name: string;
  passed: boolean;
  error?: string;
}

const results: TestResult[] = [];

function runTest(name: string, testFn: () => void): void {
  totalTests++;
  try {
    testFn();
    passedTests++;
    results.push({ name, passed: true });
    console.log(`✅ ${name}`);
  } catch (error) {
    failedTests++;
    const errorMessage = error instanceof Error ? error.message : String(error);
    results.push({ name, passed: false, error: errorMessage });
    console.log(`❌ ${name}`);
    console.log(`   错误: ${errorMessage}`);
  }
}

function assert(condition: boolean, message: string = '断言失败'): void {
  if (!condition) {
    throw new Error(message);
  }
}

function assertEqual<T>(actual: T, expected: T, message?: string): void {
  const actualStr = JSON.stringify(actual);
  const expectedStr = JSON.stringify(expected);
  if (actualStr !== expectedStr) {
    throw new Error(`${message || '断言失败'}: 期望 ${expectedStr}, 实际 ${actualStr}`);
  }
}

function assertThrows(fn: () => void, expectedType?: new (...args: unknown[]) => Error, message?: string): void {
  try {
    fn();
    throw new Error(message || '期望抛出异常');
  } catch (error) {
    if (expectedType && !(error instanceof expectedType)) {
      throw new Error(`期望抛出 ${expectedType.name}, 实际抛出 ${error.constructor.name}`);
    }
  }
}

console.log('\n📚 HistoryManager (撤销栈) 测试');
console.log('-'.repeat(40));

runTest('初始化时历史记录应为空', () => {
  const manager = new HistoryManager();
  assertEqual(manager.getHistoryCount(), 0);
  assertEqual(manager.canUndo(), false);
});

runTest('保存状态后历史记录应增加', () => {
  const manager = new HistoryManager();
  manager.saveState({ x: 1, y: 2 }, 0);
  assertEqual(manager.getHistoryCount(), 1);
  assertEqual(manager.canUndo(), true);
});

runTest('撤销应返回最后保存的状态', () => {
  const manager = new HistoryManager();
  manager.saveState({ x: 1, y: 2 }, 0);
  manager.saveState({ x: 2, y: 2 }, 1);
  
  const entry = manager.undo();
  assertEqual(entry.playerPosition, { x: 2, y: 2 });
  assertEqual(entry.moveCount, 1);
  assertEqual(manager.getHistoryCount(), 1);
});

runTest('多次撤销应正确减少历史记录', () => {
  const manager = new HistoryManager();
  manager.saveState({ x: 1, y: 1 }, 0);
  manager.saveState({ x: 1, y: 2 }, 1);
  manager.saveState({ x: 1, y: 3 }, 2);
  
  assertEqual(manager.getHistoryCount(), 3);
  
  manager.undo();
  assertEqual(manager.getHistoryCount(), 2);
  
  manager.undo();
  assertEqual(manager.getHistoryCount(), 1);
  
  manager.undo();
  assertEqual(manager.getHistoryCount(), 0);
});

runTest('空历史记录撤销应抛出异常', () => {
  const manager = new HistoryManager();
  assertThrows(() => manager.undo(), PuzzleError);
});

runTest('clear 方法应清空历史记录', () => {
  const manager = new HistoryManager();
  manager.saveState({ x: 1, y: 1 }, 0);
  manager.saveState({ x: 2, y: 1 }, 1);
  
  assertEqual(manager.getHistoryCount(), 2);
  
  manager.clear();
  assertEqual(manager.getHistoryCount(), 0);
  assertEqual(manager.canUndo(), false);
});

runTest('保存的状态应为副本而非引用', () => {
  const manager = new HistoryManager();
  const position = { x: 1, y: 1 };
  manager.saveState(position, 0);
  
  position.x = 99;
  position.y = 99;
  
  const entry = manager.getLastEntry();
  assert(entry !== null, '应有最后一条记录');
  assertEqual(entry!.playerPosition, { x: 1, y: 1 });
});

runTest('应尊重最大历史记录限制', () => {
  const manager = new HistoryManager(3);
  
  manager.saveState({ x: 1, y: 1 }, 0);
  manager.saveState({ x: 2, y: 1 }, 1);
  manager.saveState({ x: 3, y: 1 }, 2);
  
  assertEqual(manager.getHistoryCount(), 3);
  
  manager.saveState({ x: 4, y: 1 }, 3);
  assertEqual(manager.getHistoryCount(), 3);
});

runTest('超出限制时应移除最早的记录', () => {
  const manager = new HistoryManager(2);
  
  manager.saveState({ x: 1, y: 1 }, 0);
  manager.saveState({ x: 2, y: 1 }, 1);
  manager.saveState({ x: 3, y: 1 }, 2);
  
  const entry1 = manager.undo();
  assertEqual(entry1.playerPosition, { x: 3, y: 1 });
  
  const entry2 = manager.undo();
  assertEqual(entry2.playerPosition, { x: 2, y: 1 });
  
  assertEqual(manager.canUndo(), false);
});

console.log('\n⭐ StarRating (评分结算) 测试');
console.log('-'.repeat(40));

runTest('有效配置应能正确初始化', () => {
  const rating = new StarRating({ threeStar: 5, twoStar: 8 });
  assert(rating !== undefined, '应创建实例');
});

runTest('三星步数大于两星步数应抛出异常', () => {
  assertThrows(() => new StarRating({ threeStar: 10, twoStar: 5 }), PuzzleError);
});

runTest('步数小于三星阈值应得三星', () => {
  const rating = new StarRating({ threeStar: 5, twoStar: 8 });
  assertEqual(rating.calculateStars(3), 3);
});

runTest('步数等于三星阈值应得三星', () => {
  const rating = new StarRating({ threeStar: 5, twoStar: 8 });
  assertEqual(rating.calculateStars(5), 3);
});

runTest('步数在三星和两星之间应得两星', () => {
  const rating = new StarRating({ threeStar: 5, twoStar: 8 });
  assertEqual(rating.calculateStars(6), 2);
  assertEqual(rating.calculateStars(7), 2);
});

runTest('步数等于两星阈值应得两星', () => {
  const rating = new StarRating({ threeStar: 5, twoStar: 8 });
  assertEqual(rating.calculateStars(8), 2);
});

runTest('步数超过两星阈值应得一星', () => {
  const rating = new StarRating({ threeStar: 5, twoStar: 8 });
  assertEqual(rating.calculateStars(9), 1);
  assertEqual(rating.calculateStars(10), 1);
  assertEqual(rating.calculateStars(100), 1);
});

runTest('0步应得三星', () => {
  const rating = new StarRating({ threeStar: 5, twoStar: 8 });
  assertEqual(rating.calculateStars(0), 3);
});

runTest('负数步数应抛出异常', () => {
  const rating = new StarRating({ threeStar: 5, twoStar: 8 });
  assertThrows(() => rating.calculateStars(-1), PuzzleError);
});

runTest('三星描述应正确', () => {
  const rating = new StarRating({ threeStar: 5, twoStar: 8 });
  assertEqual(rating.getStarDescription(3), '完美通关！');
});

runTest('两星描述应正确', () => {
  const rating = new StarRating({ threeStar: 5, twoStar: 8 });
  assertEqual(rating.getStarDescription(2), '很好！');
});

runTest('一星描述应正确', () => {
  const rating = new StarRating({ threeStar: 5, twoStar: 8 });
  assertEqual(rating.getStarDescription(1), '通过了！');
});

runTest('无效星级应返回未完成', () => {
  const rating = new StarRating({ threeStar: 5, twoStar: 8 });
  assertEqual(rating.getStarDescription(0), '未完成');
  assertEqual(rating.getStarDescription(4), '未完成');
  assertEqual(rating.getStarDescription(-1), '未完成');
});

runTest('阈值获取方法应正确', () => {
  const rating = new StarRating({ threeStar: 5, twoStar: 8 });
  assertEqual(rating.getThreeStarThreshold(), 5);
  assertEqual(rating.getTwoStarThreshold(), 8);
});

runTest('三星评分文本应正确格式化', () => {
  const rating = new StarRating({ threeStar: 5, twoStar: 8 });
  assertEqual(rating.getRatingText(3), '★★★ - 完美通关！');
});

runTest('两星评分文本应正确格式化', () => {
  const rating = new StarRating({ threeStar: 5, twoStar: 8 });
  assertEqual(rating.getRatingText(6), '★★☆ - 很好！');
});

runTest('一星评分文本应正确格式化', () => {
  const rating = new StarRating({ threeStar: 5, twoStar: 8 });
  assertEqual(rating.getRatingText(9), '★☆☆ - 通过了！');
});

console.log('\n🎮 GameLogic (关卡状态机) 测试');
console.log('-'.repeat(40));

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

runTest('有效关卡应能正确初始化', () => {
  const level = createTestLevel();
  const game = new GameLogic(level);
  
  assert(game !== undefined, '应创建实例');
  assertEqual(game.getPlayerPosition(), { x: 1, y: 1 });
  assertEqual(game.getMoveCount(), 0);
  assertEqual(game.getState().isComplete, false);
});

runTest('无目标点的关卡应抛出异常', () => {
  const invalidLevel: Level = {
    id: 99,
    name: 'Invalid',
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
  
  assertThrows(() => new GameLogic(invalidLevel), PuzzleError);
});

runTest('向右移动应正确更新位置', () => {
  const game = new GameLogic(createTestLevel());
  const result = game.move(Direction.RIGHT);
  
  assertEqual(result.success, true);
  assertEqual(result.moved, true);
  assertEqual(game.getPlayerPosition(), { x: 2, y: 1 });
  assertEqual(game.getMoveCount(), 1);
});

runTest('向下移动应正确更新位置', () => {
  const game = new GameLogic(createTestLevel());
  const result = game.move(Direction.DOWN);
  
  assertEqual(result.success, true);
  assertEqual(result.moved, true);
  assertEqual(game.getPlayerPosition(), { x: 1, y: 2 });
});

runTest('不能移动到墙壁上', () => {
  const game = new GameLogic(createTestLevel());
  const initialPos = game.getPlayerPosition();
  
  game.move(Direction.DOWN);
  const result = game.move(Direction.RIGHT);
  
  assertEqual(result.success, true);
  assertEqual(result.moved, false);
  assertEqual(game.getPlayerPosition(), { x: 1, y: 2 });
  assertEqual(game.getMoveCount(), 1);
});

runTest('不能移动到边界外', () => {
  const game = new GameLogic(createTestLevel());
  const initialPos = game.getPlayerPosition();
  
  const result1 = game.move(Direction.UP);
  assertEqual(result1.moved, false);
  assertEqual(game.getPlayerPosition(), initialPos);
  
  const result2 = game.move(Direction.LEFT);
  assertEqual(result2.moved, false);
  assertEqual(game.getPlayerPosition(), initialPos);
});

runTest('到达目标点应标记为完成', () => {
  const game = new GameLogic(createTestLevel());
  
  game.move(Direction.DOWN);
  game.move(Direction.DOWN);
  const result = game.move(Direction.RIGHT);
  
  assertEqual(result.isComplete, true);
  assertEqual(game.getState().isComplete, true);
});

runTest('完成后不能再移动', () => {
  const game = new GameLogic(createTestLevel());
  
  game.move(Direction.DOWN);
  game.move(Direction.DOWN);
  game.move(Direction.RIGHT);
  
  const result = game.move(Direction.LEFT);
  assertEqual(result.success, false);
  assertEqual(result.moved, false);
  assertEqual(result.isComplete, true);
});

runTest('移动后应能撤销', () => {
  const game = new GameLogic(createTestLevel());
  const initialPos = game.getPlayerPosition();
  
  game.move(Direction.RIGHT);
  assert(game.getPlayerPosition().x !== initialPos.x, '位置应改变');
  
  const entry = game.undo();
  assert(entry !== null, '撤销应返回记录');
  assertEqual(game.getPlayerPosition(), initialPos);
  assertEqual(game.getMoveCount(), 0);
});

runTest('撤销后历史记录应正确', () => {
  const game = new GameLogic(createTestLevel());
  
  game.move(Direction.RIGHT);
  game.move(Direction.RIGHT);
  
  assertEqual(game.getState().historyCount, 2);
  
  game.undo();
  assertEqual(game.getState().historyCount, 1);
  
  game.undo();
  assertEqual(game.getState().historyCount, 0);
});

runTest('无历史记录时撤销返回 null', () => {
  const game = new GameLogic(createTestLevel());
  const result = game.undo();
  assertEqual(result, null);
});

runTest('完成后不能撤销', () => {
  const game = new GameLogic(createTestLevel());
  
  game.move(Direction.DOWN);
  game.move(Direction.DOWN);
  game.move(Direction.RIGHT);
  
  assertEqual(game.getState().isComplete, true);
  
  const result = game.undo();
  assertEqual(result, null);
});

runTest('canUndo 应正确反映状态', () => {
  const game = new GameLogic(createTestLevel());
  
  assertEqual(game.canUndo(), false);
  
  game.move(Direction.RIGHT);
  assertEqual(game.canUndo(), true);
  
  game.undo();
  assertEqual(game.canUndo(), false);
});

runTest('重置后应回到初始状态', () => {
  const game = new GameLogic(createTestLevel());
  const initialState = game.getState();
  
  game.move(Direction.RIGHT);
  game.move(Direction.DOWN);
  game.move(Direction.RIGHT);
  
  game.reset();
  
  const afterReset = game.getState();
  assertEqual(afterReset.playerPosition, initialState.playerPosition);
  assertEqual(afterReset.moveCount, 0);
  assertEqual(afterReset.isComplete, false);
  assertEqual(afterReset.historyCount, 0);
});

runTest('重置后应能重新开始', () => {
  const game = new GameLogic(createTestLevel());
  
  game.move(Direction.RIGHT);
  game.reset();
  
  const result = game.move(Direction.DOWN);
  assertEqual(result.moved, true);
});

runTest('进入传送门入口应传送到出口', () => {
  const game = new GameLogic(createLevelWithPortal());
  
  game.move(Direction.DOWN);
  const result = game.move(Direction.DOWN);
  
  assertEqual(result.teleported, true);
  assertEqual(game.getPlayerPosition(), { x: 1, y: 4 });
});

runTest('传送步数应只算一次', () => {
  const game = new GameLogic(createLevelWithPortal());
  
  game.move(Direction.DOWN);
  const moveCountBefore = game.getMoveCount();
  game.move(Direction.DOWN);
  
  assertEqual(game.getMoveCount(), moveCountBefore + 1);
});

runTest('应根据步数正确计算星级', () => {
  const game = new GameLogic(createTestLevel());
  
  game.move(Direction.DOWN);
  game.move(Direction.DOWN);
  game.move(Direction.RIGHT);
  
  assertEqual(game.getStars(), 3);
});

runTest('连续移动应正确工作', () => {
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
  
  assertEqual(game.getPlayerPosition(), { x: 3, y: 3 });
  assertEqual(game.getState().isComplete, true);
});

runTest('连续撤销应正确工作', () => {
  const game = new GameLogic(createTestLevel());
  const initialPos = game.getPlayerPosition();
  
  game.move(Direction.RIGHT);
  game.move(Direction.RIGHT);
  game.move(Direction.DOWN);
  
  game.undo();
  game.undo();
  game.undo();
  
  assertEqual(game.getPlayerPosition(), initialPos);
  assertEqual(game.getMoveCount(), 0);
});

console.log('\n' + '='.repeat(60));
console.log('测试总结');
console.log('='.repeat(60));
console.log(`\n总测试数: ${totalTests}`);
console.log(`✅ 通过: ${passedTests}`);
console.log(`❌ 失败: ${failedTests}`);
console.log(`\n通过率: ${((passedTests / totalTests) * 100).toFixed(1)}%`);

if (failedTests > 0) {
  console.log('\n失败的测试:');
  for (const r of results.filter(r => !r.passed)) {
    console.log(`  - ${r.name}`);
    if (r.error) {
      console.log(`    错误: ${r.error}`);
    }
  }
  process.exit(1);
} else {
  console.log('\n🎉 所有测试通过！');
  process.exit(0);
}
