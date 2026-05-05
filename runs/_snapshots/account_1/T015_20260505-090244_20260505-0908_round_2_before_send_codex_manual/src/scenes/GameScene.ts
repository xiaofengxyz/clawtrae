import Phaser from 'phaser';
import { Direction, Level, Position, PuzzleError } from '../types';
import { HistoryManager } from '../utils/HistoryManager';
import { PortalSystem } from '../utils/PortalSystem';
import { StarRating } from '../utils/StarRating';
import { ErrorHandler } from '../utils/ErrorHandler';
import { GAME_CONFIG } from '../config/game';
import { LEVELS } from '../config/levels';

export class GameScene extends Phaser.Scene {
  private currentLevelIndex: number = 0;
  private playerPosition!: Position;
  private moveCount: number = 0;
  private player!: Phaser.GameObjects.Rectangle;
  private gridTiles: Phaser.GameObjects.Rectangle[][] = [];
  private portalSprites: Map<string, { entrance: Phaser.GameObjects.Circle; exit: Phaser.GameObjects.Circle }> = new Map();
  private historyManager!: HistoryManager;
  private portalSystem!: PortalSystem;
  private starRating!: StarRating;
  private isAnimating: boolean = false;
  private isComplete: boolean = false;
  private goalPosition!: Position;

  private moveCountText!: Phaser.GameObjects.Text;
  private levelNameText!: Phaser.GameObjects.Text;
  private starsText!: Phaser.GameObjects.Text;
  private undoButton!: Phaser.GameObjects.Text;
  private resetButton!: Phaser.GameObjects.Text;
  private nextLevelButton!: Phaser.GameObjects.Text;
  private completeOverlay!: Phaser.GameObjects.Container;

  constructor() {
    super({ key: 'GameScene' });
  }

  preload(): void {
    // 可以在这里加载资源
  }

  create(): void {
    this.createUI();
    this.loadLevel(this.currentLevelIndex);
    this.setupInput();
  }

  private createUI(): void {
    const { CANVAS_WIDTH } = GAME_CONFIG;

    this.levelNameText = this.add.text(CANVAS_WIDTH / 2, 30, '', {
      fontSize: '24px',
      color: '#fff'
    }).setOrigin(0.5);

    this.moveCountText = this.add.text(20, 60, '', {
      fontSize: '18px',
      color: '#aaa'
    });

    this.starsText = this.add.text(20, 90, '', {
      fontSize: '20px',
      color: '#ffd700'
    });

    this.undoButton = this.add.text(CANVAS_WIDTH - 120, 50, '撤销 (Z)', {
      fontSize: '16px',
      color: '#4ecdc4'
    })
      .setInteractive({ useHandCursor: true })
      .on('pointerdown', () => this.undo());

    this.resetButton = this.add.text(CANVAS_WIDTH - 120, 80, '重置 (R)', {
      fontSize: '16px',
      color: '#ff6b6b'
    })
      .setInteractive({ useHandCursor: true })
      .on('pointerdown', () => this.resetLevel());

    this.nextLevelButton = this.add.text(CANVAS_WIDTH - 120, 110, '下一关', {
      fontSize: '16px',
      color: '#4ecdc4'
    })
      .setInteractive({ useHandCursor: true })
      .on('pointerdown', () => this.nextLevel())
      .setVisible(false);
  }

  private loadLevel(levelIndex: number): void {
    if (levelIndex < 0 || levelIndex >= LEVELS.length) {
      throw new PuzzleError('level_error', `无效的关卡索引: ${levelIndex}`, {
        levelIndex,
        maxLevel: LEVELS.length - 1
      });
    }

    const level = LEVELS[levelIndex];
    this.currentLevelIndex = levelIndex;

    this.clearGrid();
    this.clearPortals();
    this.hideCompleteOverlay();

    this.historyManager = new HistoryManager();
    this.portalSystem = new PortalSystem(level.portals);
    this.starRating = new StarRating({
      threeStar: level.threeStarMoves,
      twoStar: level.twoStarMoves
    });

    this.playerPosition = { ...level.playerStart };
    this.moveCount = 0;
    this.isAnimating = false;
    this.isComplete = false;

    this.findGoal(level);
    this.createGrid(level);
    this.createPlayer();
    this.createPortals(level);
    this.updateUI();

    this.levelNameText.setText(`第 ${level.id} 关: ${level.name}`);
  }

  private findGoal(level: Level): void {
    for (let y = 0; y < level.grid.length; y++) {
      for (let x = 0; x < level.grid[y].length; x++) {
        if (level.grid[y][x].type === 'goal') {
          this.goalPosition = { x, y };
          return;
        }
      }
    }
    throw new PuzzleError('level_error', '关卡中没有找到目标点');
  }

  private clearGrid(): void {
    for (const row of this.gridTiles) {
      for (const tile of row) {
        tile.destroy();
      }
    }
    this.gridTiles = [];
  }

  private clearPortals(): void {
    for (const pair of this.portalSprites.values()) {
      pair.entrance.destroy();
      pair.exit.destroy();
    }
    this.portalSprites.clear();
  }

  private createGrid(level: Level): void {
    const { TILE_SIZE, WALL_COLOR, EMPTY_COLOR, GOAL_COLOR, CANVAS_WIDTH, CANVAS_HEIGHT } = GAME_CONFIG;

    const gridWidth = level.grid[0].length * TILE_SIZE;
    const gridHeight = level.grid.length * TILE_SIZE;
    const offsetX = (CANVAS_WIDTH - gridWidth) / 2;
    const offsetY = (CANVAS_HEIGHT - gridHeight) / 2 + 50;

    for (let y = 0; y < level.grid.length; y++) {
      this.gridTiles[y] = [];
      for (let x = 0; x < level.grid[y].length; x++) {
        const cell = level.grid[y][x];
        const posX = offsetX + x * TILE_SIZE + TILE_SIZE / 2;
        const posY = offsetY + y * TILE_SIZE + TILE_SIZE / 2;

        let color = EMPTY_COLOR;
        if (cell.type === 'wall') {
          color = WALL_COLOR;
        } else if (cell.type === 'goal') {
          color = GOAL_COLOR;
        }

        const tile = this.add.rectangle(posX, posY, TILE_SIZE - 2, TILE_SIZE - 2, color);
        tile.setStrokeStyle(1, 0x555588);
        this.gridTiles[y][x] = tile;
      }
    }
  }

  private createPlayer(): void {
    const { TILE_SIZE, PLAYER_COLOR, CANVAS_WIDTH, CANVAS_HEIGHT } = GAME_CONFIG;
    const level = LEVELS[this.currentLevelIndex];

    const gridWidth = level.grid[0].length * TILE_SIZE;
    const gridHeight = level.grid.length * TILE_SIZE;
    const offsetX = (CANVAS_WIDTH - gridWidth) / 2;
    const offsetY = (CANVAS_HEIGHT - gridHeight) / 2 + 50;

    const posX = offsetX + this.playerPosition.x * TILE_SIZE + TILE_SIZE / 2;
    const posY = offsetY + this.playerPosition.y * TILE_SIZE + TILE_SIZE / 2;

    this.player = this.add.rectangle(posX, posY, TILE_SIZE * 0.6, TILE_SIZE * 0.6, PLAYER_COLOR);
    this.player.setOrigin(0.5);
  }

  private createPortals(level: Level): void {
    const { TILE_SIZE, CANVAS_WIDTH, CANVAS_HEIGHT } = GAME_CONFIG;

    const gridWidth = level.grid[0].length * TILE_SIZE;
    const gridHeight = level.grid.length * TILE_SIZE;
    const offsetX = (CANVAS_WIDTH - gridWidth) / 2;
    const offsetY = (CANVAS_HEIGHT - gridHeight) / 2 + 50;

    for (const portal of level.portals) {
      const entranceX = offsetX + portal.entrance.x * TILE_SIZE + TILE_SIZE / 2;
      const entranceY = offsetY + portal.entrance.y * TILE_SIZE + TILE_SIZE / 2;

      const exitX = offsetX + portal.exit.x * TILE_SIZE + TILE_SIZE / 2;
      const exitY = offsetY + portal.exit.y * TILE_SIZE + TILE_SIZE / 2;

      const entrance = this.add.circle(entranceX, entranceY, TILE_SIZE * 0.35, portal.color, 0.7);
      const exit = this.add.circle(exitX, exitY, TILE_SIZE * 0.35, portal.color, 0.5);

      entrance.setStrokeStyle(3, portal.color);
      exit.setStrokeStyle(2, portal.color, 0.6);

      this.tweens.add({
        targets: entrance,
        scale: { from: 1, to: 1.2 },
        duration: 800,
        yoyo: true,
        repeat: -1,
        ease: 'Sine.easeInOut'
      });

      this.portalSprites.set(portal.id, { entrance, exit });
    }
  }

  private setupInput(): void {
    this.input.keyboard!.on('keydown-UP', () => this.move(Direction.UP));
    this.input.keyboard!.on('keydown-DOWN', () => this.move(Direction.DOWN));
    this.input.keyboard!.on('keydown-LEFT', () => this.move(Direction.LEFT));
    this.input.keyboard!.on('keydown-RIGHT', () => this.move(Direction.RIGHT));

    this.input.keyboard!.on('keydown-W', () => this.move(Direction.UP));
    this.input.keyboard!.on('keydown-S', () => this.move(Direction.DOWN));
    this.input.keyboard!.on('keydown-A', () => this.move(Direction.LEFT));
    this.input.keyboard!.on('keydown-D', () => this.move(Direction.RIGHT));

    this.input.keyboard!.on('keydown-Z', () => this.undo());
    this.input.keyboard!.on('keydown-R', () => this.resetLevel());
  }

  private canMoveTo(x: number, y: number): boolean {
    const level = LEVELS[this.currentLevelIndex];
    if (y < 0 || y >= level.grid.length || x < 0 || x >= level.grid[0].length) {
      return false;
    }
    return level.grid[y][x].type !== 'wall';
  }

  private move(direction: Direction): void {
    if (this.isAnimating || this.isComplete) {
      return;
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
      return;
    }

    this.historyManager.saveState(this.playerPosition, this.moveCount);
    this.moveCount++;

    this.isAnimating = true;
    this.playerPosition = { x: newX, y: newY };
    this.animatePlayerMove(() => {
      this.checkPortal();
    });
  }

  private animatePlayerMove(callback: () => void): void {
    const { TILE_SIZE, MOVE_SPEED, CANVAS_WIDTH, CANVAS_HEIGHT } = GAME_CONFIG;
    const level = LEVELS[this.currentLevelIndex];

    const gridWidth = level.grid[0].length * TILE_SIZE;
    const gridHeight = level.grid.length * TILE_SIZE;
    const offsetX = (CANVAS_WIDTH - gridWidth) / 2;
    const offsetY = (CANVAS_HEIGHT - gridHeight) / 2 + 50;

    const targetX = offsetX + this.playerPosition.x * TILE_SIZE + TILE_SIZE / 2;
    const targetY = offsetY + this.playerPosition.y * TILE_SIZE + TILE_SIZE / 2;

    this.tweens.add({
      targets: this.player,
      x: targetX,
      y: targetY,
      duration: MOVE_SPEED,
      ease: 'Power2',
      onComplete: () => {
        this.isAnimating = false;
        this.updateUI();
        callback();
      }
    });
  }

  private checkPortal(): void {
    if (this.portalSystem.isPortalEntrance(this.playerPosition)) {
      try {
        const newPosition = this.portalSystem.teleport(this.playerPosition);
        this.isAnimating = true;

        this.tweens.add({
          targets: this.player,
          scale: 0.1,
          alpha: 0,
          duration: 200,
          onComplete: () => {
            this.playerPosition = newPosition;
            this.animateTeleportIn();
          }
        });
      } catch (error) {
        ErrorHandler.handleError(error);
      }
    } else {
      this.checkWinCondition();
    }
  }

  private animateTeleportIn(): void {
    const { TILE_SIZE, CANVAS_WIDTH, CANVAS_HEIGHT } = GAME_CONFIG;
    const level = LEVELS[this.currentLevelIndex];

    const gridWidth = level.grid[0].length * TILE_SIZE;
    const gridHeight = level.grid.length * TILE_SIZE;
    const offsetX = (CANVAS_WIDTH - gridWidth) / 2;
    const offsetY = (CANVAS_HEIGHT - gridHeight) / 2 + 50;

    const targetX = offsetX + this.playerPosition.x * TILE_SIZE + TILE_SIZE / 2;
    const targetY = offsetY + this.playerPosition.y * TILE_SIZE + TILE_SIZE / 2;

    this.player.setPosition(targetX, targetY);

    this.tweens.add({
      targets: this.player,
      scale: 1,
      alpha: 1,
      duration: 200,
      onComplete: () => {
        this.isAnimating = false;
        this.checkWinCondition();
      }
    });
  }

  private checkWinCondition(): void {
    if (
      this.playerPosition.x === this.goalPosition.x &&
      this.playerPosition.y === this.goalPosition.y
    ) {
      this.isComplete = true;
      this.showCompleteOverlay();
    }
  }

  private undo(): void {
    if (this.isAnimating || this.isComplete) {
      return;
    }

    if (!this.historyManager.canUndo()) {
      return;
    }

    try {
      const entry = this.historyManager.undo();
      this.playerPosition = entry.playerPosition;
      this.moveCount = entry.moveCount;

      const { TILE_SIZE, CANVAS_WIDTH, CANVAS_HEIGHT } = GAME_CONFIG;
      const level = LEVELS[this.currentLevelIndex];

      const gridWidth = level.grid[0].length * TILE_SIZE;
      const gridHeight = level.grid.length * TILE_SIZE;
      const offsetX = (CANVAS_WIDTH - gridWidth) / 2;
      const offsetY = (CANVAS_HEIGHT - gridHeight) / 2 + 50;

      const targetX = offsetX + this.playerPosition.x * TILE_SIZE + TILE_SIZE / 2;
      const targetY = offsetY + this.playerPosition.y * TILE_SIZE + TILE_SIZE / 2;

      this.player.setPosition(targetX, targetY);
      this.updateUI();
    } catch (error) {
      ErrorHandler.handleError(error);
    }
  }

  private resetLevel(): void {
    if (this.isAnimating) {
      return;
    }
    this.loadLevel(this.currentLevelIndex);
  }

  private nextLevel(): void {
    if (this.currentLevelIndex < LEVELS.length - 1) {
      this.loadLevel(this.currentLevelIndex + 1);
    }
  }

  private updateUI(): void {
    this.moveCountText.setText(`步数: ${this.moveCount}`);

    const stars = this.starRating.calculateStars(this.moveCount);
    this.starsText.setText(this.starRating.getRatingText(this.moveCount));

    const isUndoable = this.historyManager.canUndo();
    this.undoButton.setColor(isUndoable ? '#4ecdc4' : '#666666');
  }

  private showCompleteOverlay(): void {
    const { CANVAS_WIDTH, CANVAS_HEIGHT } = GAME_CONFIG;
    const stars = this.starRating.calculateStars(this.moveCount);

    this.completeOverlay = this.add.container(0, 0);

    const overlay = this.add.rectangle(
      CANVAS_WIDTH / 2,
      CANVAS_HEIGHT / 2,
      CANVAS_WIDTH,
      CANVAS_HEIGHT,
      0x000000,
      0.8
    );
    this.completeOverlay.add(overlay);

    const title = this.add.text(CANVAS_WIDTH / 2, CANVAS_HEIGHT / 2 - 100, '关卡完成！', {
      fontSize: '40px',
      color: '#4ecdc4'
    }).setOrigin(0.5);
    this.completeOverlay.add(title);

    const starsDisplay = this.add.text(CANVAS_WIDTH / 2, CANVAS_HEIGHT / 2 - 30, '', {
      fontSize: '60px',
      color: '#ffd700'
    }).setOrigin(0.5);
    starsDisplay.setText('★'.repeat(stars) + '☆'.repeat(3 - stars));
    this.completeOverlay.add(starsDisplay);

    const description = this.add.text(CANVAS_WIDTH / 2, CANVAS_HEIGHT / 2 + 40, '', {
      fontSize: '24px',
      color: '#fff'
    }).setOrigin(0.5);
    description.setText(this.starRating.getStarDescription(stars));
    this.completeOverlay.add(description);

    const moveInfo = this.add.text(CANVAS_WIDTH / 2, CANVAS_HEIGHT / 2 + 80, '', {
      fontSize: '18px',
      color: '#aaa'
    }).setOrigin(0.5);
    moveInfo.setText(`总步数: ${this.moveCount} | 三星要求: ${this.starRating.getThreeStarThreshold()}步内`);
    this.completeOverlay.add(moveInfo);

    const restartBtn = this.add.text(CANVAS_WIDTH / 2 - 100, CANVAS_HEIGHT / 2 + 140, '重玩', {
      fontSize: '24px',
      color: '#ff6b6b'
    })
      .setOrigin(0.5)
      .setInteractive({ useHandCursor: true })
      .on('pointerdown', () => this.resetLevel());
    this.completeOverlay.add(restartBtn);

    if (this.currentLevelIndex < LEVELS.length - 1) {
      const nextBtn = this.add.text(CANVAS_WIDTH / 2 + 100, CANVAS_HEIGHT / 2 + 140, '下一关', {
        fontSize: '24px',
        color: '#4ecdc4'
      })
        .setOrigin(0.5)
        .setInteractive({ useHandCursor: true })
        .on('pointerdown', () => this.nextLevel());
      this.completeOverlay.add(nextBtn);
    }

    this.nextLevelButton.setVisible(this.currentLevelIndex < LEVELS.length - 1);
  }

  private hideCompleteOverlay(): void {
    if (this.completeOverlay) {
      this.completeOverlay.destroy();
      this.completeOverlay = undefined!;
    }
    this.nextLevelButton.setVisible(false);
  }
}
