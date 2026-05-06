import { describe, it, expect } from 'vitest';

describe('简单测试', () => {
  it('1 + 1 应该等于 2', () => {
    expect(1 + 1).toBe(2);
  });

  it('字符串比较应该正常工作', () => {
    expect('hello').toBe('hello');
  });
});
