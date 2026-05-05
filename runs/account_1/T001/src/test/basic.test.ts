import { describe, it, expect } from 'vitest';

describe('基础测试', () => {
  it('应该能够运行简单的测试', () => {
    expect(1 + 1).toBe(2);
  });

  it('应该能够处理布尔值', () => {
    expect(true).toBe(true);
    expect(false).toBe(false);
  });
});
