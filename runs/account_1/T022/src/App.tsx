import React from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { DispatchKanban } from './components/DispatchKanban';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      refetchOnWindowFocus: false,
      retry: 1,
    },
  },
});

export default function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <div className="h-screen w-screen overflow-hidden">
        <DispatchKanban />
      </div>
    </QueryClientProvider>
  );
}
