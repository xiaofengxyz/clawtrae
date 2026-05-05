import { defineStore } from 'pinia';

                    export const useInventoryStore = defineStore('inventory', {
                      state: () => ({ selectedBatch: null as string | null, selectedIds: [] as string[] }),
                      actions: { selectBatch(id: string | null) { this.selectedBatch = id; } },
                    });
