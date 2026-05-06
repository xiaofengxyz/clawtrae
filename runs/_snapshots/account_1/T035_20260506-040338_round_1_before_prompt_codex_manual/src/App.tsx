import React from "react";
import { EmptyState } from "./components/EmptyState";
import { useOpsStore } from "./state/useOpsStore";

export default function App() {
  const selectedTask = useOpsStore((state) => state.selectedTask);
  return (
    <main>
      <h1>MeridianOps Admin</h1>
      <p>Selected task: {selectedTask || "none"}</p>
      <EmptyState label="No dispatch tasks loaded" />
    </main>
  );
}
