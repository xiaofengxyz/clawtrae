import { describe, it, expect, beforeEach, vi, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import React from 'react';
import { BatchActions } from '../BatchActions';
import { useDashboardStore } from '../../state/useDashboardStore';
import { differenceApi, ruleApi } from '../../api/client';
import {
  createMockProcessingRule,
  createMockBatchSuccessResult,
  createMockBatchPartialResult,
  createMockBatchFailureResult,
} from '../../test-utils';

vi.mock('../../state/useDashboardStore', () => ({
  useDashboardStore: vi.fn(),
}));

vi.mock('../../api/client', () => ({
  differenceApi: {
    batchUpdateStatus: vi.fn(),
    processByRule: vi.fn(),
  },
  ruleApi: {
    testRule: vi.fn(),
  },
}));

const mockUseDashboardStore = useDashboardStore as unknown as ReturnType<typeof vi.fn>;
const mockBatchUpdateStatus = differenceApi.batchUpdateStatus as ReturnType<typeof vi.fn>;
const mockProcessByRule = differenceApi.processByRule as ReturnType<typeof vi.fn>;
const mockTestRule = ruleApi.testRule as ReturnType<typeof vi.fn>;

const createMockStoreState = (overrides: Partial<ReturnType<typeof useDashboardStore>> = {}) => ({
  selectedItems: ['diff-1', 'diff-2'],
  clearSelection: vi.fn(),
  processingRules: [],
  fetchProcessingRules: vi.fn(),
  isProcessingBatch: false,
  setIsProcessingBatch: vi.fn(),
  batchResult: null,
  detailedBatchResult: null,
  startOptimisticUpdate: vi.fn(),
  confirmOptimisticUpdate: vi.fn(),
  rollbackOptimisticUpdate: vi.fn(),
  applyPartialUpdate: vi.fn(),
  applyBatchUpdate: vi.fn(),
  addToast: vi.fn(),
  isLoadingRules: false,
  rulesError: null,
  ...overrides,
});

describe('BatchActions - 乐观更新回滚', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('没有选中项时不应该渲染', () => {
    mockUseDashboardStore.mockReturnValue(
      createMockStoreState({ selectedItems: [] })
    );

    const { container } = render(<BatchActions />);
    expect(container.firstChild).toBeNull();
  });

  it('应该渲染选中项数量', () => {
    mockUseDashboardStore.mockReturnValue(
      createMockStoreState({ selectedItems: ['diff-1', 'diff-2', 'diff-3'] })
    );

    render(<BatchActions />);
    expect(screen.getByText('3')).toBeInTheDocument();
    expect(screen.getByText('项已选择')).toBeInTheDocument();
  });

  it('应该在开始批量操作时调用 startOptimisticUpdate', async () => {
    const mockStartOptimisticUpdate = vi.fn();
    const mockConfirmOptimisticUpdate = vi.fn();
    
    mockUseDashboardStore.mockReturnValue(
      createMockStoreState({
        selectedItems: ['diff-1', 'diff-2'],
        startOptimisticUpdate: mockStartOptimisticUpdate,
        confirmOptimisticUpdate: mockConfirmOptimisticUpdate,
      })
    );

    mockBatchUpdateStatus.mockResolvedValue(createMockBatchSuccessResult(2));

    render(<BatchActions />);
    
    const statusButton = screen.getByRole('button', { name: /标记状态/ });
    fireEvent.click(statusButton);

    const resolvedButton = screen.getByRole('option', { name: /已解决/ });
    fireEvent.click(resolvedButton);

    await waitFor(() => {
      expect(mockStartOptimisticUpdate).toHaveBeenCalledWith(
        ['diff-1', 'diff-2'],
        'resolved'
      );
    });

    await waitFor(() => {
      expect(mockConfirmOptimisticUpdate).toHaveBeenCalled();
    });
  });

  it('应该在完全失败时调用 rollbackOptimisticUpdate', async () => {
    const mockStartOptimisticUpdate = vi.fn();
    const mockRollbackOptimisticUpdate = vi.fn();
    const mockAddToast = vi.fn();
    
    mockUseDashboardStore.mockReturnValue(
      createMockStoreState({
        selectedItems: ['diff-1', 'diff-2'],
        startOptimisticUpdate: mockStartOptimisticUpdate,
        rollbackOptimisticUpdate: mockRollbackOptimisticUpdate,
        addToast: mockAddToast,
      })
    );

    mockBatchUpdateStatus.mockResolvedValue(
      createMockBatchFailureResult(2, ['diff-1', 'diff-2'])
    );

    render(<BatchActions />);
    
    const statusButton = screen.getByRole('button', { name: /标记状态/ });
    fireEvent.click(statusButton);

    const resolvedButton = screen.getByRole('option', { name: /已解决/ });
    fireEvent.click(resolvedButton);

    await waitFor(() => {
      expect(mockStartOptimisticUpdate).toHaveBeenCalled();
    });

    await waitFor(() => {
      expect(mockRollbackOptimisticUpdate).toHaveBeenCalled();
    });

    await waitFor(() => {
      expect(mockAddToast).toHaveBeenCalledWith(
        expect.objectContaining({
          type: 'error',
          message: expect.stringContaining('全部出错'),
        })
      );
    });
  });

  it('应该在部分成功时调用 applyPartialUpdate', async () => {
    const mockStartOptimisticUpdate = vi.fn();
    const mockApplyPartialUpdate = vi.fn();
    const mockAddToast = vi.fn();
    
    mockUseDashboardStore.mockReturnValue(
      createMockStoreState({
        selectedItems: ['diff-1', 'diff-2', 'diff-3', 'diff-4', 'diff-5'],
        startOptimisticUpdate: mockStartOptimisticUpdate,
        applyPartialUpdate: mockApplyPartialUpdate,
        addToast: mockAddToast,
      })
    );

    mockBatchUpdateStatus.mockResolvedValue(
      createMockBatchPartialResult(3, 2, ['diff-4', 'diff-5'])
    );

    render(<BatchActions />);
    
    const statusButton = screen.getByRole('button', { name: /标记状态/ });
    fireEvent.click(statusButton);

    const ignoredButton = screen.getByRole('option', { name: /已忽略/ });
    fireEvent.click(ignoredButton);

    await waitFor(() => {
      expect(mockStartOptimisticUpdate).toHaveBeenCalled();
    });

    await waitFor(() => {
      expect(mockApplyPartialUpdate).toHaveBeenCalledWith(
        expect.anything(),
        'ignored'
      );
    });

    await waitFor(() => {
      expect(mockAddToast).toHaveBeenCalledWith(
        expect.objectContaining({
          type: 'warning',
          message: expect.stringContaining('部分失败'),
        })
      );
    });
  });

  it('应该在网络错误时回滚', async () => {
    const mockStartOptimisticUpdate = vi.fn();
    const mockRollbackOptimisticUpdate = vi.fn();
    const mockAddToast = vi.fn();
    
    mockUseDashboardStore.mockReturnValue(
      createMockStoreState({
        selectedItems: ['diff-1'],
        startOptimisticUpdate: mockStartOptimisticUpdate,
        rollbackOptimisticUpdate: mockRollbackOptimisticUpdate,
        addToast: mockAddToast,
      })
    );

    mockBatchUpdateStatus.mockRejectedValue(new Error('Network Error'));

    render(<BatchActions />);
    
    const statusButton = screen.getByRole('button', { name: /标记状态/ });
    fireEvent.click(statusButton);

    const resolvedButton = screen.getByRole('option', { name: /已解决/ });
    fireEvent.click(resolvedButton);

    await waitFor(() => {
      expect(mockRollbackOptimisticUpdate).toHaveBeenCalled();
    });

    await waitFor(() => {
      expect(mockAddToast).toHaveBeenCalledWith(
        expect.objectContaining({
          type: 'error',
        })
      );
    });
  });
});

describe('BatchActions - 焦点管理', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('应该按 Escape 键关闭状态下拉菜单', async () => {
    mockUseDashboardStore.mockReturnValue(
      createMockStoreState({ selectedItems: ['diff-1'] })
    );

    render(<BatchActions />);
    
    const statusButton = screen.getByRole('button', { name: /标记状态/ });
    fireEvent.click(statusButton);

    expect(screen.getByRole('listbox')).toBeInTheDocument();

    fireEvent.keyDown(document, { key: 'Escape' });

    await waitFor(() => {
      expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
    });
  });

  it('应该按 Escape 键关闭规则下拉菜单', async () => {
    const mockRule = createMockProcessingRule({
      id: 'rule-1',
      name: '测试规则',
    });

    mockUseDashboardStore.mockReturnValue(
      createMockStoreState({
        selectedItems: ['diff-1'],
        processingRules: [mockRule],
      })
    );

    render(<BatchActions />);
    
    const ruleButton = screen.getByRole('button', { name: /按规则处理/ });
    fireEvent.click(ruleButton);

    expect(screen.getByText('可用处理规则')).toBeInTheDocument();

    fireEvent.keyDown(document, { key: 'Escape' });

    await waitFor(() => {
      expect(screen.queryByText('可用处理规则')).not.toBeInTheDocument();
    });
  });

  it('应该可以用上下箭头在状态选项中导航', async () => {
    mockUseDashboardStore.mockReturnValue(
      createMockStoreState({ selectedItems: ['diff-1'] })
    );

    render(<BatchActions />);
    
    const statusButton = screen.getByRole('button', { name: /标记状态/ });
    fireEvent.click(statusButton);

    const options = screen.getAllByRole('option');
    expect(options.length).toBe(4);

    const firstOption = options[0] as HTMLElement;
    firstOption.focus();

    fireEvent.keyDown(document, { key: 'ArrowDown' });
    fireEvent.keyDown(document, { key: 'ArrowDown' });

    await waitFor(() => {
      expect(document.activeElement).toBe(options[2]);
    });

    fireEvent.keyDown(document, { key: 'ArrowUp' });

    await waitFor(() => {
      expect(document.activeElement).toBe(options[1]);
    });
  });

  it('应该可以用 Enter 键选择状态', async () => {
    const mockStartOptimisticUpdate = vi.fn();
    
    mockUseDashboardStore.mockReturnValue(
      createMockStoreState({
        selectedItems: ['diff-1'],
        startOptimisticUpdate: mockStartOptimisticUpdate,
      })
    );

    mockBatchUpdateStatus.mockResolvedValue(createMockBatchSuccessResult(1));

    render(<BatchActions />);
    
    const statusButton = screen.getByRole('button', { name: /标记状态/ });
    fireEvent.click(statusButton);

    const options = screen.getAllByRole('option');
    const resolvedOption = options[0];
    resolvedOption.focus();

    fireEvent.keyDown(resolvedOption, { key: 'Enter' });

    await waitFor(() => {
      expect(mockStartOptimisticUpdate).toHaveBeenCalledWith(
        ['diff-1'],
        'resolved'
      );
    });
  });

  it('应该可以用空格键选择状态', async () => {
    const mockStartOptimisticUpdate = vi.fn();
    
    mockUseDashboardStore.mockReturnValue(
      createMockStoreState({
        selectedItems: ['diff-1'],
        startOptimisticUpdate: mockStartOptimisticUpdate,
      })
    );

    mockBatchUpdateStatus.mockResolvedValue(createMockBatchSuccessResult(1));

    render(<BatchActions />);
    
    const statusButton = screen.getByRole('button', { name: /标记状态/ });
    fireEvent.click(statusButton);

    const options = screen.getAllByRole('option');
    const ignoredOption = options[1];
    ignoredOption.focus();

    fireEvent.keyDown(ignoredOption, { key: ' ' });

    await waitFor(() => {
      expect(mockStartOptimisticUpdate).toHaveBeenCalledWith(
        ['diff-1'],
        'ignored'
      );
    });
  });

  it('点击外部应该关闭下拉菜单', async () => {
    mockUseDashboardStore.mockReturnValue(
      createMockStoreState({ selectedItems: ['diff-1'] })
    );

    const { container } = render(
      <div>
        <div data-testid="outside">外部元素</div>
        <BatchActions />
      </div>
    );
    
    const statusButton = screen.getByRole('button', { name: /标记状态/ });
    fireEvent.click(statusButton);

    expect(screen.getByRole('listbox')).toBeInTheDocument();

    const outsideElement = screen.getByTestId('outside');
    fireEvent.mouseDown(outsideElement);

    await waitFor(() => {
      expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
    });
  });
});

describe('BatchActions - 批量失败提示', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('应该在成功时显示成功提示', () => {
    const mockAddToast = vi.fn();
    
    mockUseDashboardStore.mockReturnValue(
      createMockStoreState({
        selectedItems: ['diff-1', 'diff-2'],
        addToast: mockAddToast,
        batchResult: createMockBatchSuccessResult(2),
        detailedBatchResult: {
          success: true,
          total: 2,
          processed: 2,
          failed: 0,
          processedIds: ['diff-1', 'diff-2'],
          failedItems: [],
        },
      })
    );

    render(<BatchActions />);
    
    expect(screen.getByText(/成功处理 2 条记录/)).toBeInTheDocument();
  });

  it('应该在失败时显示失败提示', () => {
    const mockAddToast = vi.fn();
    
    mockUseDashboardStore.mockReturnValue(
      createMockStoreState({
        selectedItems: ['diff-1', 'diff-2'],
        addToast: mockAddToast,
        batchResult: createMockBatchFailureResult(2, ['diff-1', 'diff-2']),
        detailedBatchResult: {
          success: false,
          total: 2,
          processed: 0,
          failed: 2,
          processedIds: [],
          failedItems: [
            { itemId: 'diff-1', error: '服务器错误' },
            { itemId: 'diff-2', error: '权限不足' },
          ],
        },
      })
    );

    render(<BatchActions />);
    
    expect(screen.getByText(/处理完成: 0 条成功, 2 条失败/)).toBeInTheDocument();
  });

  it('应该在失败时显示错误详情按钮', () => {
    mockUseDashboardStore.mockReturnValue(
      createMockStoreState({
        selectedItems: ['diff-1'],
        batchResult: createMockBatchFailureResult(1, ['diff-1']),
        detailedBatchResult: {
          success: false,
          total: 1,
          processed: 0,
          failed: 1,
          processedIds: [],
          failedItems: [
            { itemId: 'diff-1', error: '测试错误' },
          ],
        },
      })
    );

    render(<BatchActions />);
    
    const detailButton = screen.getByText('查看详情');
    expect(detailButton).toBeInTheDocument();
  });

  it('点击详情按钮应该显示错误详情', async () => {
    mockUseDashboardStore.mockReturnValue(
      createMockStoreState({
        selectedItems: ['diff-1', 'diff-2'],
        batchResult: createMockBatchFailureResult(2, ['diff-1', 'diff-2']),
        detailedBatchResult: {
          success: false,
          total: 2,
          processed: 0,
          failed: 2,
          processedIds: [],
          failedItems: [
            { itemId: 'diff-1', error: '错误1' },
            { itemId: 'diff-2', error: '错误2' },
          ],
        },
      })
    );

    render(<BatchActions />);
    
    const detailButton = screen.getByText('查看详情');
    fireEvent.click(detailButton);

    await waitFor(() => {
      expect(screen.getByText('diff-1:')).toBeInTheDocument();
      expect(screen.getByText('错误1')).toBeInTheDocument();
      expect(screen.getByText('diff-2:')).toBeInTheDocument();
      expect(screen.getByText('错误2')).toBeInTheDocument();
    });

    const hideButton = screen.getByText('隐藏详情');
    expect(hideButton).toBeInTheDocument();
  });

  it('应该可以切换详情显示', async () => {
    mockUseDashboardStore.mockReturnValue(
      createMockStoreState({
        selectedItems: ['diff-1'],
        batchResult: createMockBatchFailureResult(1, ['diff-1']),
        detailedBatchResult: {
          success: false,
          total: 1,
          processed: 0,
          failed: 1,
          processedIds: [],
          failedItems: [
            { itemId: 'diff-1', error: '测试错误' },
          ],
        },
      })
    );

    render(<BatchActions />);
    
    const detailButton = screen.getByText('查看详情');
    fireEvent.click(detailButton);

    await waitFor(() => {
      expect(screen.getByText('diff-1:')).toBeInTheDocument();
    });

    const hideButton = screen.getByText('隐藏详情');
    fireEvent.click(hideButton);

    await waitFor(() => {
      expect(screen.queryByText('diff-1:')).not.toBeInTheDocument();
    });

    expect(screen.getByText('查看详情')).toBeInTheDocument();
  });

  it('部分成功应该显示部分成功提示', () => {
    mockUseDashboardStore.mockReturnValue(
      createMockStoreState({
        selectedItems: ['diff-1', 'diff-2', 'diff-3'],
        batchResult: createMockBatchPartialResult(2, 1, ['diff-3']),
        detailedBatchResult: {
          success: false,
          total: 3,
          processed: 2,
          failed: 1,
          processedIds: ['diff-1', 'diff-2'],
          failedItems: [
            { itemId: 'diff-3', error: '处理失败' },
          ],
        },
      })
    );

    render(<BatchActions />);
    
    expect(screen.getByText(/处理完成: 2 条成功, 1 条失败/)).toBeInTheDocument();
  });
});
