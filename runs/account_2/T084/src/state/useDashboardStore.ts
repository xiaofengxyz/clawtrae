import { create } from 'zustand';

                    type State = { selected: string | null; setSelected: (id: string | null) => void };
                    export const useDashboardStore = create<State>((set) => ({
                      selected: null,
                      setSelected: (id) => set({ selected: id }),
                    }));
