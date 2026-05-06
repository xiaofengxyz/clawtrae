import {
  DifferenceItem,
  DifferenceGroup,
  GroupType,
  Attachment,
  ProcessingRule,
  BatchOperationResult,
  ProcessingStatus,
} from '../types';

export async function requestJson(path: string, options?: RequestInit) {
  const res = await fetch(path, options);
  if (!res.ok) {
    const errorText = await res.text().catch(() => '');
    throw new Error(`HTTP ${res.status}: ${errorText || res.statusText}`);
  }
  return res.json();
}

export const differenceApi = {
  async getDifferences(): Promise<DifferenceItem[]> {
    try {
      return await requestJson('/api/differences');
    } catch (error) {
      if (error instanceof Error) {
        throw new Error(`获取差异列表失败: ${error.message}`);
      }
      throw new Error('获取差异列表失败');
    }
  },

  async getDifferenceById(id: string): Promise<DifferenceItem> {
    try {
      return await requestJson(`/api/differences/${id}`);
    } catch (error) {
      if (error instanceof Error) {
        throw new Error(`获取差异详情失败: ${error.message}`);
      }
      throw new Error('获取差异详情失败');
    }
  },

  async getGroupedDifferences(groupType: GroupType): Promise<DifferenceGroup[]> {
    try {
      return await requestJson(`/api/differences/group?type=${groupType}`);
    } catch (error) {
      if (error instanceof Error) {
        throw new Error(`获取分组差异失败: ${error.message}`);
      }
      throw new Error('获取分组差异失败');
    }
  },

  async updateDifferenceStatus(id: string, status: ProcessingStatus): Promise<DifferenceItem> {
    try {
      return await requestJson(`/api/differences/${id}/status`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ status }),
      });
    } catch (error) {
      if (error instanceof Error) {
        throw new Error(`更新差异状态失败: ${error.message}`);
      }
      throw new Error('更新差异状态失败');
    }
  },

  async batchUpdateStatus(
    ids: string[],
    status: ProcessingStatus
  ): Promise<BatchOperationResult> {
    try {
      return await requestJson('/api/differences/batch/status', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ ids, status }),
      });
    } catch (error) {
      if (error instanceof Error) {
        throw new Error(`批量更新状态失败: ${error.message}`);
      }
      throw new Error('批量更新状态失败');
    }
  },

  async processByRule(ruleId: string, itemIds?: string[]): Promise<BatchOperationResult> {
    try {
      const body: Record<string, unknown> = { ruleId };
      if (itemIds) {
        body.itemIds = itemIds;
      }
      return await requestJson('/api/differences/process-by-rule', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(body),
      });
    } catch (error) {
      if (error instanceof Error) {
        throw new Error(`按规则处理失败: ${error.message}`);
      }
      throw new Error('按规则处理失败');
    }
  },
};

export const attachmentApi = {
  async getAttachmentUrl(attachmentId: string): Promise<string> {
    try {
      const data = await requestJson(`/api/attachments/${attachmentId}/url`);
      return data.url;
    } catch (error) {
      if (error instanceof Error) {
        throw new Error(`获取附件URL失败: ${error.message}`);
      }
      throw new Error('获取附件URL失败');
    }
  },

  async getAttachmentsByDifference(differenceId: string): Promise<Attachment[]> {
    try {
      return await requestJson(`/api/differences/${differenceId}/attachments`);
    } catch (error) {
      if (error instanceof Error) {
        throw new Error(`获取附件列表失败: ${error.message}`);
      }
      throw new Error('获取附件列表失败');
    }
  },

  async downloadAttachment(attachmentId: string): Promise<Blob> {
    try {
      const response = await fetch(`/api/attachments/${attachmentId}/download`);
      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }
      return response.blob();
    } catch (error) {
      if (error instanceof Error) {
        throw new Error(`下载附件失败: ${error.message}`);
      }
      throw new Error('下载附件失败');
    }
  },
};

export const ruleApi = {
  async getProcessingRules(): Promise<ProcessingRule[]> {
    try {
      return await requestJson('/api/rules');
    } catch (error) {
      if (error instanceof Error) {
        throw new Error(`获取处理规则失败: ${error.message}`);
      }
      throw new Error('获取处理规则失败');
    }
  },

  async getRuleById(ruleId: string): Promise<ProcessingRule> {
    try {
      return await requestJson(`/api/rules/${ruleId}`);
    } catch (error) {
      if (error instanceof Error) {
        throw new Error(`获取规则详情失败: ${error.message}`);
      }
      throw new Error('获取规则详情失败');
    }
  },

  async testRule(ruleId: string, itemIds: string[]): Promise<{ matched: string[]; count: number }> {
    try {
      return await requestJson(`/api/rules/${ruleId}/test`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ itemIds }),
      });
    } catch (error) {
      if (error instanceof Error) {
        throw new Error(`测试规则失败: ${error.message}`);
      }
      throw new Error('测试规则失败');
    }
  },
};

export const mockApi = {
  generateMockDifferences(): DifferenceItem[] {
    const differenceTypes: Array<'amount_mismatch' | 'missing_record' | 'duplicate_record' | 'date_mismatch' | 'unknown'> = 
      ['amount_mismatch', 'missing_record', 'duplicate_record', 'date_mismatch', 'unknown'];
    const accountTypes: Array<'bank' | 'ledger'> = ['bank', 'ledger'];
    const statuses: Array<'pending' | 'processing' | 'resolved' | 'ignored'> = ['pending', 'processing', 'resolved', 'ignored'];
    const attachmentTypes: Array<'invoice' | 'receipt' | 'contract' | 'other'> = ['invoice', 'receipt', 'contract', 'other'];
    
    const differences: DifferenceItem[] = [];
    
    for (let i = 1; i <= 20; i++) {
      const hasAttachments = Math.random() > 0.3;
      const attachments: Attachment[] = [];
      
      if (hasAttachments) {
        const attachmentCount = Math.floor(Math.random() * 3) + 1;
        for (let j = 0; j < attachmentCount; j++) {
          attachments.push({
            id: `att-${i}-${j}`,
            name: `附件-${i}-${j}.${['pdf', 'jpg', 'png', 'docx'][Math.floor(Math.random() * 4)]}`,
            type: attachmentTypes[Math.floor(Math.random() * attachmentTypes.length)],
            url: `/mock-attachments/${i}-${j}`,
            size: Math.floor(Math.random() * 5000000) + 100000,
            createdAt: new Date(Date.now() - Math.random() * 30 * 24 * 60 * 60 * 1000).toISOString(),
          });
        }
      }
      
      differences.push({
        id: `diff-${i}`,
        transactionId: `txn-${1000 + i}`,
        description: [
          `转账收入 ${i * 1000} 元`,
          `支出 - 办公用品 ${i * 100} 元`,
          `利息收入 ${i * 50} 元`,
          `手续费支出 ${i * 10} 元`,
        ][Math.floor(Math.random() * 4)],
        amount: (Math.random() > 0.5 ? 1 : -1) * (Math.floor(Math.random() * 10000) + 100),
        differenceType: differenceTypes[Math.floor(Math.random() * differenceTypes.length)],
        accountType: accountTypes[Math.floor(Math.random() * accountTypes.length)],
        transactionDate: new Date(Date.now() - Math.random() * 30 * 24 * 60 * 60 * 1000).toISOString().split('T')[0],
        status: statuses[Math.floor(Math.random() * statuses.length)],
        attachments,
        createdAt: new Date(Date.now() - Math.random() * 30 * 24 * 60 * 60 * 1000).toISOString(),
        updatedAt: new Date(Date.now() - Math.random() * 7 * 24 * 60 * 60 * 1000).toISOString(),
      });
    }
    
    return differences;
  },

  generateMockRules(): ProcessingRule[] {
    return [
      {
        id: 'rule-1',
        name: '自动标记小额差异为已忽略',
        description: '对于金额小于100元的差异，自动标记为已忽略',
        conditions: [
          {
            field: 'amount',
            operator: 'less_than',
            value: 100,
          },
        ],
        action: {
          type: 'mark_ignored',
          targetStatus: 'ignored',
        },
        isActive: true,
      },
      {
        id: 'rule-2',
        name: '自动标记重复记录为已解决',
        description: '对于重复记录类型的差异，自动标记为已解决',
        conditions: [
          {
            field: 'differenceType',
            operator: 'equals',
            value: 'duplicate_record',
          },
        ],
        action: {
          type: 'mark_resolved',
          targetStatus: 'resolved',
        },
        isActive: true,
      },
      {
        id: 'rule-3',
        name: '银行账户待处理差异标记',
        description: '将银行账户类型的待处理差异标记为处理中',
        conditions: [
          {
            field: 'accountType',
            operator: 'equals',
            value: 'bank',
          },
          {
            field: 'status',
            operator: 'equals',
            value: 'pending',
          },
        ],
        action: {
          type: 'assign',
          targetStatus: 'processing',
          assigneeId: 'user-1',
        },
        isActive: false,
      },
    ];
  },
};
