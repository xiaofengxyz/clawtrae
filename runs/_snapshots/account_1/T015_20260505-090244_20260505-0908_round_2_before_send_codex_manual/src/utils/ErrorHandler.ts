import { GameError, PuzzleError } from '../types';

export class ErrorHandler {
  private static listeners: Array<(error: GameError) => void> = [];

  static subscribe(listener: (error: GameError) => void): () => void {
    this.listeners.push(listener);
    return () => {
      this.listeners = this.listeners.filter(l => l !== listener);
    };
  }

  static notify(error: GameError): void {
    for (const listener of this.listeners) {
      try {
        listener(error);
      } catch (e) {
        console.error('错误监听器执行失败:', e);
      }
    }
  }

  static handleError(error: unknown): GameError {
    if (error instanceof PuzzleError) {
      const gameError: GameError = {
        type: error.type,
        message: error.message,
        details: error.details
      };
      this.notify(gameError);
      return gameError;
    }

    if (error instanceof Error) {
      const gameError: GameError = {
        type: 'level_error',
        message: error.message
      };
      this.notify(gameError);
      return gameError;
    }

    const gameError: GameError = {
      type: 'level_error',
      message: String(error)
    };
    this.notify(gameError);
    return gameError;
  }

  static logError(error: GameError): void {
    console.error(`[游戏错误] [${error.type}]: ${error.message}`);
    if (error.details) {
      console.error('错误详情:', error.details);
    }
  }
}
