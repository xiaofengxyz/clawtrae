# 报表导出中心 - 故障排查指南

## 目录

- [常见问题](#常见问题)
- [排查步骤](#排查步骤)
- [环境配置检查](#环境配置检查)

---

## 常见问题

### 1. 导出任务一直卡在 PENDING 状态

**可能原因：**
- 队列 worker 未正确初始化
- 数据库连接异常

**排查方法：**
1. 检查开发服务器是否正在运行
2. 查看终端日志，查找是否有错误信息
3. 检查 Prisma 是否正确连接数据库

### 2. 导出任务显示 FAILED

**可能原因：**
- 处理超时
- 存储系统异常
- 数据库更新失败

**排查方法：**
1. 查看任务详情中的 `errorMessage` 字段
2. 检查 `EXPORT_TIMEOUT_MS` 配置是否合理
3. 检查本地存储目录权限

### 3. 下载文件时 404 错误

**可能原因：**
- 文件已被清理
- 存储路径配置错误

**排查方法：**
1. 检查本地存储目录（默认为 `./exports`）是否存在文件
2. 确认任务的 `fileUrl` 字段是否正确

---

## 排查步骤

### 第一步：运行验证脚本

先运行快速验证脚本，检查系统整体运行状态：

```bash
# 确保开发服务器正在运行（另一个终端）
npm run dev

# 运行验证脚本
npm run verify-export
```

### 第二步：检查数据库状态

使用 Prisma Studio 查看数据库中的任务状态：

```bash
npx prisma studio
```

访问 http://localhost:5555，查看 `ExportTask` 表中的记录。

### 第三步：查看日志

开发服务器的终端输出是重要的排查信息来源。注意查看：
- 队列处理相关的日志
- 数据库操作相关的错误
- 文件存储相关的信息

---

## 环境配置检查

### 必要的环境变量

确保 `.env` 文件包含以下配置（参考 `.env.example`）：

| 变量 | 必填 | 说明 | 默认值 |
|------|------|------|--------|
| `DATABASE_URL` | 是 | 数据库连接字符串 | - |
| `QUEUE_MODE` | 否 | 队列模式 | `mock` |
| `OBJECT_STORAGE_MODE` | 否 | 存储模式 | `local` |
| `LOCAL_STORAGE_PATH` | 否 | 本地存储路径 | `./exports` |
| `EXPORT_TIMEOUT_MS` | 否 | 导出超时时间(ms) | `300000` |

### 检查配置加载

可以在开发环境中临时添加调试代码，检查环境变量是否正确加载：

```typescript
console.log('Queue mode:', process.env.QUEUE_MODE);
console.log('Storage mode:', process.env.OBJECT_STORAGE_MODE);
```

---

## 清理和重置

如果以上方法都无法解决问题，可以尝试清理并重置：

```bash
# 清理构建缓存
rm -rf .next

# 清理导出文件（可选）
rm -rf exports

# 重置数据库（谨慎操作）
# npx prisma migrate reset

# 重启开发服务器
npm run dev
```
