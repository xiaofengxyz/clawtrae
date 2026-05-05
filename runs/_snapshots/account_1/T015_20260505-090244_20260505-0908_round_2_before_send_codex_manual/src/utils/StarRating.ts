import { StarRatingConfig, PuzzleError } from '../types';

export class StarRating {
  private config: StarRatingConfig;

  constructor(config: StarRatingConfig) {
    if (config.threeStar > config.twoStar) {
      throw new PuzzleError('level_error', '三星步数不能大于两星步数', {
        threeStar: config.threeStar,
        twoStar: config.twoStar
      });
    }
    this.config = config;
  }

  calculateStars(moveCount: number): number {
    if (moveCount < 0) {
      throw new PuzzleError('invalid_move', '步数不能为负数', {
        moveCount
      });
    }

    if (moveCount <= this.config.threeStar) {
      return 3;
    } else if (moveCount <= this.config.twoStar) {
      return 2;
    } else {
      return 1;
    }
  }

  getStarDescription(stars: number): string {
    switch (stars) {
      case 3:
        return '完美通关！';
      case 2:
        return '很好！';
      case 1:
        return '通过了！';
      default:
        return '未完成';
    }
  }

  getThreeStarThreshold(): number {
    return this.config.threeStar;
  }

  getTwoStarThreshold(): number {
    return this.config.twoStar;
  }

  getRatingText(moveCount: number): string {
    const stars = this.calculateStars(moveCount);
    const description = this.getStarDescription(stars);
    return `${'★'.repeat(stars)}${'☆'.repeat(3 - stars)} - ${description}`;
  }
}
