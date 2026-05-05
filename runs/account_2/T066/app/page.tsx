import { listItems } from '@/lib/items';

                    export default async function Page() {
                      const items = await listItems();
                      return <main><h1>SaaS 订阅与用量看板</h1><pre>{JSON.stringify(items, null, 2)}</pre></main>;
                    }
