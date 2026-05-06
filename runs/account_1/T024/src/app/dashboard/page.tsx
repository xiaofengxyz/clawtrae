'use client';

import { useState, useEffect } from 'react';
import { OnboardingStatus } from '@prisma/client';
import { getStatusLabel } from '../../lib/state-machine';

const MOCK_USER_ID = 'user-1';
const MOCK_ROLE = 'MEMBER';

export default function DashboardPage() {
  const [stats, setStats] = useState({
    total: 0,
    draft: 0,
    submitted: 0,
    underReview: 0,
    approved: 0,
    rejected: 0,
  });
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const mockStats = {
      total: 12,
      draft: 3,
      submitted: 2,
      underReview: 4,
      approved: 2,
      rejected: 1,
    };
    setTimeout(() => {
      setStats(mockStats);
      setLoading(false);
    }, 500);
  }, []);

  const statusCounts = [
    { status: OnboardingStatus.DRAFT, count: stats.draft, label: getStatusLabel(OnboardingStatus.DRAFT), color: '#e2e8f0' },
    { status: OnboardingStatus.SUBMITTED, count: stats.submitted, label: getStatusLabel(OnboardingStatus.SUBMITTED), color: '#dbeafe' },
    { status: OnboardingStatus.UNDER_REVIEW, count: stats.underReview, label: getStatusLabel(OnboardingStatus.UNDER_REVIEW), color: '#fef3c7' },
    { status: OnboardingStatus.APPROVED, count: stats.approved, label: getStatusLabel(OnboardingStatus.APPROVED), color: '#d1fae5' },
    { status: OnboardingStatus.REJECTED, count: stats.rejected, label: getStatusLabel(OnboardingStatus.REJECTED), color: '#fee2e2' },
  ];

  if (loading) {
    return (
      <div className="container">
        <h1 style={{ marginBottom: '2rem', color: '#1e3a5f' }}>仪表盘</h1>
        <div className="card">
          <div style={{ textAlign: 'center', padding: '2rem' }}>
            <div className="loading" style={{ width: '40px', height: '40px' }}></div>
            <p style={{ marginTop: '1rem', color: '#6c757d' }}>加载中...</p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="container">
      <h1 style={{ marginBottom: '2rem', color: '#1e3a5f' }}>仪表盘</h1>

      <div className="card">
        <h2 className="card-title">入驻申请概览</h2>
        <div style={{ 
          display: 'grid', 
          gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
          gap: '1rem',
          marginTop: '1rem'
        }}>
          <div style={{ 
            background: '#1e3a5f', 
            color: 'white', 
            padding: '1.5rem', 
            borderRadius: '8px',
            textAlign: 'center'
          }}>
            <div style={{ fontSize: '2rem', fontWeight: 'bold', marginBottom: '0.5rem' }}>
              {stats.total}
            </div>
            <div style={{ opacity: 0.9 }}>总申请数</div>
          </div>
          {statusCounts.map((item) => (
            <div 
              key={item.status} 
              style={{ 
                background: item.color, 
                padding: '1.5rem', 
                borderRadius: '8px',
                textAlign: 'center'
              }}
            >
              <div style={{ fontSize: '2rem', fontWeight: 'bold', marginBottom: '0.5rem' }}>
                {item.count}
              </div>
              <div>{item.label}</div>
            </div>
          ))}
        </div>
      </div>

      <div className="card">
        <h2 className="card-title">快捷操作</h2>
        <div className="actions" style={{ marginTop: '1rem' }}>
          <a href="/onboarding" className="btn btn-primary">
            新建入驻申请
          </a>
          <a href="/onboarding/list" className="btn btn-secondary">
            查看入驻列表
          </a>
          <a href="/profile-change" className="btn btn-primary">
            新建资料变更
          </a>
          <a href="/profile-change/list" className="btn btn-secondary">
            查看变更列表
          </a>
        </div>
      </div>

      <div className="card">
        <h2 className="card-title">当前用户信息</h2>
        <div style={{ marginTop: '1rem' }}>
          <p><strong>用户ID:</strong> {MOCK_USER_ID}</p>
          <p><strong>角色:</strong> {MOCK_ROLE}</p>
          <p style={{ marginTop: '1rem', color: '#6c757d', fontSize: '0.875rem' }}>
            注意: 这是一个模拟用户。在实际应用中，用户信息应该从认证系统获取。
          </p>
        </div>
      </div>
    </div>
  );
}
