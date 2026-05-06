'use client';

import { useState, useEffect } from 'react';
import { ProfileChangeStatus } from '@prisma/client';
import { getProfileChangeStatusLabel } from '../../../lib/state-machine';

const MOCK_USER_ID = 'user-1';
const MOCK_ROLE = 'ADMIN';

type MockProfileChangeListItem = {
  id: string;
  requestTitle: string;
  status: ProfileChangeStatus;
  createdAt: Date;
  submittedAt: Date | null;
  reviewedAt: Date | null;
  user: {
    name: string;
  };
};

const mockProfileChanges: MockProfileChangeListItem[] = [
  {
    id: 'profile-change-1',
    requestTitle: '联系信息变更申请',
    status: ProfileChangeStatus.DRAFT,
    createdAt: new Date('2026-05-03'),
    submittedAt: null,
    reviewedAt: null,
    user: { name: '张三' },
  },
  {
    id: 'profile-change-2',
    requestTitle: '银行账户信息变更',
    status: ProfileChangeStatus.SUBMITTED,
    createdAt: new Date('2026-05-01'),
    submittedAt: new Date('2026-05-02'),
    reviewedAt: null,
    user: { name: '李四' },
  },
  {
    id: 'profile-change-3',
    requestTitle: '资质信息更新',
    status: ProfileChangeStatus.UNDER_REVIEW,
    createdAt: new Date('2026-04-28'),
    submittedAt: new Date('2026-04-29'),
    reviewedAt: new Date('2026-04-30'),
    user: { name: '王五' },
  },
  {
    id: 'profile-change-4',
    requestTitle: '公司地址变更',
    status: ProfileChangeStatus.APPROVED,
    createdAt: new Date('2026-04-20'),
    submittedAt: new Date('2026-04-21'),
    reviewedAt: new Date('2026-04-22'),
    user: { name: '赵六' },
  },
  {
    id: 'profile-change-5',
    requestTitle: '法定代表人变更',
    status: ProfileChangeStatus.REJECTED,
    createdAt: new Date('2026-04-15'),
    submittedAt: new Date('2026-04-16'),
    reviewedAt: new Date('2026-04-17'),
    user: { name: '钱七' },
  },
];

export default function ProfileChangeListPage() {
  const [profileChanges, setProfileChanges] = useState<MockProfileChangeListItem[]>([]);
  const [filterStatus, setFilterStatus] = useState<ProfileChangeStatus | 'ALL'>('ALL');
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  useEffect(() => {
    setTimeout(() => {
      setProfileChanges(mockProfileChanges);
      setLoading(false);
    }, 500);
  }, []);

  const showMessage = (type: 'success' | 'error', text: string) => {
    setMessage({ type, text });
    setTimeout(() => setMessage(null), 3000);
  };

  const filteredProfileChanges = filterStatus === 'ALL' 
    ? profileChanges 
    : profileChanges.filter(p => p.status === filterStatus);

  const getStatusBadgeClass = (status: ProfileChangeStatus) => {
    return `status-${status.toLowerCase().replace('_', '-')}`;
  };

  const formatDate = (date: Date | null) => {
    if (!date) return '-';
    return new Date(date).toLocaleDateString('zh-CN');
  };

  if (loading) {
    return (
      <div className="container">
        <h1 style={{ marginBottom: '2rem', color: '#1e3a5f' }}>资料变更申请列表</h1>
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
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
        <h1 style={{ color: '#1e3a5f' }}>资料变更申请列表</h1>
        <a href="/profile-change" className="btn btn-primary">
          新建申请
        </a>
      </div>

      {message && (
        <div className={`alert alert-${message.type}`}>
          {message.text}
        </div>
      )}

      <div className="card">
        <div className="tabs" style={{ marginBottom: '1rem' }}>
          <div 
            className={`tab ${filterStatus === 'ALL' ? 'active' : ''}`}
            onClick={() => setFilterStatus('ALL')}
          >
            全部 ({profileChanges.length})
          </div>
          {Object.values(ProfileChangeStatus).map(status => (
            <div 
              key={status}
              className={`tab ${filterStatus === status ? 'active' : ''}`}
              onClick={() => setFilterStatus(status)}
            >
              {getProfileChangeStatusLabel(status)} ({profileChanges.filter(p => p.status === status).length})
            </div>
          ))}
        </div>

        {filteredProfileChanges.length === 0 ? (
          <div style={{ textAlign: 'center', padding: '2rem', color: '#6c757d' }}>
            暂无数据
          </div>
        ) : (
          <table className="table">
            <thead>
              <tr>
                <th>申请标题</th>
                <th>状态</th>
                <th>创建人</th>
                <th>创建时间</th>
                <th>提交时间</th>
                <th>操作</th>
              </tr>
            </thead>
            <tbody>
              {filteredProfileChanges.map(profileChange => (
                <tr key={profileChange.id}>
                  <td>{profileChange.requestTitle || '-'}</td>
                  <td>
                    <span className={`status-badge ${getStatusBadgeClass(profileChange.status)}`}>
                      {getProfileChangeStatusLabel(profileChange.status)}
                    </span>
                  </td>
                  <td>{profileChange.user.name}</td>
                  <td>{formatDate(profileChange.createdAt)}</td>
                  <td>{formatDate(profileChange.submittedAt)}</td>
                  <td>
                    <div className="actions">
                      <a 
                        href={`/profile-change/${profileChange.id}`}
                        className="btn btn-secondary"
                        style={{ padding: '0.5rem 1rem', fontSize: '0.875rem' }}
                      >
                        查看详情
                      </a>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      <div className="card">
        <h2 className="card-title">状态说明</h2>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(250px, 1fr))', gap: '1rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <span className="status-badge status-draft">草稿</span>
            <span style={{ color: '#6c757d', fontSize: '0.875rem' }}>正在填写，可编辑</span>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <span className="status-badge status-submitted">已提交</span>
            <span style={{ color: '#6c757d', fontSize: '0.875rem' }}>等待审核员处理</span>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <span className="status-badge status-under-review">审核中</span>
            <span style={{ color: '#6c757d', fontSize: '0.875rem' }}>审核员正在审核</span>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <span className="status-badge status-approved">已通过</span>
            <span style={{ color: '#6c757d', fontSize: '0.875rem' }}>审核通过，变更生效</span>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <span className="status-badge status-rejected">已驳回</span>
            <span style={{ color: '#6c757d', fontSize: '0.875rem' }}>需要修改后重新提交</span>
          </div>
        </div>
      </div>
    </div>
  );
}
