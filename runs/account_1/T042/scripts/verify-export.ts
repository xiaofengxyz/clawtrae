#!/usr/bin/env node

const BASE_URL = process.env.BASE_URL || 'http://localhost:3000';

async function main() {
  console.log('🔍 开始验证报表导出功能...\n');

  try {
    console.log('1️⃣ 创建导出任务...');
    const createRes = await fetch(`${BASE_URL}/api/export`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        type: 'BILLING',
        filters: { dateFrom: '2024-01-01', dateTo: '2024-12-31' },
      }),
    });

    if (!createRes.ok) {
      throw new Error(`创建任务失败: ${createRes.status}`);
    }

    const { task } = await createRes.json();
    console.log(`✅ 创建成功，任务 ID: ${task.id}\n`);

    console.log('2️⃣ 检查任务状态...');
    let status = task.status;
    let attempts = 0;
    const maxAttempts = 20;

    while (status !== 'COMPLETED' && status !== 'FAILED' && attempts < maxAttempts) {
      await new Promise((resolve) => setTimeout(resolve, 1000));
      const checkRes = await fetch(`${BASE_URL}/api/export/${task.id}`);
      const { task: updatedTask } = await checkRes.json();
      status = updatedTask.status;
      console.log(`⏳ 当前状态: ${status} (${attempts + 1}/${maxAttempts})`);
      attempts++;
    }

    if (status === 'FAILED') {
      throw new Error('任务失败');
    }

    if (status !== 'COMPLETED') {
      throw new Error('任务超时未完成');
    }

    console.log('\n✅ 任务已完成！\n');

    console.log('3️⃣ 获取任务列表...');
    const listRes = await fetch(`${BASE_URL}/api/export`);
    const { tasks } = await listRes.json();
    console.log(`✅ 共找到 ${tasks.length} 个任务\n`);

    console.log('🎉 验证完成！所有功能正常工作。');
  } catch (error) {
    console.error('\n❌ 验证失败:', error);
    process.exit(1);
  }
}

main();
