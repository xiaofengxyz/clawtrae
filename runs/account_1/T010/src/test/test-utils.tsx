import React, { ReactNode } from 'react';
import { render, RenderOptions } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useUIStore, useSelectionStore } from '../state';

interface AllProvidersProps {
  children: ReactNode;
  queryClient?: QueryClient;
}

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

export const AllProviders: React.FC<AllProvidersProps> = ({
  children,
  queryClient = createTestQueryClient(),
}) => {
  return (
    <QueryClientProvider client={queryClient}>
      {children}
    </QueryClientProvider>
  );
};

export const customRender = (
  ui: React.ReactElement,
  options?: Omit<RenderOptions, 'wrapper'> & { queryClient?: QueryClient }
) => {
  const { queryClient, ...renderOptions } = options || {};
  return render(ui, {
    wrapper: ({ children }) => (
      <AllProviders queryClient={queryClient}>{children}</AllProviders>
    ),
    ...renderOptions,
  });
};

export const resetStores = () => {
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
  useSelectionStore.setState({
    selectedDifferenceIds: [],
    selectedTransactionIds: [],
    selectedAttachmentIds: [],
    selectedGroupId: undefined,
    selectedRuleId: undefined,
    previewAttachment: undefined,
  });
};

export const waitForPromises = () =>
  new Promise((resolve) => setTimeout(resolve, 0));

export * from '@testing-library/react';
export { customRender as render };
