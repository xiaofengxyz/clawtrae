import { create } from "zustand";

type State = {
  selectedTask: string | null;
  filters: Record<string, string>;
  setSelectedTask: (id: string | null) => void;
  setFilter: (key: string, value: string) => void;
};

export const useOpsStore = create<State>((set) => ({
  selectedTask: null,
  filters: {},
  setSelectedTask: (id) => set({ selectedTask: id }),
  setFilter: (key, value) =>
    set((state) => ({ filters: { ...state.filters, [key]: value } })),
}));
