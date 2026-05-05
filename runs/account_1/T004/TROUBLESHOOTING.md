# 工程化验收指南

## 本地运行脚本

### 开发环境
```bash
# 安装依赖
npm install

# 启动开发服务器（端口 3000）
npm run dev
```

### 构建生产版本
```bash
# 构建生产版本
npm run build

# 预览生产构建
npm run preview
```

## 测试命令

### 运行所有测试
```bash
# 开发模式（watch 模式）
npm test

# 一次性运行所有测试
npm run test:run

# 运行测试并生成覆盖率报告
npm run test:coverage

# 启动可视化测试 UI
npm run test:ui
```

### 测试文件位置
- `src/state/useDashboardStore.drag-rollback.test.ts` - 拖拽回滚测试
- `src/state/useDashboardStore.wip-limit.test.ts` - WIP 限制测试
- `src/state/useDashboardStore.filter-persistence.test.ts` - 筛选持久化测试

### Mock 数据位置
- `src/test/mocks.ts` - 测试用 Mock 数据
- `src/test/setup.ts` - 测试环境初始化（包含 localStorage Mock）

## 核心功能测试覆盖

### 1. 拖拽回滚机制 (drag-rollback)
**测试用例：**
- 正常情况下 moveTask 应该成功移动任务
- 当 localStorage 保存失败时应该回滚任务移动
- 无效的泳道 ID 应该抛出错误
- 无效的任务 ID 应该抛出错误
- 正常情况下 reorderTask 应该成功重新排序任务
- 当 localStorage 保存失败时应该回滚任务排序
- 相同位置的排序应该不执行任何操作

**实现要点：**
- 在 `moveTask` 和 `reorderTask` 中保存操作前的状态快照
- 使用 try-catch 包裹存储操作
- 捕获错误后恢复到之前的状态
- 最后抛出错误以便调用者处理

### 2. WIP 限制 (wip-limit)
**测试用例：**
- 移动任务到已达到 WIP 限制的泳道应该失败
- 在同一泳道内移动任务不应该受 WIP 限制影响
- 移动任务到未达 WIP 限制的泳道应该成功
- 添加任务到已达到 WIP 限制的泳道应该失败
- 添加任务到未达 WIP 限制的泳道应该成功
- WIP 限制为 0 时不允许添加任务
- WIP 限制应该只影响跨泳道移动

**实现要点：**
- 在 `moveTask` 和 `addTask` 开始时检查目标泳道的 WIP 限制
- 仅在跨泳道移动时检查 WIP 限制
- 同一泳道内的重新排序不受限制
- 超出限制时抛出明确的错误信息

### 3. 筛选持久化 (filter-persistence)
**测试用例：**
- 设置筛选条件后应该保存到 localStorage
- 部分更新筛选条件应该合并现有值
- 设置 dateRange 应该正确保存和读取
- 重置筛选条件后应该保存默认值到 localStorage
- 初始化时应该从 localStorage 加载筛选条件
- 无效的存储数据应该使用默认值
- 空的存储数据应该使用默认值
- 无效的优先级类型应该被过滤
- 无效的日期范围应该被忽略
- saveData 应该保存当前筛选条件

**实现要点：**
- 使用 `setFilters` 时合并现有筛选条件
- 存储时自动转换日期对象为 ISO 字符串
- 加载时验证数据类型，无效值使用默认值
- 使用 `mergeFilterCriteria` 函数进行安全合并

## 失败排查指南

### 测试失败常见原因

#### 1. 依赖未安装
**症状：**
```
Error: Cannot find module 'vitest'
```

**解决方案：**
```bash
npm install
```

#### 2. localStorage 未正确 Mock
**症状：**
- 测试中 localStorage 操作报错
- 状态持久化测试失败

**解决方案：**
- 确保 `src/test/setup.ts` 已正确配置
- 检查 `vitest.config.ts` 中的 `setupFiles` 配置

#### 3. Zustand 状态未正确重置
**症状：**
- 测试之间状态污染
- 第二个测试依赖第一个测试的状态

**解决方案：**
在每个测试的 `beforeEach` 中重置状态：
```typescript
beforeEach(() => {
  useDashboardStore.setState({
    swimlanes: {},
    tasks: {},
    filters: { ...defaultFilterCriteria },
    selectedTaskId: null,
    loading: false,
    error: null,
  });
  localStorage.clear();
});
```

#### 4. 类型错误
**症状：**
- TypeScript 编译错误
- 测试运行时类型不匹配

**解决方案：**
- 检查 mock 数据的类型定义
- 确保测试文件使用正确的类型导入
- 运行 TypeScript 检查：`npx tsc --noEmit`

### 运行时错误排查

#### 1. 拖拽操作失败
**可能原因：**
- WIP 限制超出
- 任务或泳道 ID 无效
- localStorage 保存失败（会触发回滚）

**调试方法：**
- 检查控制台错误信息
- 确认目标泳道的 WIP 限制
- 查看 `useDashboardStore.getState()` 的当前状态

#### 2. 筛选条件未持久化
**可能原因：**
- localStorage 被禁用
- 存储配额已满
- 数据类型不匹配

**调试方法：**
- 检查浏览器开发者工具的 Application > Local Storage
- 确认 `dashboard_filters` 键是否存在
- 验证存储的 JSON 格式是否正确

#### 3. WIP 限制未生效
**可能原因：**
- 泳道的 wipLimit 属性未正确设置
- 同一泳道内的移动不会触发 WIP 检查
- 添加任务时使用了错误的 swimlaneId

**调试方法：**
- 检查 `swimlanes[swimlaneId].wipLimit` 的值
- 确认是否为跨泳道移动
- 验证任务的 swimlaneId 属性

### 性能问题排查

#### 1. 测试运行缓慢
**可能原因：**
- 测试文件过多
- 每个测试都重新创建大量数据

**优化建议：**
- 使用 `describe.only` 或 `test.only` 聚焦单个测试
- 考虑在 `beforeAll` 中创建共享数据
- 使用 `vitest` 的分片功能并行运行测试

#### 2. 内存泄漏
**可能原因：**
- Zustand 状态未正确清理
- 事件监听器未移除

**解决方案：**
- 在 `afterEach` 中清理状态
- 使用 `vi.restoreAllMocks()` 恢复所有 mock

## 常用调试技巧

### 1. 查看当前 Store 状态
```typescript
const state = useDashboardStore.getState();
console.log('Swimlanes:', state.swimlanes);
console.log('Tasks:', state.tasks);
console.log('Filters:', state.filters);
```

### 2. 检查 localStorage 内容
```typescript
console.log('LocalStorage keys:', Object.keys(localStorage));
console.log('Filters:', localStorage.getItem('dashboard_filters'));
console.log('Swimlanes:', localStorage.getItem('dashboard_swimlanes'));
console.log('Tasks:', localStorage.getItem('dashboard_tasks'));
```

### 3. 模拟存储失败
```typescript
const originalSetItem = localStorage.setItem;
localStorage.setItem = vi.fn().mockImplementation((key) => {
  if (key === STORAGE_KEYS.SWIMLANES) {
    throw new Error('Storage quota exceeded');
  }
  originalSetItem.call(localStorage, key, '');
});
```

### 4. 运行特定测试文件
```bash
# 只运行拖拽回滚测试
npm run test:run -- src/state/useDashboardStore.drag-rollback.test.ts

# 只运行包含特定模式的测试
npm run test:run -- -t "WIP 限制"
```

## CI/CD 集成建议

### GitHub Actions 示例
```yaml
name: Test
on: [push, pull_request]
jobs:
  test:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: '20'
      - run: npm ci
      - run: npm run test:run
      - run: npm run test:coverage
```

## 版本要求

- Node.js: >= 18.0.0
- npm: >= 9.0.0
- Vite: latest
- Vitest: latest
- React: latest

## 快速检查表

### 开发环境
- [ ] `npm install` 成功运行
- [ ] `npm run dev` 启动开发服务器
- [ ] 浏览器访问 http://localhost:3000

### 测试环境
- [ ] `npm run test:run` 所有测试通过
- [ ] `npm run test:coverage` 生成覆盖率报告
- [ ] 三个核心测试套件全部通过

### 构建环境
- [ ] `npm run build` 成功构建
- [ ] `npm run preview` 正常预览
