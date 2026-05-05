import React from 'react';
import { render } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { vi } from 'vitest';

export function createTestQueryClient() {
  return new QueryClient({
    defaultOptions: {
      queries: {
        retry: false,
      },
      mutations: {
        retry: false,
      },
    },
  });
}

interface WrapperProps {
  children: React.ReactNode;
}

export function createWrapper(queryClient: QueryClient = createTestQueryClient()) {
  return function Wrapper({ children }: WrapperProps) {
    return <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>;
  };
}

export function renderWithQueryClient(ui: React.ReactElement, queryClient?: QueryClient) {
  const client = queryClient || createTestQueryClient();
  return {
    ...render(ui, { wrapper: createWrapper(client) }),
    queryClient: client,
  };
}

export function mockFetchResponse(data: unknown, ok = true, status = 200) {
  global.fetch = vi.fn().mockResolvedValueOnce({
    ok,
    status,
    json: async () => data,
    text: async () => JSON.stringify(data),
  });
}

export function mockFetchError(errorMessage: string, status = 500) {
  global.fetch = vi.fn().mockResolvedValueOnce({
    ok: false,
    status,
    text: async () => errorMessage,
    json: async () => ({ success: false, message: errorMessage }),
  });
}

export function advanceTimersByTime(ms: number) {
  vi.advanceTimersByTime(ms);
}

export function runAllTimers() {
  vi.runAllTimers();
}
