import React from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { AuditLogList } from "./components/AuditLogList";

const queryClient = new QueryClient();

export default function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <div className="min-h-screen bg-gray-50">
        <header className="bg-white border-b border-gray-200 px-6 py-4">
          <h1 className="text-2xl font-bold text-gray-900">MeridianOps Admin</h1>
        </header>
        <main>
          <AuditLogList />
        </main>
      </div>
    </QueryClientProvider>
  );
}
