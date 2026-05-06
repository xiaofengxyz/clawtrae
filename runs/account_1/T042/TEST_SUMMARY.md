# 测试覆盖概览

## 已创建的测试文件

### 1. `src/lib/export-service.test.ts
**测试内容**
- ✅ 权限检查 (hasExportPermission)
  - partner/admin 角色应有权限
  - 其他角色不应有权限
- ✅ 任务创建
  - 创建 PENDING 状态的导出任务
- ✅ 状态查询
  - 获取用户导出任务列表
  - 根据 ID 获取单任务
- ✅ 状态更新
  - 更新为 PROCESSING
  - 更新为 COMPLETED 并设置文件信息
  - 更新为 FAILED 并设置错误信息
- ✅ 超时处理
  - 超时时抛出错误
  - 超时前完成正常返回
- ✅ 任务处理流程
  - 完整的状态流转 PENDING → PROCESSING → COMPLETED/FAILED

### 2. `src/lib/queue-mock.test.ts
**测试内容**
- ✅ 单例模式验证
- ✅ 任务添加到队列
- ✅ 队列统计信息
- ✅ 多任务顺序处理

### 3. `src/app/api/export/route.test.ts
**测试内容**
- ✅ POST /api/export
  - 成功创建任务 (201)
  - 权限不足 (403)
  - 无效参数 (400)
- ✅ GET /api/export
  - 获取任务列表 (200)
  - 权限不足 (403)

### 4. `src/app/api/export/download/[id]/route.test.ts
**测试内容**
- ✅ GET /api/export/download/[id]
  - 下载完成的文件 (200, text/csv)
  - 权限不足 (403)
  - 任务不存在 (404)
  - 任务未完成 (400)

### 5. `src/components/export-center.test.tsx
**测试内容**
- ✅ 组件渲染
  - 显示导出中心标题
  - 显示加载状态
  - 显示空任务列表
- ✅ 交互功能
  - 选择导出类型
  - 点击创建导出
  - 创建成功/失败提示
- ✅ 任务展示
  - 完成任务显示下载按钮
  - 失败任务显示错误信息

## 配置文件

### `vitest.config.ts
- 配置测试环境为 node (优先测试核心逻辑)
- 配置别名 @ 指向 ./src
- 全局变量启用

### `package.json 更新
- 添加 `test` 和 `test:watch` 脚本
- 添加测试依赖
  - vitest
  - @vitest/ui
  - @testing-library/react
  - @testing-library/jest-dom
  - jsdom
  - @vitejs/plugin-react
  - vite

## 使用方法

```bash
# 安装依赖
npm install

# 运行测试
npm test

# 监听模式运行测试
npm run test:watch
```

## 测试覆盖范围

1. **导出任务状态流** ✓
2. **超时失败处理** ✓
3. **下载权限验证** ✓
4. **队列 mock 测试** ✓
5. **页面反馈交互** ✓
