# 仓库库存管理后台

技术栈：Vue 3 + Vite + Pinia + TypeScript + Vitest

业务对象：库存批次、调拨单、盘点任务

## 快速开始

### 环境要求

- Node.js >= 18.0.0
- npm >= 9.0.0 或 pnpm >= 8.0.0

### 安装依赖

```bash
npm install
```

### 本地运行

```bash
npm run dev
```

应用将在 `http://localhost:3000` 启动，浏览器会自动打开。

### 构建生产版本

```bash
npm run build
```

构建产物将输出到 `dist` 目录。

### 预览生产构建

```bash
npm run preview
```

## 测试命令

### 运行测试（监听模式）

```bash
npm run test
```

### 运行测试（单次执行）

```bash
npm run test:run
```

### 运行测试并生成覆盖率报告

```bash
npm run test:coverage
```

覆盖率报告将输出到 `coverage` 目录，可以通过浏览器打开 `coverage/index.html` 查看详细报告。

### 运行测试 UI

```bash
npm run test:ui
```

将在浏览器中打开 Vitest UI 界面，可以交互式地运行和调试测试。

### 类型检查

```bash
npm run typecheck
```

## 项目结构

```
T014/
├── src/
│   ├── api/
│   │   └── client.ts          # API 客户端
│   ├── mocks/
│   │   └── inventoryMock.ts   # Mock 数据生成器
│   ├── stores/
│   │   └── inventory.ts       # Pinia 状态管理
│   ├── App.vue                 # 根组件
│   ├── main.ts                 # 应用入口
│   └── setupTests.ts           # 测试环境配置
├── tests/
│   ├── store/
│   │   └── inventory.spec.ts   # Store 测试
│   ├── utils/
│   │   └── testHelpers.ts      # 测试辅助函数
│   └── App.spec.ts             # 组件测试
├── index.html                   # HTML 入口
├── package.json
├── tsconfig.json
├── tsconfig.node.json
├── vite.config.ts
└── vitest.config.ts
```

## 核心功能

### 1. 表格状态管理

- **分页功能**：支持页码切换、每页数量调整
- **加载状态**：数据加载时显示加载状态
- **空状态**：无数据时显示空状态提示
- **响应式布局**：适配不同屏幕尺寸

### 2. 跨页选择功能

- **持久化选择**：使用 `Set` 数据结构存储选中项 ID，跨页切换时保持选择状态
- **全选/取消全选**：支持当前页全选和取消全选
- **部分选中状态**：当前页部分选中时，表头复选框显示 indeterminate 状态
- **选择计数**：实时显示总选中数量和当前页选中数量

### 3. 筛选功能

- **多条件筛选**：支持产品名称、仓库、状态三个筛选条件
- **组合筛选**：多个筛选条件可以组合使用
- **筛选重置**：一键重置所有筛选条件
- **筛选后处理**：应用筛选时自动重置到第一页并清空选择状态

### 4. 草稿恢复（选择状态持久化）

- **分页保持**：切换页码时，已选择的项保持选中状态
- **重新获取保持**：重新获取数据时，已选择的项保持选中状态
- **跨页显示**：返回之前页面时，正确显示该页已选中的项

## 测试覆盖范围

### Store 测试 (`tests/store/inventory.spec.ts`)

#### 表格状态测试
- 初始状态验证
- 数据获取功能
- 分页切换功能
- 页码切换时选择状态保持
- 每页数量切换功能

#### 筛选功能测试
- 产品名称筛选
- 仓库筛选
- 状态筛选
- 筛选后状态重置
- 多条件组合筛选

#### 跨页选择功能测试
- 单个选择切换
- 跨页选择功能
- 当前页选中数量计算
- 当前页全选/取消全选
- 部分选中状态（indeterminate）
- 跨页总选中数量保持
- 清空所有选择
- 获取选中 ID 列表

#### 草稿恢复测试
- 分页切换时选择状态保持
- 重新获取数据时选择状态保持
- 切换页码时正确显示已选中项
- 筛选后清空选择状态

#### 边界情况测试
- 空列表时全选状态处理
- 无效页码切换处理
- 全选后取消单个的状态显示
- 每页数量变化后的分页计算

### 组件测试 (`tests/App.spec.ts`)

#### 组件渲染测试
- 组件结构渲染
- 加载状态显示
- 数据表格渲染

#### 筛选功能交互测试
- 筛选表单绑定
- 筛选和重置按钮

#### 选择功能交互测试
- 选择信息显示
- 批量提交和清空按钮
- 行复选框
- 表头全选复选框

#### 分页功能交互测试
- 分页信息显示
- 分页控制按钮
- 每页数量选择器
- 首页/上一页按钮禁用状态

#### 表格状态显示测试
- 状态徽章显示
- 操作按钮显示

#### 组件与 Store 集成测试
- 挂载时调用 fetchList
- 正确显示 Store 数据
- 正确显示总记录数

## Mock 数据说明

### 数据结构

```typescript
interface InventoryBatch {
  id: string;           // 唯一标识，格式：batch-1, batch-2...
  batchNo: string;      // 批次号，格式：BATCH-00001
  productName: string;  // 产品名称
  quantity: number;     // 数量
  warehouse: string;    // 仓库
  status: string;       // 状态：在库、调拨中、盘点中
}
```

### 预设数据

- **产品名称**：钢材A、钢材B、铝材C、塑料D、电子元件E、包装材料F
- **仓库**：仓库1、仓库2、仓库3
- **状态**：在库、调拨中、盘点中
- **数据量**：默认生成 50 条测试数据

### Mock 工具函数

- `generateMockData(count: number)`：生成指定数量的 mock 数据
- `createMockPaginatedResponse()`：创建分页响应数据
- `getTestInventoryBatch()`：获取单条测试数据
- `createTestPageData()`：创建测试用分页数据

## 失败排查指南

### 常见问题

#### 1. 依赖安装失败

**问题描述**：`npm install` 时报错

**排查步骤**：
1. 检查 Node.js 版本：`node --version`（需要 >= 18.0.0）
2. 检查 npm 版本：`npm --version`（需要 >= 9.0.0）
3. 清除 npm 缓存：`npm cache clean --force`
4. 删除 `node_modules` 和 `package-lock.json`，重新安装

#### 2. 开发服务器启动失败

**问题描述**：`npm run dev` 时报错

**排查步骤**：
1. 检查端口 3000 是否被占用：`netstat -ano | findstr :3000`
2. 检查依赖是否完整安装：删除 `node_modules` 重新安装
3. 检查 vite.config.ts 配置是否正确
4. 查看控制台详细错误信息

#### 3. 测试运行失败

**问题描述**：`npm run test` 时报错

**排查步骤**：
1. 检查依赖是否完整安装
2. 检查 vitest.config.ts 配置是否正确
3. 检查测试文件路径是否符合配置的 include 模式
4. 查看详细错误信息，定位具体测试用例

#### 4. 类型检查失败

**问题描述**：`npm run typecheck` 时报错

**排查步骤**：
1. 检查 TypeScript 配置文件 tsconfig.json
2. 检查类型定义是否完整
3. 检查导入路径是否正确
4. 查看具体的类型错误信息

#### 5. 跨页选择功能不正常

**问题描述**：切换页码后选择状态丢失

**排查步骤**：
1. 检查 `selectedIds` 是否使用 `Set` 数据结构
2. 检查 `toggleSelection` 方法是否正确操作 Set
3. 检查分页切换时是否调用了 `clearSelection()`
4. 检查 `getSelectedIds()` 方法是否正确返回选中项

#### 6. 筛选功能不正常

**问题描述**：应用筛选后数据没有变化

**排查步骤**：
1. 检查 `applyFilters` 方法是否正确更新 `filters` 状态
2. 检查 `fetchList` 方法是否使用了最新的筛选条件
3. 检查 mock 数据的筛选逻辑是否正确
4. 检查筛选后是否正确更新了 `total` 状态

#### 7. 全选功能不正常

**问题描述**：点击全选复选框后没有正确选中所有项

**排查步骤**：
1. 检查 `toggleCurrentPageSelection` 方法逻辑
2. 检查 `isCurrentPageAllSelected` 计算属性是否正确
3. 检查 `isCurrentPageIndeterminate` 计算属性是否正确
4. 检查列表数据是否为空

### 调试技巧

#### 1. 使用浏览器开发者工具

- 在 `src/stores/inventory.ts` 中添加 `console.log` 调试输出
- 使用 Vue Devtools 查看 Pinia store 状态
- 检查组件的 props 和 state

#### 2. 使用 Vitest 调试

- 使用 `test.only` 只运行特定测试用例
- 使用 `console.log` 在测试中输出调试信息
- 使用 `npm run test:ui` 进行交互式调试

#### 3. 查看覆盖率报告

```bash
npm run test:coverage
```

打开 `coverage/index.html` 查看哪些代码没有被测试覆盖，帮助定位问题。

### 日志查看

- **开发服务器日志**：控制台输出
- **测试日志**：运行 `npm run test` 时的控制台输出
- **构建日志**：运行 `npm run build` 时的控制台输出

## 技术栈说明

### 核心依赖

- **Vue 3**：前端框架，使用 Composition API
- **Vite**：构建工具，快速开发和构建
- **Pinia**：Vue 3 官方状态管理
- **TypeScript**：类型安全的 JavaScript
- **Vitest**：基于 Vite 的测试框架
- **Vue Test Utils**：Vue 组件测试工具库
- **Happy DOM**：用于测试的 DOM 环境

### 为什么选择这些技术？

1. **Vue 3 Composition API**：更灵活的代码组织，更好的 TypeScript 支持
2. **Pinia**：Vue 3 官方推荐的状态管理，更简洁的 API
3. **Vite**：极快的冷启动和热更新
4. **Vitest**：与 Vite 无缝集成，相同的配置，更快的测试运行
5. **TypeScript**：类型安全，更好的开发体验和代码可维护性

## 扩展建议

### 添加更多功能

1. **本地存储草稿**：使用 `localStorage` 持久化选择状态，刷新页面后恢复
2. **路由集成**：添加 Vue Router，支持多页面应用
3. **API 集成**：替换 mock 数据为真实的后端 API
4. **表单验证**：添加更完善的表单验证
5. **权限控制**：基于角色的权限控制

### 测试扩展

1. **E2E 测试**：添加 Playwright 或 Cypress 进行端到端测试
2. **性能测试**：添加性能基准测试
3. **可视化测试**：添加组件截图对比测试

### 工程化增强

1. **ESLint 配置**：完善代码规范检查
2. **Prettier**：添加代码格式化
3. **Husky**：添加 Git hooks
4. **CI/CD**：配置 GitHub Actions 或其他 CI/CD 工具

## 许可证

MIT License
