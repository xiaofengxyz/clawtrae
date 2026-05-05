import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import {
  render,
  screen,
  waitFor,
  fireEvent,
  within,
} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import React from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { BatchOperationPanel } from './BatchOperationPanel';
import { reconciliationApi } from '../api';
import {
  createMockDifferences,
  createMockPaginatedResponse,
  createMockRule,
  createBatchSuccessResult,
  createBatchPartialFailureResult,
  createBatchTotalFailureResult,
} from '../test/fixtures';
import { useUIStore, useSelectionStore } from '../state';
import { Id, ResolutionType } from '../types';

vi.mock('../api', () => ({
  reconciliationApi: {
    getDifferences: vi.fn(),
    getDifference: vi.fn(),
    updateDifference: vi.fn(),
    batchMarkResolved: vi.fn(),
    batchMarkByRule: vi.fn(),
    getGroups: vi.fn(),
    getGroup: vi.fn(),
    createGroup: vi.fn(),
    updateGroup: vi.fn(),
    deleteGroup: vi.fn(),
    addDifferencesToGroup: vi.fn(),
    removeDifferencesFromGroup: vi.fn(),
    getRules: vi.fn(),
    getRule: vi.fn(),
    createRule: vi.fn(),
    updateRule: vi.fn(),
    deleteRule: vi.fn(),
    runRule: vi.fn(),
  },
}));

const createTestQueryClient = () =>
  new QueryClient({
    defaultOptions: {
      queries: {
        retry: false,
      },
      mutations: {
        retry: false,
      },
    },
  });

const wrapper = ({ children, queryClient }: { children: React.ReactNode; queryClient?: QueryClient }) => (
  <QueryClientProvider client={queryClient || createTestQueryClient()}>
    {children}
  </QueryClientProvider>
);

describe('BatchOperationPanel - Focus Management', () => {
  let queryClient: QueryClient;

  beforeEach(() => {
    vi.clearAllMocks();
    queryClient = createTestQueryClient();
    
    const mockDifferences = createMockDifferences(3);
    const mockPaginatedResponse = createMockPaginatedResponse(mockDifferences);
    const mockRules = [createMockRule()];

    vi.mocked(reconciliationApi.getDifferences).mockResolvedValue(mockPaginatedResponse);
    vi.mocked(reconciliationApi.getRules).mockResolvedValue(mockRules);

    useUIStore.setState({
      sidebarOpen: true,
      currentView: 'dashboard',
      isLoading: false,
      loadingMessage: '',
      isError: false,
      errorMessage: '',
      notification: null,
      batchOperation: null,
    });
  });

  afterEach(() => {
    queryClient.clear();
  });

  it('should focus on select element when tabbed to', async () => {
    render(
      <BatchOperationPanel selectedIds={['diff_1', 'diff_2']} />,
      { wrapper: ({ children }) => wrapper({ children, queryClient }) }
    );

    await waitFor(() => {
      expect(screen.getByText('已选择 2 条差异')).toBeInTheDocument();
    });

    const selectElement = screen.getByLabelText('处理方式') as HTMLSelectElement;
    selectElement.focus();
    
    expect(document.activeElement).toBe(selectElement);
  });

  it('should focus on textarea when tabbed to', async () => {
    render(
      <BatchOperationPanel selectedIds={['diff_1']} />,
      { wrapper: ({ children }) => wrapper({ children, queryClient }) }
    );

    await waitFor(() => {
      expect(screen.getByText('已选择 1 条差异')).toBeInTheDocument();
    });

    const textarea = screen.getByPlaceholderText('输入处理备注...') as HTMLTextAreaElement;
    textarea.focus();
    
    expect(document.activeElement).toBe(textarea);
  });

  it('should have submit button that can receive focus', async () => {
    render(
      <BatchOperationPanel selectedIds={['diff_1']} />,
      { wrapper: ({ children }) => wrapper({ children, queryClient }) }
    );

    await waitFor(() => {
      expect(screen.getByText('已选择 1 条差异')).toBeInTheDocument();
    });

    const submitButton = screen.getByText('批量标记已处理') as HTMLButtonElement;
    submitButton.focus();
    
    expect(document.activeElement).toBe(submitButton);
  });

  it('should disable submit button when no selection and show correct message', async () => {
    render(
      <BatchOperationPanel selectedIds={[]} />,
      { wrapper: ({ children }) => wrapper({ children, queryClient }) }
    );

    await waitFor(() => {
      expect(screen.getByText('请选择要标记的差异项')).toBeInTheDocument();
    });

    expect(screen.queryByText('批量标记已处理')).not.toBeInTheDocument();
  });

  it('should have rule buttons that can receive focus', async () => {
    render(
      <BatchOperationPanel selectedIds={[]} />,
      { wrapper: ({ children }) => wrapper({ children, queryClient }) }
    );

    await waitFor(() => {
      expect(screen.getByText('按规则批量处理')).toBeInTheDocument();
    });

    const previewButton = screen.getByText('预览') as HTMLButtonElement;
    const runButton = screen.getByText('运行规则') as HTMLButtonElement;
    const dryRunButton = screen.getByText('试运行') as HTMLButtonElement;

    previewButton.focus();
    expect(document.activeElement).toBe(previewButton);

    runButton.focus();
    expect(document.activeElement).toBe(runButton);

    dryRunButton.focus();
    expect(document.activeElement).toBe(dryRunButton);
  });

  it('should disable buttons when rule is not active', async () => {
    const inactiveRule = createMockRule({ isActive: false });
    vi.mocked(reconciliationApi.getRules).mockResolvedValueOnce([inactiveRule]);

    render(
      <BatchOperationPanel selectedIds={[]} />,
      { wrapper: ({ children }) => wrapper({ children, queryClient }) }
    );

    await waitFor(() => {
      expect(screen.getByText('已禁用')).toBeInTheDocument();
    });

    const previewButton = screen.getByText('预览') as HTMLButtonElement;
    const runButton = screen.getByText('运行规则') as HTMLButtonElement;
    const dryRunButton = screen.getByText('试运行') as HTMLButtonElement;

    expect(previewButton.disabled).toBe(true);
    expect(runButton.disabled).toBe(true);
    expect(dryRunButton.disabled).toBe(true);
  });
});

describe('BatchOperationPanel - Batch Failure Notifications', () => {
  let queryClient: QueryClient;
  let notificationSpy: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    vi.clearAllMocks();
    queryClient = createTestQueryClient();

    const mockDifferences = createMockDifferences(5);
    const mockPaginatedResponse = createMockPaginatedResponse(mockDifferences);
    const mockRules = [createMockRule()];

    vi.mocked(reconciliationApi.getDifferences).mockResolvedValue(mockPaginatedResponse);
    vi.mocked(reconciliationApi.getRules).mockResolvedValue(mockRules);

    useUIStore.setState({
      sidebarOpen: true,
      currentView: 'dashboard',
      isLoading: false,
      loadingMessage: '',
      isError: false,
      errorMessage: '',
      notification: null,
      batchOperation: null,
    });

    notificationSpy = vi.spyOn(useUIStore.getState(), 'showNotification');
  });

  afterEach(() => {
    queryClient.clear();
    notificationSpy.mockRestore();
  });

  it('should show success notification when all items processed successfully', async () => {
    const user = userEvent.setup();
    const successResult = createBatchSuccessResult(3);
    
    vi.mocked(reconciliationApi.batchMarkResolved).mockResolvedValueOnce(successResult);

    render(
      <BatchOperationPanel selectedIds={['diff_1', 'diff_2', 'diff_3']} />,
      { wrapper: ({ children }) => wrapper({ children, queryClient }) }
    );

    await waitFor(() => {
      expect(screen.getByText('已选择 3 条差异')).toBeInTheDocument();
    });

    const selectElement = screen.getByLabelText('处理方式') as HTMLSelectElement;
    await user.selectOptions(selectElement, 'ignore');

    const submitButton = screen.getByText('批量标记已处理');
    await user.click(submitButton);

    await waitFor(() => {
      expect(vi.mocked(reconciliationApi.batchMarkResolved)).toHaveBeenCalled();
    });

    expect(notificationSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        type: 'success',
        title: '操作成功',
        message: '成功处理 3 条差异',
      })
    );
  });

  it('should show warning notification when partial failure occurs', async () => {
    const user = userEvent.setup();
    const partialFailureResult = createBatchPartialFailureResult(2, 1);
    
    vi.mocked(reconciliationApi.batchMarkResolved).mockResolvedValueOnce(partialFailureResult);

    render(
      <BatchOperationPanel selectedIds={['diff_1', 'diff_2', 'diff_3']} />,
      { wrapper: ({ children }) => wrapper({ children, queryClient }) }
    );

    await waitFor(() => {
      expect(screen.getByText('已选择 3 条差异')).toBeInTheDocument();
    });

    const submitButton = screen.getByText('批量标记已处理');
    await user.click(submitButton);

    await waitFor(() => {
      expect(vi.mocked(reconciliationApi.batchMarkResolved)).toHaveBeenCalled();
    });

    expect(notificationSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        type: 'warning',
        title: '部分操作失败',
        message: '成功处理 2 条，失败 1 条',
      })
    );
  });

  it('should show error notification when all items fail', async () => {
    const user = userEvent.setup();
    const totalFailureResult = createBatchTotalFailureResult(3);
    
    vi.mocked(reconciliationApi.batchMarkResolved).mockResolvedValueOnce(totalFailureResult);

    render(
      <BatchOperationPanel selectedIds={['diff_1', 'diff_2', 'diff_3']} />,
      { wrapper: ({ children }) => wrapper({ children, queryClient }) }
    );

    await waitFor(() => {
      expect(screen.getByText('已选择 3 条差异')).toBeInTheDocument();
    });

    const submitButton = screen.getByText('批量标记已处理');
    await user.click(submitButton);

    await waitFor(() => {
      expect(vi.mocked(reconciliationApi.batchMarkResolved)).toHaveBeenCalled();
    });

    expect(notificationSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        type: 'error',
        title: '操作失败',
        message: '全部 3 条差异处理失败',
      })
    );
  });

  it('should show error notification when mutation throws exception', async () => {
    const user = userEvent.setup();
    const errorMessage = 'Network error occurred';
    
    vi.mocked(reconciliationApi.batchMarkResolved).mockRejectedValueOnce(
      new Error(errorMessage)
    );

    render(
      <BatchOperationPanel selectedIds={['diff_1']} />,
      { wrapper: ({ children }) => wrapper({ children, queryClient }) }
    );

    await waitFor(() => {
      expect(screen.getByText('已选择 1 条差异')).toBeInTheDocument();
    });

    const submitButton = screen.getByText('批量标记已处理');
    await user.click(submitButton);

    await waitFor(() => {
      expect(vi.mocked(reconciliationApi.batchMarkResolved)).toHaveBeenCalled();
    });

    expect(notificationSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        type: 'error',
        title: '操作失败',
        message: errorMessage,
      })
    );
  });

  it('should show rule execution success notification', async () => {
    const user = userEvent.setup();
    const successResult = createBatchSuccessResult(5);
    
    vi.mocked(reconciliationApi.runRule).mockResolvedValueOnce(successResult);

    render(
      <BatchOperationPanel selectedIds={[]} />,
      { wrapper: ({ children }) => wrapper({ children, queryClient }) }
    );

    await waitFor(() => {
      expect(screen.getByText('运行规则')).toBeInTheDocument();
    });

    const runButton = screen.getByText('运行规则');
    await user.click(runButton);

    await waitFor(() => {
      expect(vi.mocked(reconciliationApi.runRule)).toHaveBeenCalled();
    });

    expect(notificationSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        type: 'success',
        title: '规则执行成功',
        message: '成功处理 5 条差异',
      })
    );
  });

  it('should show rule execution partial failure notification', async () => {
    const user = userEvent.setup();
    const partialFailureResult = createBatchPartialFailureResult(3, 2);
    
    vi.mocked(reconciliationApi.runRule).mockResolvedValueOnce(partialFailureResult);

    render(
      <BatchOperationPanel selectedIds={[]} />,
      { wrapper: ({ children }) => wrapper({ children, queryClient }) }
    );

    await waitFor(() => {
      expect(screen.getByText('运行规则')).toBeInTheDocument();
    });

    const runButton = screen.getByText('运行规则');
    await user.click(runButton);

    await waitFor(() => {
      expect(vi.mocked(reconciliationApi.runRule)).toHaveBeenCalled();
    });

    expect(notificationSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        type: 'warning',
        title: '规则执行部分失败',
        message: '成功处理 3 条，失败 2 条',
      })
    );
  });

  it('should show rule execution total failure notification', async () => {
    const user = userEvent.setup();
    const totalFailureResult = createBatchTotalFailureResult(5);
    
    vi.mocked(reconciliationApi.runRule).mockResolvedValueOnce(totalFailureResult);

    render(
      <BatchOperationPanel selectedIds={[]} />,
      { wrapper: ({ children }) => wrapper({ children, queryClient }) }
    );

    await waitFor(() => {
      expect(screen.getByText('运行规则')).toBeInTheDocument();
    });

    const runButton = screen.getByText('运行规则');
    await user.click(runButton);

    await waitFor(() => {
      expect(vi.mocked(reconciliationApi.runRule)).toHaveBeenCalled();
    });

    expect(notificationSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        type: 'error',
        title: '规则执行失败',
        message: '全部 5 条差异处理失败',
      })
    );
  });

  it('should show error notification when rule execution throws exception', async () => {
    const user = userEvent.setup();
    const errorMessage = 'Rule execution failed';
    
    vi.mocked(reconciliationApi.runRule).mockRejectedValueOnce(
      new Error(errorMessage)
    );

    render(
      <BatchOperationPanel selectedIds={[]} />,
      { wrapper: ({ children }) => wrapper({ children, queryClient }) }
    );

    await waitFor(() => {
      expect(screen.getByText('运行规则')).toBeInTheDocument();
    });

    const runButton = screen.getByText('运行规则');
    await user.click(runButton);

    await waitFor(() => {
      expect(vi.mocked(reconciliationApi.runRule)).toHaveBeenCalled();
    });

    expect(notificationSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        type: 'error',
        title: '规则执行失败',
        message: errorMessage,
      })
    );
  });

  it('should show info notification for dry run', async () => {
    const user = userEvent.setup();
    const dryRunResult = createBatchSuccessResult(5);
    
    vi.mocked(reconciliationApi.runRule).mockResolvedValueOnce(dryRunResult);

    render(
      <BatchOperationPanel selectedIds={[]} />,
      { wrapper: ({ children }) => wrapper({ children, queryClient }) }
    );

    await waitFor(() => {
      expect(screen.getByText('试运行')).toBeInTheDocument();
    });

    const dryRunButton = screen.getByText('试运行');
    await user.click(dryRunButton);

    await waitFor(() => {
      expect(vi.mocked(reconciliationApi.runRule)).toHaveBeenCalledWith(
        expect.anything(),
        true
      );
    });

    expect(notificationSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        type: 'info',
        title: '试运行结果',
        message: '将影响 5 条差异，0 条失败',
      })
    );
  });
});

describe('BatchOperationPanel - Edge Cases', () => {
  let queryClient: QueryClient;

  beforeEach(() => {
    vi.clearAllMocks();
    queryClient = createTestQueryClient();

    const mockDifferences = createMockDifferences(3);
    const mockPaginatedResponse = createMockPaginatedResponse(mockDifferences);
    const mockRules = [createMockRule()];

    vi.mocked(reconciliationApi.getDifferences).mockResolvedValue(mockPaginatedResponse);
    vi.mocked(reconciliationApi.getRules).mockResolvedValue(mockRules);

    useUIStore.setState({
      sidebarOpen: true,
      currentView: 'dashboard',
      isLoading: false,
      loadingMessage: '',
      isError: false,
      errorMessage: '',
      notification: null,
      batchOperation: null,
    });
  });

  afterEach(() => {
    queryClient.clear();
  });

  it('should call onComplete callback on success', async () => {
    const user = userEvent.setup();
    const onCompleteMock = vi.fn();
    const successResult = createBatchSuccessResult(2);
    
    vi.mocked(reconciliationApi.batchMarkResolved).mockResolvedValueOnce(successResult);

    render(
      <BatchOperationPanel selectedIds={['diff_1', 'diff_2']} onComplete={onCompleteMock} />,
      { wrapper: ({ children }) => wrapper({ children, queryClient }) }
    );

    await waitFor(() => {
      expect(screen.getByText('已选择 2 条差异')).toBeInTheDocument();
    });

    const submitButton = screen.getByText('批量标记已处理');
    await user.click(submitButton);

    await waitFor(() => {
      expect(onCompleteMock).toHaveBeenCalledWith(successResult);
    });
  });

  it('should call onComplete callback on partial failure', async () => {
    const user = userEvent.setup();
    const onCompleteMock = vi.fn();
    const partialFailureResult = createBatchPartialFailureResult(1, 1);
    
    vi.mocked(reconciliationApi.batchMarkResolved).mockResolvedValueOnce(partialFailureResult);

    render(
      <BatchOperationPanel selectedIds={['diff_1', 'diff_2']} onComplete={onCompleteMock} />,
      { wrapper: ({ children }) => wrapper({ children, queryClient }) }
    );

    await waitFor(() => {
      expect(screen.getByText('已选择 2 条差异')).toBeInTheDocument();
    });

    const submitButton = screen.getByText('批量标记已处理');
    await user.click(submitButton);

    await waitFor(() => {
      expect(onCompleteMock).toHaveBeenCalledWith(partialFailureResult);
    });
  });

  it('should not call onComplete callback on total failure', async () => {
    const user = userEvent.setup();
    const onCompleteMock = vi.fn();
    const totalFailureResult = createBatchTotalFailureResult(2);
    
    vi.mocked(reconciliationApi.batchMarkResolved).mockResolvedValueOnce(totalFailureResult);

    render(
      <BatchOperationPanel selectedIds={['diff_1', 'diff_2']} onComplete={onCompleteMock} />,
      { wrapper: ({ children }) => wrapper({ children, queryClient }) }
    );

    await waitFor(() => {
      expect(screen.getByText('已选择 2 条差异')).toBeInTheDocument();
    });

    const submitButton = screen.getByText('批量标记已处理');
    await user.click(submitButton);

    await waitFor(() => {
      expect(vi.mocked(reconciliationApi.batchMarkResolved)).toHaveBeenCalled();
    });

    expect(onCompleteMock).not.toHaveBeenCalled();
  });

  it('should display loading indicator while processing', async () => {
    const user = userEvent.setup();
    let resolvePromise: (value: unknown) => void;
    
    vi.mocked(reconciliationApi.batchMarkResolved).mockImplementationOnce(
      () => new Promise((resolve) => {
        resolvePromise = resolve;
      })
    );

    render(
      <BatchOperationPanel selectedIds={['diff_1']} />,
      { wrapper: ({ children }) => wrapper({ children, queryClient }) }
    );

    await waitFor(() => {
      expect(screen.getByText('已选择 1 条差异')).toBeInTheDocument();
    });

    const submitButton = screen.getByText('批量标记已处理');
    await user.click(submitButton);

    const disabledButton = screen.getByRole('button', { name: /批量标记已处理/i });
    expect(disabledButton).toBeDisabled();

    resolvePromise!(createBatchSuccessResult(1));

    await waitFor(() => {
      expect(vi.mocked(reconciliationApi.batchMarkResolved)).toHaveBeenCalled();
    });
  });

  it('should use different resolution types correctly', async () => {
    const user = userEvent.setup();
    const successResult = createBatchSuccessResult(1);
    
    vi.mocked(reconciliationApi.batchMarkResolved).mockResolvedValueOnce(successResult);

    render(
      <BatchOperationPanel selectedIds={['diff_1']} />,
      { wrapper: ({ children }) => wrapper({ children, queryClient }) }
    );

    await waitFor(() => {
      expect(screen.getByText('已选择 1 条差异')).toBeInTheDocument();
    });

    const selectElement = screen.getByLabelText('处理方式') as HTMLSelectElement;
    await user.selectOptions(selectElement, 'adjustment');

    const submitButton = screen.getByText('批量标记已处理');
    await user.click(submitButton);

    await waitFor(() => {
      expect(vi.mocked(reconciliationApi.batchMarkResolved)).toHaveBeenCalledWith(
        expect.objectContaining({
          ids: ['diff_1'],
          resolutionType: 'adjustment',
        })
      );
    });
  });

  it('should pass note parameter when provided', async () => {
    const user = userEvent.setup();
    const successResult = createBatchSuccessResult(1);
    
    vi.mocked(reconciliationApi.batchMarkResolved).mockResolvedValueOnce(successResult);

    render(
      <BatchOperationPanel selectedIds={['diff_1']} />,
      { wrapper: ({ children }) => wrapper({ children, queryClient }) }
    );

    await waitFor(() => {
      expect(screen.getByText('已选择 1 条差异')).toBeInTheDocument();
    });

    const textarea = screen.getByPlaceholderText('输入处理备注...');
    await user.type(textarea, 'Test note for resolution');

    const submitButton = screen.getByText('批量标记已处理');
    await user.click(submitButton);

    await waitFor(() => {
      expect(vi.mocked(reconciliationApi.batchMarkResolved)).toHaveBeenCalledWith(
        expect.objectContaining({
          note: 'Test note for resolution',
        })
      );
    });
  });
});
