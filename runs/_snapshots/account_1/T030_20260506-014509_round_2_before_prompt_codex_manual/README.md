# MeridianOps Admin Web

## 技术栈

- React 18 + TypeScript
- Vite (构建工具)
- TanStack Query (数据获取)
- Zustand (状态管理)
- Vitest (测试框架)
- Testing Library (组件测试)

## 业务对象

- 调度单
- 库存异常
- 仓配任务
- 权限与审计事件
- **实时事件面板**（新增）：延迟订单、库存预警、客服升级

## 快速开始

### 安装依赖

```bash
npm install
```

### 环境变量配置

复制 `.env.example` 为 `.env` 并根据实际情况修改：

```bash
cp .env.example .env
```

**环境变量说明**：

| 变量名 | 说明 | 示例值 |
|--------|------|--------|
| EVENT_SERVICE_URL | 事件服务 WebSocket 地址 | ws://localhost:8080 |
| EVENT_SERVICE_API_KEY | 事件服务 API 密钥 | your-api-key-here |
| EVENT_MOCK_ENABLED | 是否启用 Mock 模式 | true |
| EVENT_PANEL_REFRESH_INTERVAL_MS | 实时刷新间隔（毫秒） | 5000 |
| EVENT_PANEL_MAX_EVENTS | 最大事件数 | 100 |
| DELAYED_ORDER_THRESHOLD_MINUTES | 延迟订单阈值（分钟） | 30 |
| INVENTORY_ALERT_THRESHOLD | 库存预警阈值 | 10 |
| CS_ESCALATION_PRIORITY_LEVEL | 客服升级优先级 | high |

> **注意**：生产环境请将 `EVENT_MOCK_ENABLED` 设置为 `false`，并配置真实的事件服务地址。

### 开发模式

```bash
npm run dev
```

应用将在 `http://localhost:3000` 启动。

### 类型检查

```bash
npm run typecheck
```

运行 TypeScript 类型检查，确保代码类型安全。

### 构建生产版本

```bash
npm run build
```

构建产物将输出到 `dist` 目录。

### 预览生产版本

```bash
npm run preview
```

预览 `dist` 目录中的构建产物。

## 测试

### 运行所有测试

```bash
npm run test
```

### 运行测试并生成覆盖率报告

```bash
npm run test:coverage
```

覆盖率报告将生成在 `coverage` 目录中。

### 使用可视化测试 UI

```bash
npm run test:ui
```

## 实时事件面板

### 事件类型

系统支持三种实时事件类型：

1. **DELAYED_ORDER（延迟订单）**
   - 订单 ID、订单号、客户名称
   - 预期送达时间、实际送达时间、延迟分钟数
   - 延迟原因、仓库信息、商品列表

2. **INVENTORY_ALERT（库存预警）**
   - SKU、商品名称、仓库信息
   - 当前库存、阈值、补货点、补货数量
   - 供应商信息、上次补货日期、下次预期送达

3. **CS_ESCALATION（客服升级）**
   - 工单 ID、工单号、客户信息
   - 主题、描述、升级原因
   - 初始客服、分配团队、响应截止时间

### 事件状态

- `active`（活跃）：新事件，尚未处理
- `acknowledged`（已确认）：已被查看，但未解决
- `resolved`（已解决）：问题已处理完毕
- `dismissed`（已忽略）：事件被标记为无需处理

### 事件优先级

- `low`（低）
- `medium`（中）
- `high`（高）
- `critical`（紧急）

### Mock 服务

开发环境默认使用 Mock 事件服务，自动生成模拟数据。

**使用方式**：

```typescript
import { useOpsStore } from './state/useOpsStore';

// 启动事件服务
const startEventService = useOpsStore((state) => state.startEventService);
startEventService(5000); // 每5秒刷新一次

// 获取事件列表
const events = useOpsStore((state) => state.events);

// 获取事件统计
const stats = useOpsStore((state) => state.eventStats);

// 确认事件
const acknowledgeEvent = useOpsStore((state) => state.acknowledgeEvent);
acknowledgeEvent('event-id-123', 'current-user-id');

// 解决事件
const resolveEvent = useOpsStore((state) => state.resolveEvent);
resolveEvent('event-id-123', 'current-user-id');

// 忽略事件
const dismissEvent = useOpsStore((state) => state.dismissEvent);
dismissEvent('event-id-123', 'current-user-id');

// 停止事件服务
const stopEventService = useOpsStore((state) => state.stopEventService);
stopEventService();
```

### 事件过滤

可以通过以下条件过滤事件：

```typescript
import { EventFilter, EventType, EventPriority, EventStatus } from './types/events';

const filter: EventFilter = {
  types: [EventType.DELAYED_ORDER, EventType.INVENTORY_ALERT],
  priorities: [EventPriority.HIGH, EventPriority.CRITICAL],
  statuses: [EventStatus.ACTIVE, EventStatus.ACKNOWLEDGED],
  startDate: new Date(Date.now() - 24 * 60 * 60 * 1000), // 过去24小时
  endDate: new Date(),
  searchTerm: '张三', // 搜索关键词
};
```

## 项目结构

```
.
├── src/
│   ├── api/                # API 客户端
│   │   └── client.ts
│   ├── components/         # React 组件
│   │   └── EmptyState.tsx
│   ├── mocks/              # Mock 数据服务
│   │   └── eventMock.ts    # 事件 Mock 服务
│   ├── state/              # 状态管理
│   │   └── useOpsStore.ts  # Zustand Store
│   ├── types/              # TypeScript 类型定义
│   │   └── events.ts       # 事件类型定义
│   ├── App.tsx             # 根组件
│   └── main.tsx            # 应用入口
├── tests/                  # 测试文件
│   ├── setup.ts            # 测试初始化
│   └── eventMock.test.ts   # Mock 服务测试
├── .env.example            # 环境变量示例
├── .gitignore              # Git 忽略配置
├── index.html              # HTML 入口
├── package.json            # 项目配置
├── tsconfig.json           # TypeScript 配置
├── tsconfig.node.json      # Node TypeScript 配置
├── vite.config.ts          # Vite 配置
├── vitest.config.ts        # Vitest 配置
└── README.md               # 项目说明
```

## 失败排查指南

### 1. 依赖安装问题

**现象**：`npm install` 失败

**排查步骤**：

1. 检查 Node.js 版本
   ```bash
   node --version
   ```
   确保使用 Node.js 18 或更高版本。

2. 清除 npm 缓存
   ```bash
   npm cache clean --force
   ```

3. 删除 `node_modules` 并重新安装
   ```bash
   rm -rf node_modules package-lock.json
   npm install
   ```

4. 检查网络连接
   - 确认可以访问 npm 官方仓库
   - 考虑使用国内镜像：
     ```bash
     npm config set registry https://registry.npmmirror.com
     ```

### 2. 类型检查失败

**现象**：`npm run typecheck` 报错

**排查步骤**：

1. 确认 TypeScript 版本匹配
   ```bash
   npx tsc --version
   ```

2. 检查 `tsconfig.json` 配置
   - 确保 `include` 字段包含所有源文件
   - 检查 `paths` 别名配置是否正确

3. 检查类型定义
   - 确保所有导入的模块都有对应的类型定义
   - 对于没有类型的第三方库，可能需要安装 `@types/xxx`

4. 常见错误及解决方案：

   | 错误信息 | 解决方案 |
   |----------|----------|
   | `Cannot find module '@/...'` | 检查 `tsconfig.json` 中的 `paths` 配置和 `baseUrl` |
   | `Property 'xxx' does not exist on type 'never'` | 检查类型定义是否正确，可能需要类型断言或联合类型 |
   | `Object is possibly 'undefined'` | 使用可选链 `?.` 或添加空值检查 |

### 3. 测试失败

**现象**：`npm run test` 失败

**排查步骤**：

1. 检查测试环境配置
   - 确认 `vitest.config.ts` 中的 `environment` 设置为 `jsdom`
   - 检查 `setupFiles` 是否正确配置

2. 检查 Mock 依赖
   - 确保 `jsdom`、`@testing-library/react`、`@testing-library/jest-dom` 已安装
   - 检查 `tests/setup.ts` 中的全局 Mock 是否正确

3. 常见测试问题：

   **问题 1**：`ReferenceError: localStorage is not defined`
   - 解决方案：检查 `tests/setup.ts` 是否正确 Mock 了 `localStorage`

   **问题 2**：`ReferenceError: ResizeObserver is not defined`
   - 解决方案：检查 `tests/setup.ts` 是否正确 Mock 了 `ResizeObserver`

   **问题 3**：`TypeError: Cannot read properties of null (reading 'useState')`
   - 解决方案：确保测试中使用 `@testing-library/react` 的 `render` 函数，并正确导入 React

   **问题 4**：`Warning: An update to Component inside a test was not wrapped in act(...)`
   - 解决方案：使用 `@testing-library/react` 的 `act` 或 `waitFor` 包装异步操作

### 4. Mock 事件服务问题

**现象**：实时事件面板没有数据或数据不更新

**排查步骤**：

1. 检查 Mock 服务状态
   ```typescript
   const isRunning = useOpsStore((state) => state.isEventServiceRunning);
   console.log('Event service running:', isRunning);
   ```

2. 确认服务已启动
   - 检查是否在组件挂载时调用了 `startEventService()`
   - 检查刷新间隔参数是否合理（建议 1000ms 以上）

3. 检查事件状态
   ```typescript
   const events = useOpsStore((state) => state.events);
   console.log('Events count:', events.length);
   ```

4. 常见问题：

   **问题 1**：事件列表为空
   - 解决方案：
     1. 确认 `MockEventService` 已初始化
     2. 检查初始事件数量参数（默认为 20）
     3. 确认没有应用过于严格的过滤器

   **问题 2**：事件状态更新不生效
   - 解决方案：
     1. 检查事件 ID 是否正确
     2. 确认事件状态转换合法（例如：已忽略的事件不能被解决）
     3. 检查状态流转：active → acknowledged → resolved 或 active → dismissed

   **问题 3**：事件统计数据不准确
   - 解决方案：
     1. 确认 `calculateStats` 函数被正确调用
     2. 检查日期范围计算逻辑
     3. 确认所有事件都被正确计入统计

### 5. 环境变量问题

**现象**：配置不生效或使用默认值

**排查步骤**：

1. 确认 `.env` 文件存在且在项目根目录
   ```bash
   ls -la .env
   ```

2. 检查环境变量格式
   - 确保没有使用引号包裹值
   - 确保变量名与代码中使用的一致

3. 验证变量值
   ```typescript
   console.log('EVENT_MOCK_ENABLED:', import.meta.env.VITE_EVENT_MOCK_ENABLED);
   ```

   > **注意**：Vite 中环境变量需要以 `VITE_` 前缀才能在客户端代码中访问。如果需要使用原始变量名，请检查 `vite.config.ts` 中的环境变量配置。

4. 重启开发服务器
   - 环境变量修改后需要重启 Vite 才能生效
   ```bash
   npm run dev
   ```

### 6. 构建失败

**现象**：`npm run build` 失败

**排查步骤**：

1. 先运行类型检查
   ```bash
   npm run typecheck
   ```

2. 检查构建配置
   - 确认 `vite.config.ts` 配置正确
   - 检查 `base` 路径配置（如果部署到子目录）

3. 清理缓存重新构建
   ```bash
   rm -rf dist node_modules/.vite
   npm run build
   ```

4. 检查依赖兼容性
   - 确保所有依赖都支持 ESM 格式
   - 检查 `package.json` 中的 `type: "module"` 配置

### 7. 开发服务器问题

**现象**：`npm run dev` 无法启动或页面空白

**排查步骤**：

1. 检查端口占用
   ```bash
   netstat -ano | findstr :3000
   ```
   如果端口被占用，可以在 `vite.config.ts` 中修改端口：
   ```typescript
   server: {
     port: 3001, // 修改为其他端口
   }
   ```

2. 检查控制台错误
   - 打开浏览器开发者工具，查看 Console 面板
   - 检查 Network 面板，确认所有资源加载成功

3. 清除 Vite 缓存
   ```bash
   rm -rf node_modules/.vite
   npm run dev
   ```

4. 常见页面空白原因：
   - 根元素不存在：确认 `index.html` 中有 `<div id="root"></div>`
   - React 渲染错误：检查 `main.tsx` 中的渲染逻辑
   - 路由配置错误：如果使用了路由库，检查路由配置

## 调试技巧

### 1. 启用 React DevTools

确保安装了 React DevTools 浏览器扩展，在开发模式下可以：
- 检查组件树
- 查看 props 和 state
- 追踪组件更新
- 分析性能问题

### 2. Zustand DevTools

Zustand 支持 Redux DevTools：

```typescript
// 在 state/useOpsStore.ts 中
import { devtools } from 'zustand/middleware';

export const useOpsStore = create<State>()(
  devtools(
    (set, get) => ({
      // ... 状态定义
    }),
    { name: 'OpsStore' }
  )
);
```

然后打开 Redux DevTools 扩展查看状态变化。

### 3. 事件服务日志

在开发环境中添加日志帮助调试：

```typescript
// 在 mocks/eventMock.ts 中
class MockEventService {
  // ...
  
  private addNewEvent(): void {
    const newEvent = generateMockEvent();
    console.log('[MockEventService] New event:', newEvent.type, newEvent.id);
    this.events.unshift(newEvent);
  }
  
  // ...
}
```

## 常见问题速查

| 问题 | 可能原因 | 解决方案 |
|------|----------|----------|
| 类型检查报错 `Cannot find module` | 路径别名未配置 | 检查 `tsconfig.json` 的 `paths` 和 `baseUrl` |
| 测试报错 `localStorage is not defined` | 测试环境未 Mock | 检查 `tests/setup.ts` 配置 |
| 事件不更新 | 服务未启动 | 确认调用了 `startEventService()` |
| 构建失败 `Module not found` | 依赖缺失或路径错误 | 运行 `npm install` 并检查导入路径 |
| 页面空白 | React 渲染错误 | 检查浏览器控制台错误信息 |
| 环境变量不生效 | Vite 未重启 | 修改 `.env` 后重启开发服务器 |

## 联系与支持

如遇到本指南未覆盖的问题，请：
1. 检查 `package.json` 中的依赖版本是否与文档一致
2. 查看 GitHub Issues（如有）
3. 搜索相关错误信息
4. 检查 Node.js 和 npm 版本兼容性
