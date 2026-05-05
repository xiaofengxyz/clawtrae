export async function fetchItems() {
                      const res = await fetch('/api/items');
                      if (!res.ok) throw new Error('request failed');
                      return res.json();
                    }
