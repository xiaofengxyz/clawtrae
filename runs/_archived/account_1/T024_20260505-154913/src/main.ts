export function restoreWindowState(saved?: { width: number; height: number }) {
                  return saved ?? { width: 1024, height: 768 };
                }
