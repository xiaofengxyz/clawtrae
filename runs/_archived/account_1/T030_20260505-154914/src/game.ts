export type Position = { x: number; y: number };
                export function move(pos: Position, dx: number, dy: number): Position {
                  return { x: pos.x + dx, y: pos.y + dy };
                }
