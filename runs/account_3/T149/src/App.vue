<script setup lang="ts">
                    import { useInventoryStore } from './stores/inventory';
                    const store = useInventoryStore();
                    </script>
                    <template><main><h1>仓库库存管理后台</h1><p>{{ store.selectedBatch || 'none' }}</p></main></template>
