'use client';

import { useState, useEffect, useCallback } from 'react';
import { ProfileChangeStatus, ProfileChangeAction } from '@prisma/client';
import { 
  submitProfileChange,
  reviewProfileChange,
  approveProfileChange,
  rejectProfileChange,
  resubmitProfileChange,
  resolveProfileChangeRejectionReason
} from '../../actions';
import { 
  getProfileChangeStatusLabel, 
  isEditableProfileChangeStatus,
  getProfileChangeActionLabel
} from '../../../lib/state-machine';

const MOCK_USER_ID = 'user-1';
const MOCK_ROLE = 'ADMIN';

type TabType = 'basic' | 'business' | 'qualification' | 'bank' | 'audit';

const tabs: { key: TabType; label: string }[] = [
  { key: 'basic', label: '基本信息' },
  { key: 'business', label: '工商信息' },
  { key: 'qualification', label: '资质信息' },
  { key: 'bank', label: '银行信息' },
  { key: 'audit', label: '审核记录' },
];

type MockProfileChangeDetail = {
  id: string;
  requestTitle: string;
  status: ProfileChangeStatus;
  createdAt: Date;
  submittedAt: Date | null;
  reviewedAt: Date | null;
  approvedAt: Date | null;
  rejectedAt: Date | null;
  createdBy: string;
  basicInfoChanges: {
    contactName: string | null;
    contactPhone: string | null;
    contactEmail: string | null;
    companyAddress: string | null;
  } | null;
  businessInfoChanges: {
    businessLicense: string | null;
    unifiedSocialCode: string | null;
    legalPerson: string | null;
    businessScope: string | null;
  } | null;
  qualificationChanges: {
    roadTransportLicense: string | null;
    vehicleCount: number | null;
    driverCount: number | null;
    serviceArea: string | null;
  } | null;
  bankInfoChanges: {
    bankName: string | null;
    bankAccount: string | null;
    accountName: string | null;
  } | null;
  auditRecords: {
    id: string;
    action: ProfileChangeAction;
    fromStatus: ProfileChangeStatus | null;
    toStatus: ProfileChangeStatus;
    comment: string | null;
    createdAt: Date;
    user: {
      name: string;
    };
  }[];
  rejectionReasons: {
    id: string;
    category: string;
    reason: string;
    suggestion: string | null;
    isResolved: boolean;
    createdAt: Date;
  }[];
  user: {
    name: string;
  };
};

const mockProfileChange: MockProfileChangeDetail = {
  id: 'profile-change-1',
  requestTitle: '银行账户信息变更',
  status: ProfileChangeStatus.SUBMITTED,
  createdAt: new Date('2026-05-01'),
  submittedAt: new Date('2026-05-02'),
  reviewedAt: null,
  approvedAt: null,
  rejectedAt: null,
  createdBy: 'user-1',
  basicInfoChanges: null,
  businessInfoChanges: null,
  qualificationChanges: null,
  bankInfoChanges: {
    bankName: '中国建设银行',
    bankAccount: '6227001234567890',
    accountName: '顺丰速运有限公司',
  },
  auditRecords: [
    {
      id: 'audit-1',
      action: ProfileChangeAction.SUBMIT,
      fromStatus: ProfileChangeStatus.DRAFT,
      toStatus: ProfileChangeStatus.SUBMITTED,
      comment: '提交资料变更申请',
      createdAt: new Date('2026-05-02T10:30:00'),
      user: { name: '张三' },
    },
  ],
  rejectionReasons: [],
  user: { name: '张三' },
};

export default function ProfileChangeDetailPage({ params }: { params: { id: string } }) {
  const [activeTab, setActiveTab] = useState<TabType>('basic');
  const [message, setMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [profileChange, setProfileChange] = useState<MockProfileChangeDetail>(mockProfileChange);
  const [rejectionCategory, setRejectionCategory] = useState('');
  const [rejectionReason, setRejectionReason] = useState('');
  const [rejectionSuggestion, setRejectionSuggestion] = useState('');
  const [rejectionReasonsList, setRejectionReasonsList] = useState<{ category: string; reason: string; suggestion?: string }[]>([]);

  const requestId = params.id;

  useEffect(() => {
    setTimeout(() => {
      setLoading(false);
    }, 500);
  }, [requestId]);

  const showMessage = useCallback((type: 'success' | 'error', text: string) => {
    setMessage({ type, text });
    setTimeout(() => setMessage(null), 3000);
  }, []);

  const formatDate = (date: Date | null) => {
    if (!date) return '-';
    return new Date(date).toLocaleDateString('zh-CN');
  };

  const formatDateTime = (date: Date) => {
    return new Date(date).toLocaleString('zh-CN');
  };

  const handleSubmit = async () => {
    if (!confirm('确定要提交资料变更申请吗？提交后将进入审核流程。')) {
      return;
    }

    setSaving(true);
    try {
      const result = await submitProfileChange(requestId, MOCK_USER_ID);
      if (result.success) {
        showMessage('success', '提交成功，申请已进入审核流程');
        setProfileChange(prev => ({
          ...prev,
          status: ProfileChangeStatus.SUBMITTED,
          submittedAt: new Date(),
        }));
      } else {
        showMessage('error', result.error || '提交失败');
      }
    } catch (err) {
      showMessage('error', '提交失败，请重试');
    } finally {
      setSaving(false);
    }
  };

  const handleReview = async () => {
    setSaving(true);
    try {
      const result = await reviewProfileChange(requestId, MOCK_USER_ID);
      if (result.success) {
        showMessage('success', '已开始审核');
        setProfileChange(prev => ({
          ...prev,
          status: ProfileChangeStatus.UNDER_REVIEW,
          reviewedAt: new Date(),
        }));
      } else {
        showMessage('error', result.error || '操作失败');
      }
    } catch (err) {
      showMessage('error', '操作失败，请重试');
    } finally {
      setSaving(false);
    }
  };

  const handleApprove = async () => {
    if (!confirm('确定要通过该资料变更申请吗？')) {
      return;
    }

    setSaving(true);
    try {
      const result = await approveProfileChange(requestId, MOCK_USER_ID);
      if (result.success) {
        showMessage('success', '审核通过，变更已生效');
        setProfileChange(prev => ({
          ...prev,
          status: ProfileChangeStatus.APPROVED,
          approvedAt: new Date(),
        }));
      } else {
        showMessage('error', result.error || '操作失败');
      }
    } catch (err) {
      showMessage('error', '操作失败，请重试');
    } finally {
      setSaving(false);
    }
  };

  const addRejectionReason = () => {
    if (!rejectionCategory.trim() || !rejectionReason.trim()) {
      showMessage('error', '请填写问题分类和问题描述');
      return;
    }

    setRejectionReasonsList(prev => [
      ...prev,
      {
        category: rejectionCategory,
        reason: rejectionReason,
        suggestion: rejectionSuggestion || undefined,
      },
    ]);

    setRejectionCategory('');
    setRejectionReason('');
    setRejectionSuggestion('');
    showMessage('success', '已添加驳回原因');
  };

  const removeRejectionReason = (index: number) => {
    setRejectionReasonsList(prev => prev.filter((_, i) => i !== index));
  };

  const handleReject = async () => {
    if (rejectionReasonsList.length === 0) {
      showMessage('error', '请至少添加一项驳回原因');
      return;
    }

    if (!confirm('确定要驳回该资料变更申请吗？')) {
      return;
    }

    setSaving(true);
    try {
      const result = await rejectProfileChange(requestId, MOCK_USER_ID, rejectionReasonsList);
      if (result.success) {
        showMessage('success', '申请已驳回');
        setProfileChange(prev => ({
          ...prev,
          status: ProfileChangeStatus.REJECTED,
          rejectedAt: new Date(),
          rejectionReasons: rejectionReasonsList.map((r, index) => ({
            id: `reason-${index}`,
            category: r.category,
            reason: r.reason,
            suggestion: r.suggestion || null,
            isResolved: false,
            createdAt: new Date(),
          })),
        }));
        setRejectionReasonsList([]);
      } else {
        showMessage('error', result.error || '操作失败');
      }
    } catch (err) {
      showMessage('error', '操作失败，请重试');
    } finally {
      setSaving(false);
    }
  };

  const handleResubmit = async () => {
    if (!confirm('确定要重新提交资料变更申请吗？')) {
      return;
    }

    setSaving(true);
    try {
      const result = await resubmitProfileChange(requestId, MOCK_USER_ID);
      if (result.success) {
        showMessage('success', '重新提交成功');
        setProfileChange(prev => ({
          ...prev,
          status: ProfileChangeStatus.SUBMITTED,
          submittedAt: new Date(),
        }));
      } else {
        showMessage('error', result.error || '提交失败');
      }
    } catch (err) {
      showMessage('error', '提交失败，请重试');
    } finally {
      setSaving(false);
    }
  };

  const handleResolveReason = async (reasonId: string) => {
    setSaving(true);
    try {
      const result = await resolveProfileChangeRejectionReason(reasonId, MOCK_USER_ID);
      if (result.success) {
        showMessage('success', '已标记为已解决');
        setProfileChange(prev => ({
          ...prev,
          rejectionReasons: prev.rejectionReasons.map(r => 
            r.id === reasonId ? { ...r, isResolved: true } : r
          ),
        }));
      } else {
        showMessage('error', result.error || '操作失败');
      }
    } catch (err) {
      showMessage('error', '操作失败，请重试');
    } finally {
      setSaving(false);
    }
  };

  const isEditable = isEditableProfileChangeStatus(profileChange.status);
  const isUnderReview = profileChange.status === ProfileChangeStatus.UNDER_REVIEW;
  const isSubmitted = profileChange.status === ProfileChangeStatus.SUBMITTED;
  const isRejected = profileChange.status === ProfileChangeStatus.REJECTED;
  const isApproved = profileChange.status === ProfileChangeStatus.APPROVED;
  const statusClass = `status-${profileChange.status.toLowerCase().replace('_', '-')}`;

  const hasRejectionReasons = profileChange.rejectionReasons.length > 0;
  const unresolvedReasons = profileChange.rejectionReasons.filter(r => !r.isResolved);

  const isAuditor = MOCK_ROLE === 'ADMIN' || MOCK_ROLE === 'AUDITOR' || MOCK_ROLE === 'OWNER';
  const canStartReview = isAuditor && isSubmitted;
  const canApprove = isAuditor && isUnderReview;
  const canReject = isAuditor && (isSubmitted || isUnderReview);

  if (loading) {
    return (
      <div className="container">
        <h1 style={{ marginBottom: '2rem', color: '#1e3a5f' }}>资料变更申请详情</h1>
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
        <h1 style={{ color: '#1e3a5f' }}>资料变更申请详情</h1>
        <span className={`status-badge ${statusClass}`}>
          {getProfileChangeStatusLabel(profileChange.status)}
        </span>
      </div>

      {message && (
        <div className={`alert alert-${message.type}`}>
          {message.text}
        </div>
      )}

      <div className="card">
        <h2 className="card-title">申请信息</h2>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(250px, 1fr))', gap: '1rem' }}>
          <div>
            <label style={{ fontWeight: 'bold', color: '#495057' }}>申请标题</label>
            <p>{profileChange.requestTitle || '-'}</p>
          </div>
          <div>
            <label style={{ fontWeight: 'bold', color: '#495057' }}>创建人</label>
            <p>{profileChange.user.name}</p>
          </div>
          <div>
            <label style={{ fontWeight: 'bold', color: '#495057' }}>创建时间</label>
            <p>{formatDate(profileChange.createdAt)}</p>
          </div>
          <div>
            <label style={{ fontWeight: 'bold', color: '#495057' }}>提交时间</label>
            <p>{formatDate(profileChange.submittedAt)}</p>
          </div>
        </div>
      </div>

      {hasRejectionReasons && (
        <div className="card">
          <h2 className="card-title">驳回原因</h2>
          {unresolvedReasons.length > 0 && (
            <div className="alert alert-warning">
              还有 {unresolvedReasons.length} 项驳回原因需要处理
            </div>
          )}
          {profileChange.rejectionReasons.map((reason) => (
            <div 
              key={reason.id} 
              className={`rejection-reason ${reason.isResolved ? 'resolved' : ''}`}
            >
              <div className="rejection-category">{reason.category || '-'}</div>
              <div className="rejection-text">{reason.reason || '-'}</div>
              {reason.suggestion && (
                <div className="rejection-suggestion">建议: {reason.suggestion}</div>
              )}
              <div style={{ marginTop: '0.5rem', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span style={{ fontSize: '0.875rem', color: '#6c757d' }}>
                  {reason.isResolved ? '✓ 已解决' : '⚠ 待处理'}
                </span>
                {isRejected && !reason.isResolved && (
                  <button
                    type="button"
                    className="btn btn-secondary"
                    style={{ padding: '0.25rem 0.5rem', fontSize: '0.75rem' }}
                    onClick={() => handleResolveReason(reason.id)}
                    disabled={saving}
                  >
                    标记已解决
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      <div className="card">
        <div className="tabs" style={{ marginBottom: '1rem' }}>
          {tabs.map((tab) => (
            <div
              key={tab.key}
              className={`tab ${activeTab === tab.key ? 'active' : ''}`}
              onClick={() => setActiveTab(tab.key)}
            >
              {tab.label}
            </div>
          ))}
        </div>

        {activeTab === 'basic' && (
          <div>
            <h3 style={{ marginBottom: '1rem', color: '#1e3a5f' }}>基本信息变更</h3>
            {profileChange.basicInfoChanges ? (
              <div style={{ display: 'grid', gridTemplateColumns: '1fr', gap: '1rem' }}>
                <div className="form-group">
                  <label>联系人姓名</label>
                  <div style={{ padding: '0.5rem 0', color: '#495057' }}>
                    {profileChange.basicInfoChanges.contactName || '-'}
                  </div>
                </div>
                <div className="form-group">
                  <label>联系电话</label>
                  <div style={{ padding: '0.5rem 0', color: '#495057' }}>
                    {profileChange.basicInfoChanges.contactPhone || '-'}
                  </div>
                </div>
                <div className="form-group">
                  <label>联系邮箱</label>
                  <div style={{ padding: '0.5rem 0', color: '#495057' }}>
                    {profileChange.basicInfoChanges.contactEmail || '-'}
                  </div>
                </div>
                <div className="form-group">
                  <label>公司地址</label>
                  <div style={{ padding: '0.5rem 0', color: '#495057' }}>
                    {profileChange.basicInfoChanges.companyAddress || '-'}
                  </div>
                </div>
              </div>
            ) : (
              <div style={{ textAlign: 'center', padding: '2rem', color: '#6c757d' }}>
                暂无基本信息变更
              </div>
            )}
          </div>
        )}

        {activeTab === 'business' && (
          <div>
            <h3 style={{ marginBottom: '1rem', color: '#1e3a5f' }}>工商信息变更</h3>
            {profileChange.businessInfoChanges ? (
              <div style={{ display: 'grid', gridTemplateColumns: '1fr', gap: '1rem' }}>
                <div className="form-group">
                  <label>营业执照编号</label>
                  <div style={{ padding: '0.5rem 0', color: '#495057' }}>
                    {profileChange.businessInfoChanges.businessLicense || '-'}
                  </div>
                </div>
                <div className="form-group">
                  <label>统一社会信用代码</label>
                  <div style={{ padding: '0.5rem 0', color: '#495057' }}>
                    {profileChange.businessInfoChanges.unifiedSocialCode || '-'}
                  </div>
                </div>
                <div className="form-group">
                  <label>法定代表人</label>
                  <div style={{ padding: '0.5rem 0', color: '#495057' }}>
                    {profileChange.businessInfoChanges.legalPerson || '-'}
                  </div>
                </div>
                <div className="form-group">
                  <label>经营范围</label>
                  <div style={{ padding: '0.5rem 0', color: '#495057' }}>
                    {profileChange.businessInfoChanges.businessScope || '-'}
                  </div>
                </div>
              </div>
            ) : (
              <div style={{ textAlign: 'center', padding: '2rem', color: '#6c757d' }}>
                暂无工商信息变更
              </div>
            )}
          </div>
        )}

        {activeTab === 'qualification' && (
          <div>
            <h3 style={{ marginBottom: '1rem', color: '#1e3a5f' }}>资质信息变更</h3>
            {profileChange.qualificationChanges ? (
              <div style={{ display: 'grid', gridTemplateColumns: '1fr', gap: '1rem' }}>
                <div className="form-group">
                  <label>道路运输经营许可证编号</label>
                  <div style={{ padding: '0.5rem 0', color: '#495057' }}>
                    {profileChange.qualificationChanges.roadTransportLicense || '-'}
                  </div>
                </div>
                <div className="form-group">
                  <label>自有车辆数量</label>
                  <div style={{ padding: '0.5rem 0', color: '#495057' }}>
                    {profileChange.qualificationChanges.vehicleCount !== null 
                      ? profileChange.qualificationChanges.vehicleCount 
                      : '-'}
                  </div>
                </div>
                <div className="form-group">
                  <label>持证司机数量</label>
                  <div style={{ padding: '0.5rem 0', color: '#495057' }}>
                    {profileChange.qualificationChanges.driverCount !== null 
                      ? profileChange.qualificationChanges.driverCount 
                      : '-'}
                  </div>
                </div>
                <div className="form-group">
                  <label>服务区域</label>
                  <div style={{ padding: '0.5rem 0', color: '#495057' }}>
                    {profileChange.qualificationChanges.serviceArea || '-'}
                  </div>
                </div>
              </div>
            ) : (
              <div style={{ textAlign: 'center', padding: '2rem', color: '#6c757d' }}>
                暂无资质信息变更
              </div>
            )}
          </div>
        )}

        {activeTab === 'bank' && (
          <div>
            <h3 style={{ marginBottom: '1rem', color: '#1e3a5f' }}>银行信息变更</h3>
            {profileChange.bankInfoChanges ? (
              <div style={{ display: 'grid', gridTemplateColumns: '1fr', gap: '1rem' }}>
                <div className="form-group">
                  <label>开户银行</label>
                  <div style={{ padding: '0.5rem 0', color: '#495057' }}>
                    {profileChange.bankInfoChanges.bankName || '-'}
                  </div>
                </div>
                <div className="form-group">
                  <label>银行账号</label>
                  <div style={{ padding: '0.5rem 0', color: '#495057' }}>
                    {profileChange.bankInfoChanges.bankAccount || '-'}
                  </div>
                </div>
                <div className="form-group">
                  <label>账户名称</label>
                  <div style={{ padding: '0.5rem 0', color: '#495057' }}>
                    {profileChange.bankInfoChanges.accountName || '-'}
                  </div>
                </div>
              </div>
            ) : (
              <div style={{ textAlign: 'center', padding: '2rem', color: '#6c757d' }}>
                暂无银行信息变更
              </div>
            )}
          </div>
        )}

        {activeTab === 'audit' && (
          <div>
            <h3 style={{ marginBottom: '1rem', color: '#1e3a5f' }}>审核记录</h3>
            {profileChange.auditRecords.length > 0 ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                {profileChange.auditRecords.map((record) => (
                  <div 
                    key={record.id} 
                    className="card" 
                    style={{ marginBottom: 0, padding: '1rem' }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '0.5rem' }}>
                      <div style={{ fontWeight: 'bold', color: '#1e3a5f' }}>
                        {getProfileChangeActionLabel(record.action)}
                      </div>
                      <div style={{ fontSize: '0.875rem', color: '#6c757d' }}>
                        {formatDateTime(record.createdAt)}
                      </div>
                    </div>
                    <div style={{ marginBottom: '0.5rem', fontSize: '0.875rem' }}>
                      <span style={{ color: '#6c757d' }}>操作人: </span>
                      <span style={{ color: '#495057' }}>{record.user.name}</span>
                    </div>
                    {record.fromStatus && (
                      <div style={{ marginBottom: '0.5rem', fontSize: '0.875rem' }}>
                        <span style={{ color: '#6c757d' }}>状态变更: </span>
                        <span style={{ color: '#495057' }}>
                          {getProfileChangeStatusLabel(record.fromStatus)} → {getProfileChangeStatusLabel(record.toStatus)}
                        </span>
                      </div>
                    )}
                    {record.comment && (
                      <div style={{ fontSize: '0.875rem', color: '#495057' }}>
                        <span style={{ color: '#6c757d' }}>备注: </span>
                        {record.comment}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            ) : (
              <div style={{ textAlign: 'center', padding: '2rem', color: '#6c757d' }}>
                暂无审核记录
              </div>
            )}
          </div>
        )}
      </div>

      {canReject && (
        <div className="card">
          <h2 className="card-title">驳回申请</h2>
          <p style={{ marginBottom: '1rem', color: '#6c757d' }}>
            请添加驳回原因，申请人将根据驳回原因修改后重新提交。
          </p>
          
          {rejectionReasonsList.length > 0 && (
            <div style={{ marginBottom: '1rem' }}>
              <h4 style={{ marginBottom: '0.5rem', color: '#495057' }}>已添加的驳回原因:</h4>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                {rejectionReasonsList.map((reason, index) => (
                  <div 
                    key={index} 
                    style={{ 
                      padding: '0.75rem', 
                      border: '1px solid #dee2e6', 
                      borderRadius: '0.25rem',
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'flex-start'
                    }}
                  >
                    <div>
                      <div style={{ fontWeight: 'bold', color: '#dc3545' }}>[{reason.category}]</div>
                      <div style={{ color: '#495057' }}>{reason.reason}</div>
                      {reason.suggestion && (
                        <div style={{ fontSize: '0.875rem', color: '#6c757d', marginTop: '0.25rem' }}>
                          建议: {reason.suggestion}
                        </div>
                      )}
                    </div>
                    <button
                      type="button"
                      className="btn btn-secondary"
                      style={{ padding: '0.25rem 0.5rem', fontSize: '0.75rem' }}
                      onClick={() => removeRejectionReason(index)}
                    >
                      删除
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="form-group">
            <label htmlFor="rejectionCategory">问题分类 *</label>
            <input
              id="rejectionCategory"
              value={rejectionCategory}
              onChange={(e) => setRejectionCategory(e.target.value)}
              placeholder="如：基本信息、工商信息、资质信息、银行信息等"
            />
          </div>
          <div className="form-group">
            <label htmlFor="rejectionReason">问题描述 *</label>
            <input
              id="rejectionReason"
              value={rejectionReason}
              onChange={(e) => setRejectionReason(e.target.value)}
              placeholder="请详细描述驳回原因"
            />
          </div>
          <div className="form-group">
            <label htmlFor="rejectionSuggestion">修改建议（可选）</label>
            <input
              id="rejectionSuggestion"
              value={rejectionSuggestion}
              onChange={(e) => setRejectionSuggestion(e.target.value)}
              placeholder="请提供修改建议"
            />
          </div>
          <div className="actions">
            <button
              type="button"
              className="btn btn-secondary"
              onClick={addRejectionReason}
            >
              添加驳回原因
            </button>
          </div>
        </div>
      )}

      <div className="card">
        <h2 className="card-title">操作</h2>
        <div className="actions" style={{ flexWrap: 'wrap', gap: '0.5rem' }}>
          <a href="/profile-change/list" className="btn btn-secondary">
            返回列表
          </a>
          
          {isEditable && (
            <a href="/profile-change" className="btn btn-primary">
              编辑申请
            </a>
          )}
          
          {isEditable && (
            <button
              type="button"
              className="btn btn-success"
              onClick={handleSubmit}
              disabled={saving}
            >
              {saving ? '提交中...' : '提交申请'}
            </button>
          )}

          {isRejected && unresolvedReasons.length === 0 && (
            <button
              type="button"
              className="btn btn-success"
              onClick={handleResubmit}
              disabled={saving}
            >
              {saving ? '提交中...' : '重新提交'}
            </button>
          )}

          {canStartReview && (
            <button
              type="button"
              className="btn btn-primary"
              onClick={handleReview}
              disabled={saving}
            >
              {saving ? '处理中...' : '开始审核'}
            </button>
          )}

          {canApprove && (
            <button
              type="button"
              className="btn btn-success"
              onClick={handleApprove}
              disabled={saving}
            >
              {saving ? '处理中...' : '通过审核'}
            </button>
          )}

          {canReject && rejectionReasonsList.length > 0 && (
            <button
              type="button"
              className="btn btn-danger"
              onClick={handleReject}
              disabled={saving}
            >
              {saving ? '处理中...' : '驳回申请'}
            </button>
          )}
        </div>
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
