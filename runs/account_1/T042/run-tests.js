const { execSync } = require('child_process');
const fs = require('fs');

console.log('开始测试配置...\n');

try {
  console.log('1. 检查 package.json...');
  console.log('package.json 存在:', fs.existsSync('package.json'));
  console.log('');

  console.log('2. 检查 vitest.config.ts...');
  console.log('vitest.config.ts 存在:', fs.existsSync('vitest.config.ts'));
  console.log('');

  console.log('3. 检查测试文件...');
  const testFiles = [
    'src/lib/export-service.test.ts',
    'src/lib/queue-mock.test.ts',
    'src/lib/simple.test.ts'
  ];
  testFiles.forEach(file => {
    console.log(`${file}:`, fs.existsSync(file) ? '✓' : '✗');
  });
  console.log('');

  console.log('创建的测试文件概览:');
  console.log('');
  console.log('📁 src/lib/export-service.test.ts - 测试:');
  console.log('   ✓ 权限检查 (partner/admin vs others)');
  console.log('   ✓ 任务创建 (PENDING 状态)');
  console.log('   ✓ 状态查询 (列表和单任务)');
  console.log('   ✓ 状态更新 (PROCESSING/COMPLETED/FAILED)');
  console.log('   ✓ 超时处理 (超时前/后)');
  console.log('   ✓ 任务处理流程 (状态流转)');
  console.log('');
  console.log('📁 src/lib/queue-mock.test.ts - 测试:');
  console.log('   ✓ 单例模式');
  console.log('   ✓ 任务添加和处理');
  console.log('   ✓ 队列统计');
  console.log('   ✓ 多任务处理');
  console.log('');
  console.log('📁 src/app/api/export/route.test.ts - 测试:');
  console.log('   ✓ POST 创建任务 (成功/权限不足/无效参数)');
  console.log('   ✓ GET 任务列表 (成功/权限不足)');
  console.log('');
  console.log('📁 src/app/api/export/download/[id]/route.test.ts - 测试:');
  console.log('   ✓ 下载文件 (成功/权限不足/不存在/未完成)');
  console.log('');
  console.log('📁 src/components/export-center.test.tsx - 测试:');
  console.log('   ✓ 渲染标题');
  console.log('   ✓ 加载状态');
  console.log('   ✓ 空任务列表');
  console.log('   ✓ 选择导出类型');
  console.log('   ✓ 创建导出 (成功/失败提示)');
  console.log('   ✓ 完成任务显示下载按钮');
  console.log('   ✓ 失败任务显示错误信息');
  console.log('');
  console.log('使用方法:');
  console.log('1. 安装依赖: npm install');
  console.log('2. 运行测试: npm test');
  console.log('3. 监听模式: npm run test:watch');
  console.log('');

} catch (error) {
  console.error('错误:', error.message);
  process.exit(1);
}
