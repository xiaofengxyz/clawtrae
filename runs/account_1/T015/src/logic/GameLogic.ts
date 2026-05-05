import { 
  Position, 
  Level, 
  Direction, 
  HistoryEntry, 
  PuzzleError,
  StarRatingConfig
} from '../types';
import { HistoryManager } from '../utils/HistoryManager';
import { PortalSystem } from '../utils/PortalSystem';
import { StarRating } from '../utils/StarRating';

export interface GameLogicState {
  playerPosition: Position;
  moveCount: number;
  historyCount: number;
  isComplete: boolean;
  stars: number;
  canUndo: boolean;
}

export interface MoveResult {
  success: boolean;
  moved: boolean;
  teleported: boolean;
  isComplete: boolean;
  newPosition: Position;
}

export class GameLogic {
  private level: Level;
  private playerPosition: Position;
  private moveCount: number;
  private isComplete: boolean;
  private historyManager: HistoryManager;
  private portalSystem: PortalSystem;
  private starRating: StarRating;
  private goalPosition: Position;

  constructor(level: Level) {
    this.level = level;
    this.playerPosition = { ...level.playerStart };
    this.moveCount = 0;
    this.isComplete = false;
    this.historyManager = new HistoryManager();
    this.portalSystem = new PortalSystem(level.portals);
    this.starRating = new StarRating({
      threeStar: level.threeStarMoves,
      twoStar: level.twoStarMoves
    });
    
    this.goalPosition = this.findGoal(level);
  }

  private findGoal(level: Level): Position {
    for (let y = 0; y < level.grid.length; y++) {
      for (let x = 0; x < level.grid[y].length; x++) {
        if (level.grid[y][x].type === 'goal') {
          return { x, y };
        }
      }
    }
    throw new PuzzleError('level_error', '关卡中没有找到目标点');
  }

  private canMoveTo(x: number, y: number): boolean {
    if (y < 0 || y >= this.level.grid.length || x < 0 || x >= this.level.grid[0].length) {
      return false;
    }
    return this.level.grid[y][x].type !== 'wall';
  }

  private checkWinCondition(): boolean {
    return (
      this.playerPosition.x === this.goalPosition.x &&
      this.playerPosition.y === this.goalPosition.y
    );
  }

  move(direction: Direction): MoveResult {
    if (this.isComplete) {
      return {
        success: false,
        moved: false,
        teleported: false,
        isComplete: true,
        newPosition: { ...this.playerPosition }
      };
    }

    let newX = this.playerPosition.x;
    let newY = this.playerPosition.y;

    switch (direction) {
      case Direction.UP:
        newY--;
        break;
      case Direction.DOWN:
        newY++;
        break;
      case Direction.LEFT:
        newX--;
        break;
      case Direction.RIGHT:
        newX++;
        break;
    }

    if (!this.canMoveTo(newX, newY)) {
      return {
        success: true,
        moved: false,
        teleported: false,
        isComplete: this.isComplete,
        newPosition: { ...this.playerPosition }
      };
    }

    this.historyManager.saveState(this.playerPosition, this.moveCount);
    this.moveCount++;
    this.playerPosition = { x: newX, y: newY };

    let teleported = false;
    if (this.portalSystem.isPortalEntrance(this.playerPosition)) {
      const newPosition = this.portalSystem.teleport(this.playerPosition);
      this.playerPosition = newPosition;
      teleported = true;
    }

    if (this.checkWinCondition()) {
      this.isComplete = true;
    }

    return {
      success: true,
      moved: true,
      teleported,
      isComplete: this.isComplete,
      newPosition: { ...this.playerPosition }
    };
  }

  canUndo(): boolean {
    return this.historyManager.canUndo();
  }

  undo(): HistoryEntry | null {
    if (!this.canUndo() || this.isComplete) {
      return null;
    }

    try {
      const entry = this.historyManager.undo();
      this.playerPosition = entry.playerPosition;
      this.moveCount = entry.moveCount;
      return { ...entry };
    } catch {
      return null;
    }
  }

  reset(): void {
    this.playerPosition = { ...this.level.playerStart };
    this.moveCount = 0;
    this.isComplete = false;
    this.historyManager.clear();
  }

  getState(): GameLogicState {
    return {
      playerPosition: { ...this.playerPosition },
      moveCount: this.moveCount,
      historyCount: this.historyManager.getHistoryCount(),
      isComplete: this.isComplete,
      stars: this.starRating.calculateStars(this.moveCount),
      canUndo: this.historyManager.canUndo()
    };
  }

  getLevel(): Level {
    return this.level;
  }

  getGoalPosition(): Position {
    return { ...this.goalPosition };
  }

  getPlayerPosition(): Position {
    return { ...this.playerPosition };
  }

  getMoveCount(): number {
    return this.moveCount;
  }

  getStars(): number {
    return this.starRating.calculateStars(this.moveCount);
  }

  getStarRating(): StarRating {
    return this.starRating;
  }

  getHistoryManager(): HistoryManager {
    return this.historyManager;
  }

  getPortalSystem(): PortalSystem {
    return this.portalSystem;
  }
}
