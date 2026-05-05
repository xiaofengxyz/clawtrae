import { describe, it, expect } from 'vitest';
import { StarRating } from '../src/utils/StarRating';
import { PuzzleError } from '../src/types';

describe('StarRating', () => {
  describe('初始化验证', () => {
    it('应该能够正确初始化有效配置', () => {
      const rating = new StarRating({ threeStar: 5, twoStar: 8 });
      expect(rating).toBeDefined();
    });

    it('三星步数等于两星步数应该允许', () => {
      const rating = new StarRating({ threeStar: 5, twoStar: 5 });
      expect(rating).toBeDefined();
    });

    it('三星步数大于两星步数应该抛出错误', () => {
      expect(() => new StarRating({ threeStar: 10, twoStar: 5 })).toThrow(PuzzleError);
    });

    it('错误应该有正确的类型和消息', () => {
      try {
        new StarRating({ threeStar: 10, twoStar: 5 });
        expect.fail('应该抛出错误');
      } catch (error) {
        expect(error).toBeInstanceOf(PuzzleError);
        if (error instanceof PuzzleError) {
          expect(error.type).toBe('level_error');
          expect(error.message).toBe('三星步数不能大于两星步数');
          expect(error.details).toEqual({ threeStar: 10, twoStar: 5 });
        }
      }
    });
  });

  describe('三星评分计算', () => {
    it('步数小于三星阈值应该获得三星', () => {
      const rating = new StarRating({ threeStar: 5, twoStar: 8 });
      expect(rating.calculateStars(3)).toBe(3);
    });

    it('步数等于三星阈值应该获得三星', () => {
      const rating = new StarRating({ threeStar: 5, twoStar: 8 });
      expect(rating.calculateStars(5)).toBe(3);
    });

    it('步数超过三星阈值但未超过两星阈值不应获得三星', () => {
      const rating = new StarRating({ threeStar: 5, twoStar: 8 });
      expect(rating.calculateStars(6)).not.toBe(3);
    });
  });

  describe('两星评分计算', () => {
    it('步数在三星和两星阈值之间应该获得两星', () => {
      const rating = new StarRating({ threeStar: 5, twoStar: 8 });
      expect(rating.calculateStars(6)).toBe(2);
      expect(rating.calculateStars(7)).toBe(2);
    });

    it('步数等于两星阈值应该获得两星', () => {
      const rating = new StarRating({ threeStar: 5, twoStar: 8 });
      expect(rating.calculateStars(8)).toBe(2);
    });

    it('步数超过两星阈值不应获得两星', () => {
      const rating = new StarRating({ threeStar: 5, twoStar: 8 });
      expect(rating.calculateStars(9)).not.toBe(2);
    });
  });

  describe('一星评分计算', () => {
    it('步数超过两星阈值应该获得一星', () => {
      const rating = new StarRating({ threeStar: 5, twoStar: 8 });
      expect(rating.calculateStars(9)).toBe(1);
      expect(rating.calculateStars(10)).toBe(1);
      expect(rating.calculateStars(100)).toBe(1);
    });
  });

  describe('边界情况', () => {
    it('0步应该获得三星', () => {
      const rating = new StarRating({ threeStar: 5, twoStar: 8 });
      expect(rating.calculateStars(0)).toBe(3);
    });

    it('负数步数应该抛出错误', () => {
      const rating = new StarRating({ threeStar: 5, twoStar: 8 });
      expect(() => rating.calculateStars(-1)).toThrow(PuzzleError);
    });

    it('负数步数错误应该有正确的类型和消息', () => {
      const rating = new StarRating({ threeStar: 5, twoStar: 8 });
      
      try {
        rating.calculateStars(-5);
        expect.fail('应该抛出错误');
      } catch (error) {
        expect(error).toBeInstanceOf(PuzzleError);
        if (error instanceof PuzzleError) {
          expect(error.type).toBe('invalid_move');
          expect(error.message).toBe('步数不能为负数');
          expect(error.details).toEqual({ moveCount: -5 });
        }
      }
    });

    it('非常大的步数应该仍然返回一星', () => {
      const rating = new StarRating({ threeStar: 5, twoStar: 8 });
      expect(rating.calculateStars(Number.MAX_SAFE_INTEGER)).toBe(1);
    });
  });

  describe('星级描述', () => {
    it('三星描述应该正确', () => {
      const rating = new StarRating({ threeStar: 5, twoStar: 8 });
      expect(rating.getStarDescription(3)).toBe('完美通关！');
    });

    it('两星描述应该正确', () => {
      const rating = new StarRating({ threeStar: 5, twoStar: 8 });
      expect(rating.getStarDescription(2)).toBe('很好！');
    });

    it('一星描述应该正确', () => {
      const rating = new StarRating({ threeStar: 5, twoStar: 8 });
      expect(rating.getStarDescription(1)).toBe('通过了！');
    });

    it('无效星级应该返回未完成', () => {
      const rating = new StarRating({ threeStar: 5, twoStar: 8 });
      expect(rating.getStarDescription(0)).toBe('未完成');
      expect(rating.getStarDescription(4)).toBe('未完成');
      expect(rating.getStarDescription(-1)).toBe('未完成');
    });
  });

  describe('阈值获取方法', () => {
    it('getThreeStarThreshold 应该返回正确的阈值', () => {
      const rating = new StarRating({ threeStar: 5, twoStar: 8 });
      expect(rating.getThreeStarThreshold()).toBe(5);
    });

    it('getTwoStarThreshold 应该返回正确的阈值', () => {
      const rating = new StarRating({ threeStar: 5, twoStar: 8 });
      expect(rating.getTwoStarThreshold()).toBe(8);
    });
  });

  describe('评分文本', () => {
    it('三星评分文本应该正确格式化', () => {
      const rating = new StarRating({ threeStar: 5, twoStar: 8 });
      expect(rating.getRatingText(3)).toBe('★★★ - 完美通关！');
    });

    it('两星评分文本应该正确格式化', () => {
      const rating = new StarRating({ threeStar: 5, twoStar: 8 });
      expect(rating.getRatingText(6)).toBe('★★☆ - 很好！');
    });

    it('一星评分文本应该正确格式化', () => {
      const rating = new StarRating({ threeStar: 5, twoStar: 8 });
      expect(rating.getRatingText(9)).toBe('★☆☆ - 通过了！');
    });

    it('阈值边界应该正确', () => {
      const rating = new StarRating({ threeStar: 5, twoStar: 8 });
      
      expect(rating.getRatingText(5)).toBe('★★★ - 完美通关！');
      expect(rating.getRatingText(8)).toBe('★★☆ - 很好！');
      expect(rating.getRatingText(9)).toBe('★☆☆ - 通过了！');
    });
  });

  describe('实际关卡配置测试', () => {
    it('关卡1配置应该正确计算星级', () => {
      const rating = new StarRating({ threeStar: 5, twoStar: 8 });
      
      expect(rating.calculateStars(5)).toBe(3);
      expect(rating.calculateStars(8)).toBe(2);
      expect(rating.calculateStars(9)).toBe(1);
    });

    it('关卡2配置应该正确计算星级', () => {
      const rating = new StarRating({ threeStar: 6, twoStar: 10 });
      
      expect(rating.calculateStars(6)).toBe(3);
      expect(rating.calculateStars(10)).toBe(2);
      expect(rating.calculateStars(11)).toBe(1);
    });

    it('关卡3配置应该正确计算星级', () => {
      const rating = new StarRating({ threeStar: 8, twoStar: 14 });
      
      expect(rating.calculateStars(8)).toBe(3);
      expect(rating.calculateStars(14)).toBe(2);
      expect(rating.calculateStars(15)).toBe(1);
    });
  });

  describe('边缘配置测试', () => {
    it('相同阈值配置应该正确工作', () => {
      const rating = new StarRating({ threeStar: 5, twoStar: 5 });
      
      expect(rating.calculateStars(5)).toBe(3);
      expect(rating.calculateStars(6)).toBe(1);
    });

    it('大数值配置应该正确工作', () => {
      const rating = new StarRating({ threeStar: 100, twoStar: 200 });
      
      expect(rating.calculateStars(100)).toBe(3);
      expect(rating.calculateStars(150)).toBe(2);
      expect(rating.calculateStars(200)).toBe(2);
      expect(rating.calculateStars(201)).toBe(1);
    });
  });
});
