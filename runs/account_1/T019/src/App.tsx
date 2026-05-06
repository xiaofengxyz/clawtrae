import React, { useEffect } from 'react';
import { useDashboardStore } from './state/useDashboardStore';
import { DifferenceGroups } from './components/DifferenceGroups';
import { AttachmentPreview } from './components/AttachmentPreview';
import { BatchActions } from './components/BatchActions';
import { Toast } from './components/Toast';

export default function App() {
  const {
    fetchDifferences,
    fetchProcessingRules,
    selected,
    isLoadingDifferences,
    differenceError,
    groupedDifferences,
  } = useDashboardStore();

  useEffect(() => {
    fetchDifferences();
    fetchProcessingRules();
  }, [fetchDifferences, fetchProcessingRules]);

  const getStatusSummary = () => {
    const summary: Record<string, { count: number; amount: number }> = {};
    groupedDifferences.forEach((group) => {
      if (group.groupType === 'status') {
        summary[group.groupKey] = {
          count: group.count,
          amount: group.totalAmount,
        };
      }
    });
    return summary;
  };

  const formatCurrency = (amount: number): string => {
    return new Intl.NumberFormat('zh-CN', {
      style: 'currency',
      currency: 'CNY',
    }).format(amount);
  };

  return (
    <div style={{ minHeight: '100vh', backgroundColor: '#f9fafb' }}>
      <header
        style={{
          backgroundColor: 'white',
          borderBottom: '1px solid #e5e7eb',
          padding: '1rem 2rem',
          boxShadow: '0 1px 3px rgba(0, 0, 0, 0.1)',
        }}
      >
        <div
          style={{
            maxWidth: '1400px',
            margin: '0 auto',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
          }}
        >
          <div>
            <h1
              style={{
                margin: 0,
                fontSize: '1.5rem',
                fontWeight: 700,
                color: '#1f2937',
              }}
            >
              财务对账系统
            </h1>
            <p
              style={{
                margin: '0.25rem 0 0 0',
                fontSize: '0.875rem',
                color: '#6b7280',
              }}
            >
              差异管理 · 附件预览 · 批量处理
            </p>
          </div>
          {selected && (
            <div
              style={{
                padding: '0.5rem 1rem',
                backgroundColor: '#dbeafe',
                color: '#1e40af',
                borderRadius: '0.375rem',
                fontSize: '0.875rem',
              }}
            >
              已选择: {selected}
            </div>
          )}
        </div>
      </header>

      <main
        style={{
          maxWidth: '1400px',
          margin: '0 auto',
          padding: '2rem',
        }}
      >
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
            gap: '1rem',
            marginBottom: '2rem',
          }}
        >
          <StatCard
            title="总差异数"
            value={groupedDifferences.reduce((sum, g) => sum + g.count, 0).toString()}
            icon="📊"
            bgColor="#eff6ff"
            textColor="#1e40af"
          />
          <StatCard
            title="总差异金额"
            value={formatCurrency(groupedDifferences.reduce((sum, g) => sum + g.totalAmount, 0))}
            icon="💰"
            bgColor="#fef3c7"
            textColor="#92400e"
          />
          <StatCard
            title="待处理"
            value={groupedDifferences
              .find((g) => g.groupKey === 'pending')
              ?.count?.toString() || '0'}
            icon="⏳"
            bgColor="#fef3c7"
            textColor="#92400e"
          />
          <StatCard
            title="已解决"
            value={groupedDifferences
              .find((g) => g.groupKey === 'resolved')
              ?.count?.toString() || '0'}
            icon="✅"
            bgColor="#d1fae5"
            textColor="#065f46"
          />
        </div>

        {isLoadingDifferences ? (
          <div
            style={{
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              padding: '4rem',
              color: '#6b7280',
            }}
          >
            <div style={{ fontSize: '3rem', marginBottom: '1rem' }}>⏳</div>
            <div>加载中...</div>
          </div>
        ) : differenceError ? (
          <div
            style={{
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              padding: '4rem',
              color: '#ef4444',
            }}
          >
            <div style={{ fontSize: '3rem', marginBottom: '1rem' }}>⚠️</div>
            <div style={{ marginBottom: '0.5rem' }}>加载失败</div>
            <div style={{ fontSize: '0.875rem', color: '#6b7280' }}>{differenceError}</div>
            <button
              onClick={() => fetchDifferences()}
              style={{
                marginTop: '1rem',
                padding: '0.5rem 1.5rem',
                backgroundColor: '#3b82f6',
                color: 'white',
                border: 'none',
                borderRadius: '0.375rem',
                cursor: 'pointer',
                fontSize: '0.875rem',
              }}
            >
              重新加载
            </button>
          </div>
        ) : (
          <div
            style={{
              backgroundColor: 'white',
              borderRadius: '0.75rem',
              boxShadow: '0 1px 3px rgba(0, 0, 0, 0.1)',
              padding: '1.5rem',
            }}
          >
            <DifferenceGroups />
          </div>
        )}
      </main>

      <AttachmentPreview />

      <BatchActions />

      <Toast />
    </div>
  );
}

interface StatCardProps {
  title: string;
  value: string;
  icon: string;
  bgColor: string;
  textColor: string;
}

function StatCard({ title, value, icon, bgColor, textColor }: StatCardProps) {
  return (
    <div
      style={{
        backgroundColor: 'white',
        borderRadius: '0.75rem',
        padding: '1.25rem',
        boxShadow: '0 1px 3px rgba(0, 0, 0, 0.1)',
        display: 'flex',
        alignItems: 'center',
        gap: '1rem',
      }}
    >
      <div
        style={{
          width: '3rem',
          height: '3rem',
          borderRadius: '0.75rem',
          backgroundColor: bgColor,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          fontSize: '1.5rem',
        }}
      >
        {icon}
      </div>
      <div>
        <div
          style={{
            fontSize: '0.75rem',
            color: '#6b7280',
            marginBottom: '0.25rem',
          }}
        >
          {title}
        </div>
        <div
          style={{
            fontSize: '1.25rem',
            fontWeight: 700,
            color: textColor,
          }}
        >
          {value}
        </div>
      </div>
    </div>
  );
}
