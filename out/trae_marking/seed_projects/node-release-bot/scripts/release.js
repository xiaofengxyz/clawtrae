export function nextVersion(current) {
                  const [major, minor, patch] = current.split('.').map(Number);
                  return `${major}.${minor}.${patch + 1}`;
                }
