import Phaser from 'phaser';
import { GameScene } from './scenes/GameScene';
import { GAME_CONFIG } from './config/game';
import { ErrorHandler } from './utils/ErrorHandler';

const config: Phaser.Types.Core.GameConfig = {
  type: Phaser.AUTO,
  width: GAME_CONFIG.CANVAS_WIDTH,
  height: GAME_CONFIG.CANVAS_HEIGHT,
  parent: 'game-container',
  backgroundColor: GAME_CONFIG.GRID_COLOR,
  scene: [GameScene],
  scale: {
    mode: Phaser.Scale.FIT,
    autoCenter: Phaser.Scale.CENTER_BOTH
  }
};

ErrorHandler.subscribe((error) => {
  console.error(`[游戏错误] ${error.type}: ${error.message}`);
  if (error.details) {
    console.error('详情:', error.details);
  }
});

try {
  new Phaser.Game(config);
} catch (error) {
  ErrorHandler.handleError(error);
}

export default config;
