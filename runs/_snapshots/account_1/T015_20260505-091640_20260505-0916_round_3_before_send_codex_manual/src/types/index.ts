export interface Position {
  x: number;
  y: number;
}

export interface Portal {
  id: string;
  entrance: Position;
  exit: Position;
  color: number;
}

export interface Cell {
  type: 'empty' | 'wall' | 'goal' | 'portal';
  portalId?: string;
}

export interface Level {
  id: number;
  name: string;
  grid: Cell[][];
  playerStart: Position;
  portals: Portal[];
  threeStarMoves: number;
  twoStarMoves: number;
}

export interface GameState {
  playerPosition: Position;
  moveCount: number;
  history: HistoryEntry[];
  isComplete: boolean;
  stars: number;
}

export interface HistoryEntry {
  playerPosition: Position;
  moveCount: number;
}

export enum Direction {
  UP = 'up',
  DOWN = 'down',
  LEFT = 'left',
  RIGHT = 'right'
}

export interface StarRatingConfig {
  threeStar: number;
  twoStar: number;
}

export interface GameError {
  type: 'invalid_move' | 'invalid_position' | 'portal_error' | 'undo_error' | 'level_error';
  message: string;
  details?: Record<string, unknown>;
}

export class PuzzleError extends Error {
  constructor(
    public readonly type: GameError['type'],
    message: string,
    public readonly details?: Record<string, unknown>
  ) {
    super(message);
    this.name = 'PuzzleError';
  }
}
