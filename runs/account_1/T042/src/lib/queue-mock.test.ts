import { describe, it, expect, vi, beforeEach } from 'vitest';
import { mockQueue } from './queue-mock';

describe('queue-mock', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  it('应是单例模式', () => {
    const instance1 = mockQueue;
    const instance2 = mockQueue;
    expect(instance1).toBe(instance2);
  });

  it('应能添加任务到队列', async () => {
    const handler = vi.fn().mockResolvedValue(undefined);
    mockQueue.process('export', handler);

    await mockQueue.add('export', { taskId: 'task-1' });
    await vi.runAllTimersAsync();

    expect(handler).toHaveBeenCalled();
  });

  it('应返回队列统计信息', async () => {
    mockQueue.process('export', vi.fn().mockResolvedValue(undefined));
    await mockQueue.add('export', { taskId: 'task-1' });

    const stats = mockQueue.getStats();
    expect(stats).toHaveProperty('pending');
    expect(stats).toHaveProperty('processing');
  });

  it('应处理多个任务', async () => {
    const processedTasks: string[] = [];
    const handler = vi.fn(async (data) => {
      processedTasks.push(data.taskId);
    });
    mockQueue.process('export', handler);

    await mockQueue.add('export', { taskId: 'task-1' });
    await mockQueue.add('export', { taskId: 'task-2' });
    await mockQueue.add('export', { taskId: 'task-3' });
    await vi.runAllTimersAsync();

    expect(handler).toHaveBeenCalledTimes(3);
    expect(processedTasks).toEqual(['task-1', 'task-2', 'task-3']);
  });
});
