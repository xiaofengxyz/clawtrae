import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { EmptyState } from './EmptyState';

describe('EmptyState', () => {
  it('应该显示传入的 label', () => {
    render(<EmptyState label="暂无数据" />);
    expect(screen.getByRole('status')).toHaveTextContent('暂无数据');
  });

  it('应该有正确的 role 属性', () => {
    render(<EmptyState label="测试空状态" />);
    expect(screen.getByRole('status')).toBeInTheDocument();
  });
});
