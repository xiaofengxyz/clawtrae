import { HistoryEntry, Position, PuzzleError } from '../types';

export class HistoryManager {
  private history: HistoryEntry[] = [];
  private maxHistory: number;

  constructor(maxHistory: number = 50) {
    this.maxHistory = maxHistory;
  }

  saveState(position: Position, moveCount: number): void {
    if (this.history.length >= this.maxHistory) {
      this.history.shift();
    }
    this.history.push({
      playerPosition: { ...position },
      moveCount
    });
  }

  canUndo(): boolean {
    return this.history.length > 0;
  }

  undo(): HistoryEntry {
    if (!this.canUndo()) {
      throw new PuzzleError('undo_error', '没有可撤销的历史记录');
    }
    const entry = this.history.pop();
    if (!entry) {
      throw new PuzzleError('undo_error', '撤销失败，历史记录为空');
    }
    return entry;
  }

  getHistoryCount(): number {
    return this.history.length;
  }

  clear(): void {
    this.history = [];
  }

  getLastEntry(): HistoryEntry | null {
    if (this.history.length === 0) {
      return null;
    }
    return this.history[this.history.length - 1];
  }
}
