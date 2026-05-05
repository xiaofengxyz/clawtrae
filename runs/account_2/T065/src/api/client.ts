export async function requestJson(path: string) {
                      const res = await fetch(path);
                      if (!res.ok) throw new Error(`HTTP ${res.status}`);
                      return res.json();
                    }
