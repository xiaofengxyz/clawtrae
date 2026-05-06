import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import {
  createMockDifferenceItem,
  createMockAttachment,
  createMockProcessingRule,
  createMockBatchSuccessResult,
  createMockBatchPartialResult,
  createMockBatchFailureResult,
  createMultipleDifferences,
  createMockDifferencesForTesting,
  createMockRulesForTesting,
  mockFetchResponse,
  mockFetchError,
} from './testData';
import { ProcessingStatus, BatchOperationResult } from '../types';

describe('测试数据生成器', () => {
  describe('createMockDifferenceItem', () => {
    it('应该创建默认的差异项', () => {
      const item = createMockDifferenceItem();
      
      expect(item.id).toMatch(/^diff-/);
      expect(item.transactionId).toMatch(/^txn-/);
      expect(item.description).toBe('测试交易记录');
      expect(item.status).toBe('pending');
      expect(item.attachments).toEqual([]);
    });

    it('应该允许覆盖默认属性', () => {
      const customItem = createMockDifferenceItem({
        id: 'custom-id',
        status: 'resolved',
        amount: 9999,
        description: '自定义描述',
      });
      
      expect(customItem.id).toBe('custom-id');
      expect(customItem.status).toBe('resolved');
      expect(customItem.amount).toBe(9999);
      expect(customItem.description).toBe('自定义描述');
    });
  });

  describe('createMockAttachment', () => {
    it('应该创建默认的附件', () => {
      const attachment = createMockAttachment();
      
      expect(attachment.id).toMatch(/^att-/);
      expect(attachment.name).toBe('test-invoice.pdf');
      expect(attachment.type).toBe('invoice');
      expect(attachment.size).toBe(102400);
    });

    it('应该允许覆盖附件属性', () => {
      const customAttachment = createMockAttachment({
        name: 'custom-file.docx',
        type: 'contract',
        size: 204800,
      });
      
      expect(customAttachment.name).toBe('custom-file.docx');
      expect(customAttachment.type).toBe('contract');
      expect(customAttachment.size).toBe(204800);
    });
  });

  describe('createMockProcessingRule', () => {
    it('应该创建默认的处理规则', () => {
      const rule = createMockProcessingRule();
      
      expect(rule.id).toMatch(/^rule-/);
      expect(rule.name).toBe('测试规则');
      expect(rule.isActive).toBe(true);
      expect(rule.action.type).toBe('mark_ignored');
      expect(rule.action.targetStatus).toBe('ignored');
    });

    it('应该允许覆盖规则属性', () => {
      const customRule = createMockProcessingRule({
        id: 'rule-custom',
        name: '自定义规则',
        isActive: false,
        action: {
          type: 'mark_resolved',
          targetStatus: 'resolved',
        },
      });
      
      expect(customRule.id).toBe('rule-custom');
      expect(customRule.name).toBe('自定义规则');
      expect(customRule.isActive).toBe(false);
      expect(customRule.action.type).toBe('mark_resolved');
      expect(customRule.action.targetStatus).toBe('resolved');
    });
  });

  describe('createMultipleDifferences', () => {
    it('应该创建指定数量的差异项', () => {
      const items = createMultipleDifferences(5);
      
      expect(items.length).toBe(5);
      items.forEach((item, index) => {
        expect(item.id).toBe(`diff-${index + 1}`);
        expect(item.transactionId).toBe(`txn-${1001 + index}`);
        expect(item.status).toBe('pending');
      });
    });

    it('应该创建0个差异项', () => {
      const items = createMultipleDifferences(0);
      expect(items.length).toBe(0);
    });
  });

  describe('createMockDifferencesForTesting', () => {
    it('应该创建预定义的测试差异项', () => {
      const items = createMockDifferencesForTesting();
      
      expect(items.length).toBe(5);
      expect(items[0].id).toBe('diff-1');
      expect(items[0].status).toBe('pending');
      expect(items[1].status).toBe('pending');
      expect(items[2].status).toBe('resolved');
      expect(items[3].status).toBe('ignored');
      expect(items[4].status).toBe('processing');
    });
  });

  describe('createMockRulesForTesting', () => {
    it('应该创建预定义的测试规则', () => {
      const rules = createMockRulesForTesting();
      
      expect(rules.length).toBe(3);
      expect(rules[0].name).toBe('自动标记小额差异');
      expect(rules[0].isActive).toBe(true);
      expect(rules[1].name).toBe('标记重复记录');
      expect(rules[1].isActive).toBe(true);
      expect(rules[2].name).toBe('待处理标记');
      expect(rules[2].isActive).toBe(false);
    });
  });
});

describe('批量操作结果生成器', () => {
  describe('createMockBatchSuccessResult', () => {
    it('应该创建成功的批量操作结果', () => {
      const result = createMockBatchSuccessResult(5);
      
      expect(result.success).toBe(true);
      expect(result.processed).toBe(5);
      expect(result.failed).toBe(0);
      expect(result.errors).toEqual([]);
    });

    it('应该默认创建处理2条记录的成功结果', () => {
      const result = createMockBatchSuccessResult();
      
      expect(result.success).toBe(true);
      expect(result.processed).toBe(5);
    });
  });

  describe('createMockBatchPartialResult', () => {
    it('应该创建部分成功的批量操作结果', () => {
      const result = createMockBatchPartialResult(3, 2, ['id-1', 'id-2']);
      
      expect(result.success).toBe(false);
      expect(result.processed).toBe(3);
      expect(result.failed).toBe(2);
      expect(result.errors.length).toBe(2);
      expect(result.errors[0].itemId).toBe('id-1');
      expect(result.errors[1].itemId).toBe('id-2');
    });
  });

  describe('createMockBatchFailureResult', () => {
    it('应该创建完全失败的批量操作结果', () => {
      const result = createMockBatchFailureResult(3, ['id-1', 'id-2', 'id-3']);
      
      expect(result.success).toBe(false);
      expect(result.processed).toBe(0);
      expect(result.failed).toBe(3);
      expect(result.errors.length).toBe(3);
    });
  });
});

describe('Mock Fetch 工具', () => {
  describe('mockFetchResponse', () => {
    it('应该创建成功的 fetch 响应', async () => {
      const testData = { key: 'value', items: [1, 2, 3] };
      const response = await mockFetchResponse(testData);
      
      expect(response.ok).toBe(true);
      expect(response.status).toBe(200);
      
      const json = await response.json();
      expect(json).toEqual(testData);
    });

    it('应该允许指定状态码', async () => {
      const response = await mockFetchResponse({}, false, 400);
      
      expect(response.ok).toBe(false);
      expect(response.status).toBe(400);
    });
  });

  describe('mockFetchError', () => {
    it('应该创建错误的 fetch 响应', async () => {
      const response = await mockFetchError(500, 'Internal Server Error');
      
      expect(response.ok).toBe(false);
      expect(response.status).toBe(500);
      expect(response.statusText).toBe('Internal Server Error');
    });

    it('应该默认创建 500 错误', async () => {
      const response = await mockFetchError();
      
      expect(response.ok).toBe(false);
      expect(response.status).toBe(500);
    });
  });
});

describe('数据一致性测试', () => {
  it('createMockDifferenceItem 应该生成一致的类型', () => {
    const item = createMockDifferenceItem();
    
    expect(typeof item.id).toBe('string');
    expect(typeof item.transactionId).toBe('string');
    expect(typeof item.description).toBe('string');
    expect(typeof item.amount).toBe('number');
    expect(typeof item.differenceType).toBe('string');
    expect(typeof item.accountType).toBe('string');
    expect(typeof item.transactionDate).toBe('string');
    expect(typeof item.status).toBe('string');
    expect(Array.isArray(item.attachments)).toBe(true);
    expect(typeof item.createdAt).toBe('string');
    expect(typeof item.updatedAt).toBe('string');
  });

  it('createMockBatchSuccessResult 应该符合 BatchOperationResult 接口', () => {
    const result = createMockBatchSuccessResult(10);
    
    expect(typeof result.success).toBe('boolean');
    expect(typeof result.processed).toBe('number');
    expect(typeof result.failed).toBe('number');
    expect(Array.isArray(result.errors)).toBe(true);
  });

  it('createMockBatchFailureResult 应该包含正确的错误信息', () => {
    const ids = ['id-1', 'id-2', 'id-3'];
    const result = createMockBatchFailureResult(3, ids);
    
    result.errors.forEach((error, index) => {
      expect(error.itemId).toBe(ids[index]);
      expect(error.error).toContain(`服务器错误 ${index + 1}`);
    });
  });
});

describe('边界情况测试', () => {
  it('createMultipleDifferences 应该正确处理 0 个项目', () => {
    const items = createMultipleDifferences(0);
    expect(items).toEqual([]);
    expect(items.length).toBe(0);
  });

  it('createMockBatchPartialResult 应该正确处理 0 个成功项目', () => {
    const result = createMockBatchPartialResult(0, 3, ['id-1', 'id-2', 'id-3']);
    expect(result.success).toBe(false);
    expect(result.processed).toBe(0);
    expect(result.failed).toBe(3);
  });

  it('createMockBatchPartialResult 应该正确处理 0 个失败项目', () => {
    const result = createMockBatchPartialResult(3, 0, []);
    expect(result.success).toBe(false);
    expect(result.processed).toBe(3);
    expect(result.failed).toBe(0);
    expect(result.errors).toEqual([]);
  });
});
