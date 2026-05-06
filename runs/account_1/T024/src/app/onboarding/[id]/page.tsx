'use client';

import { useState, useEffect, useCallback } from 'react';
import { OnboardingStatus, AuditAction } from '@prisma/client';
import { 
  getStatusLabel, 
  getActionLabel,
  isEditableStatus,
  getAvailableActions 
} from '../../../lib/state-machine';
import {
  reviewOnboarding,
  approveOnboarding,
  rejectOnboarding,
  resubmitOnboarding,
  resolveRejectionReason
} from '../../actions';

const MOCK_USER_ID = 'user-2';
const MOCK_ROLE = 'AUDITOR';

type MockOnboardingDetail = {
  id: string;
  carrierName: string | null;
  status: OnboardingStatus;
  submittedAt: Date | null;
  reviewedAt: Date | null;
  approvedAt: Date | null;
  rejectedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
  createdBy: string;
  basicInfo: {
    contactName: string | null;
    contactPhone: string | null;
    contactEmail: string | null;
    companyAddress: string | null;
  } | null;
  businessInfo: {
    businessLicense: string | null;
    unifiedSocialCode: string | null;
    legalPerson: string | null;
    businessScope: string | null;
  } | null;
  qualificationInfo: {
    roadTransportLicense: string | null;
    vehicleCount: number | null;
    driverCount: number | null;
    serviceArea: string | null;
  } | null;
  bankInfo: {
    bankName: string | null;
    bankAccount: string | null;
    accountName: string | null;
  } | null;
  auditRecords: {
    id: string;
    action: AuditAction;
    fromStatus: OnboardingStatus | null;
    toStatus: OnboardingStatus;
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

const mockOnboardingDetail: MockOnboardingDetail = {
  id: 'onboarding-3',
  carrierName: '中通快递股份有限公司',
  status: OnboardingStatus.UNDER_REVIEW,
  submittedAt: new Date('2026-04-26'),
  reviewedAt: new Date('2026-04-27'),
  approvedAt: null,
  rejectedAt: null,
  createdAt: new Date('2026-04-25'),
  updatedAt: new Date('2026-04-27'),
  createdBy: 'user-3',
  basicInfo: {
    contactName: '王五',
    contactPhone: '13800138000',
    contactEmail: 'wangwu@zto.com',
    companyAddress: '上海市青浦区华新镇华志路1685号',
  },
  businessInfo: {
    businessLicense: '91310000MA1FL2YL3D',
    unifiedSocialCode: '91310000MA1FL2YL3D',
    legalPerson: '赖梅松',
    businessScope: '快递服务；道路货物运输；仓储服务等',
  },
  qualificationInfo: {
    roadTransportLicense: '沪交运管许可货字310118005678',
    vehicleCount: 1500,
    driverCount: 2000,
    serviceArea: '全国',
  },
  bankInfo: {
    bankName: '中国工商银行上海青浦支行',
    bankAccount: '6222021202001234567',
    accountName: '中通快递股份有限公司',
  },
  auditRecords: [
    {
      id: 'audit-1',
      action: AuditAction.SUBMIT,
      fromStatus: OnboardingStatus.DRAFT,
      toStatus: OnboardingStatus.SUBMITTED,
      comment: '提交入驻申请',
      createdAt: new Date('2026-04-26 10:00:00'),
      user: { name: '王五' },
    },
    {
      id: 'audit-2',
      action: AuditAction.REVIEW,
      fromStatus: OnboardingStatus.SUBMITTED,
      toStatus: OnboardingStatus.UNDER_REVIEW,
      comment: '开始审核',
      createdAt: new Date('2026-04-27 09:30:00'),
      user: { name: '审核员A' },
    },
  ],
  rejectionReasons: [],
  user: { name: '王五' },
};

export default function OnboardingDetailPage({ params }: { params: { id: string } }) {
  const [onboarding, setOnboarding] = useState<MockOnboardingDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [activeTab, setActiveTab] = useState<'info' | 'audit' | 'rejection'>('info');
  const [showRejectModal, setShowRejectModal] = useState(false);
  const [rejectionReasons, setRejectionReasons] = useState<{ category: string; reason: string; suggestion: string }[]>([
    { category: '', reason: '', suggestion: '' },
  ]);
  const [approveComment, setApproveComment] = useState('');
  const [processing, setProcessing] = useState(false);

  const showMessage = useCallback((type: 'success' | 'error', text: string) => {
    setMessage({ type, text });
    setTimeout(() => setMessage(null), 3000);
  }, []);

  useEffect(() => {
    setTimeout(() => {
      setOnboarding(mockOnboardingDetail);
      setLoading(false);
    }, 500);
  }, [params.id]);

  const handleReview = async () => {
    if (!onboarding) return;
    setProcessing(true);
    try {
      const result = await reviewOnboarding(onboarding.id, MOCK_USER_ID);
      if (result.success) {
        showMessage('success', '已开始审核');
        setOnboarding(prev => prev ? {
          ...prev,
          status: OnboardingStatus.UNDER_REVIEW,
          reviewedAt: new Date(),
        } : null);
      } else {
        showMessage('error', result.error || '操作失败');
      }
    } catch (err) {
      showMessage('error', '操作失败，请重试');
    } finally {
      setProcessing(false);
    }
  };

  const handleApprove = async () => {
    if (!onboarding) return;
    if (!confirm('确定要通过该入驻申请吗？')) {
      return;
    }
    setProcessing(true);
    try {
      const result = await approveOnboarding(onboarding.id, MOCK_USER_ID, approveComment);
      if (result.success) {
        showMessage('success', '审核通过');
        setOnboarding(prev => prev ? {
          ...prev,
          status: OnboardingStatus.APPROVED,
          approvedAt: new Date(),
        } : null);
      } else {
        showMessage('error', result.error || '操作失败');
      }
    } catch (err) {
      showMessage('error', '操作失败，请重试');
    } finally {
      setProcessing(false);
    }
  };

  const handleReject = async () => {
    if (!onboarding) return;
    
    const validReasons = rejectionReasons.filter(r => r.category && r.reason);
    if (validReasons.length === 0) {
      showMessage('error', '请至少填写一项驳回原因');
      return;
    }

    setProcessing(true);
    try {
      const result = await rejectOnboarding(onboarding.id, MOCK_USER_ID, validReasons);
      if (result.success) {
        showMessage('success', '已驳回申请');
        setOnboarding(prev => prev ? {
          ...prev,
          status: OnboardingStatus.REJECTED,
          rejectedAt: new Date(),
          rejectionReasons: validReasons.map((r, i) => ({
            id: `new-reason-${i}`,
            category: r.category,
            reason: r.reason,
            suggestion: r.suggestion || null,
            isResolved: false,
            createdAt: new Date(),
          })),
        } : null);
        setShowRejectModal(false);
        setRejectionReasons([{ category: '', reason: '', suggestion: '' }]);
      } else {
        showMessage('error', result.error || '操作失败');
      }
    } catch (err) {
      showMessage('error', '操作失败，请重试');
    } finally {
      setProcessing(false);
    }
  };

  const handleResubmit = async () => {
    if (!onboarding) return;
    if (!confirm('确定要重新提交该入驻申请吗？')) {
      return;
    }
    setProcessing(true);
    try {
      const result = await resubmitOnboarding(onboarding.id, MOCK_USER_ID);
      if (result.success) {
        showMessage('success', '已重新提交');
        setOnboarding(prev => prev ? {
          ...prev,
          status: OnboardingStatus.SUBMITTED,
          submittedAt: new Date(),
        } : null);
      } else {
        showMessage('error', result.error || '操作失败');
      }
    } catch (err) {
      showMessage('error', '操作失败，请重试');
    } finally {
      setProcessing(false);
    }
  };

  const handleResolveReason = async (reasonId: string) => {
    if (!confirm('确定标记该驳回原因已解决吗？')) {
      return;
    }
    try {
      const result = await resolveRejectionReason(reasonId, MOCK_USER_ID);
      if (result.success) {
        showMessage('success', '已标记为已解决');
        setOnboarding(prev => prev ? {
          ...prev,
          rejectionReasons: prev.rejectionReasons.map(r => 
            r.id === reasonId ? { ...r, isResolved: true } : r
          ),
        } : null);
      } else {
        showMessage('error', result.error || '操作失败');
      }
    } catch (err) {
      showMessage('error', '操作失败，请重试');
    }
  };

  const addRejectionReason = () => {
    setRejectionReasons([...rejectionReasons, { category: '', reason: '', suggestion: '' }]);
  };

  const removeRejectionReason = (index: number) => {
    if (rejectionReasons.length > 1) {
      const newReasons = [...rejectionReasons];
      newReasons.splice(index, 1);
      setRejectionReasons(newReasons);
    }
  };

  const updateRejectionReason = (index: number, field: string, value: string) => {
    const newReasons = [...rejectionReasons];
    (newReasons[index] as any)[field] = value;
    setRejectionReasons(newReasons);
  };

  const formatDate = (date: Date | string | null) => {
    if (!date) return '-';
    return new Date(date).toLocaleString('zh-CN');
  };

  if (loading) {
    return (
      <div className="container">
        <h1 style={{ marginBottom: '2rem', color: '#1e3a5f' }}>入驻申请详情</h1>
        <div className="card">
          <div style={{ textAlign: 'center', padding: '2rem' }}>
            <div className="loading" style={{ width: '40px', height: '40px' }}></div>
            <p style={{ marginTop: '1rem', color: '#6c757d' }}>加载中...</p>
          </div>
        </div>
      </div>
    );
  }

  if (!onboarding) {
    return (
      <div className="container">
        <div className="alert alert-error">入驻申请不存在</div>
        <a href="/onboarding/list" className="btn btn-secondary">返回列表</a>
      </div>
    );
  }

  const isEditable = isEditableStatus(onboarding.status);
  const availableActions = getAvailableActions(onboarding.status);
  const statusClass = `status-${onboarding.status.toLowerCase().replace('_', '-')}`;
  const hasRejectionReasons = onboarding.rejectionReasons.length > 0;
  const unresolvedReasons = onboarding.rejectionReasons.filter(r => !r.isResolved);

  const categories = ['基本信息', '工商信息', '资质信息', '银行信息', '其他'];

  return (
    <div className="container">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
        <div>
          <a href="/onboarding/list" style={{ color: '#1e3a5f', textDecoration: 'none', marginBottom: '0.5rem', display: 'inline-block' }}>
            ← 返回列表
          </a>
          <h1 style={{ color: '#1e3a5f', margin: 0 }}>入驻申请详情</h1>
        </div>
        <span className={`status-badge ${statusClass}`} style={{ fontSize: '1rem', padding: '0.5rem 1rem' }}>
          {getStatusLabel(onboarding.status)}
        </span>
      </div>

      {message && (
        <div className={`alert alert-${message.type}`}>
          {message.text}
        </div>
      )}

      {hasRejectionReasons && (
        <div className="card">
          <h2 className="card-title">驳回原因</h2>
          {unresolvedReasons.length > 0 && (
            <div className="alert alert-warning">
              还有 {unresolvedReasons.length} 项驳回原因需要处理
            </div>
          )}
          {onboarding.rejectionReasons.map((reason) => (
            <div 
              key={reason.id} 
              className={`rejection-reason ${reason.isResolved ? 'resolved' : ''}`}
            >
              <div className="rejection-category">{reason.category || '-'}</div>
              <div className="rejection-text">{reason.reason || '-'}</div>
              {reason.suggestion && (
                <div className="rejection-suggestion">建议: {reason.suggestion}</div>
              )}
              <div style={{ marginTop: '0.75rem', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <div style={{ fontSize: '0.875rem', color: '#6c757d' }}>
                  {formatDate(reason.createdAt)}
                </div>
                {!reason.isResolved && isEditable && (
                  <button
                    type="button"
                    className="btn btn-success"
                    style={{ padding: '0.25rem 0.75rem', fontSize: '0.875rem' }}
                    onClick={() => handleResolveReason(reason.id)}
                  >
                    标记已解决
                  </button>
                )}
                {reason.isResolved && (
                  <span style={{ color: '#28a745', fontWeight: '500' }}>✓ 已解决</span>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      <div className="tabs">
        <div 
          className={`tab ${activeTab === 'info' ? 'active' : ''}`}
          onClick={() => setActiveTab('info')}
        >
          申请信息
        </div>
        <div 
          className={`tab ${activeTab === 'audit' ? 'active' : ''}`}
          onClick={() => setActiveTab('audit')}
        >
          审核记录 ({onboarding.auditRecords.length})
        </div>
        <div 
          className={`tab ${activeTab === 'rejection' ? 'active' : ''}`}
          onClick={() => setActiveTab('rejection')}
        >
          驳回历史
        </div>
      </div>

      {activeTab === 'info' && (
        <>
          <div className="card">
            <h2 className="card-title">基本信息</h2>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: '1rem' }}>
              <div>
                <label style={{ fontWeight: '500', color: '#6c757d' }}>承运商名称</label>
                <p>{onboarding.carrierName || '-'}</p>
              </div>
              <div>
                <label style={{ fontWeight: '500', color: '#6c757d' }}>创建人</label>
                <p>{onboarding.user.name}</p>
              </div>
              <div>
                <label style={{ fontWeight: '500', color: '#6c757d' }}>联系人</label>
                <p>{onboarding.basicInfo?.contactName || '-'}</p>
              </div>
              <div>
                <label style={{ fontWeight: '500', color: '#6c757d' }}>联系电话</label>
                <p>{onboarding.basicInfo?.contactPhone || '-'}</p>
              </div>
              <div>
                <label style={{ fontWeight: '500', color: '#6c757d' }}>联系邮箱</label>
                <p>{onboarding.basicInfo?.contactEmail || '-'}</p>
              </div>
              <div>
                <label style={{ fontWeight: '500', color: '#6c757d' }}>公司地址</label>
                <p>{onboarding.basicInfo?.companyAddress || '-'}</p>
              </div>
            </div>
          </div>

          <div className="card">
            <h2 className="card-title">工商信息</h2>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: '1rem' }}>
              <div>
                <label style={{ fontWeight: '500', color: '#6c757d' }}>营业执照编号</label>
                <p>{onboarding.businessInfo?.businessLicense || '-'}</p>
              </div>
              <div>
                <label style={{ fontWeight: '500', color: '#6c757d' }}>统一社会信用代码</label>
                <p>{onboarding.businessInfo?.unifiedSocialCode || '-'}</p>
              </div>
              <div>
                <label style={{ fontWeight: '500', color: '#6c757d' }}>法定代表人</label>
                <p>{onboarding.businessInfo?.legalPerson || '-'}</p>
              </div>
              <div>
                <label style={{ fontWeight: '500', color: '#6c757d' }}>经营范围</label>
                <p>{onboarding.businessInfo?.businessScope || '-'}</p>
              </div>
            </div>
          </div>

          <div className="card">
            <h2 className="card-title">资质信息</h2>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: '1rem' }}>
              <div>
                <label style={{ fontWeight: '500', color: '#6c757d' }}>道路运输经营许可证</label>
                <p>{onboarding.qualificationInfo?.roadTransportLicense || '-'}</p>
              </div>
              <div>
                <label style={{ fontWeight: '500', color: '#6c757d' }}>服务区域</label>
                <p>{onboarding.qualificationInfo?.serviceArea || '-'}</p>
              </div>
              <div>
                <label style={{ fontWeight: '500', color: '#6c757d' }}>自有车辆数量</label>
                <p>{onboarding.qualificationInfo?.vehicleCount || '-'}</p>
              </div>
              <div>
                <label style={{ fontWeight: '500', color: '#6c757d' }}>持证司机数量</label>
                <p>{onboarding.qualificationInfo?.driverCount || '-'}</p>
              </div>
            </div>
          </div>

          <div className="card">
            <h2 className="card-title">银行信息</h2>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: '1rem' }}>
              <div>
                <label style={{ fontWeight: '500', color: '#6c757d' }}>开户银行</label>
                <p>{onboarding.bankInfo?.bankName || '-'}</p>
              </div>
              <div>
                <label style={{ fontWeight: '500', color: '#6c757d' }}>账户名称</label>
                <p>{onboarding.bankInfo?.accountName || '-'}</p>
              </div>
              <div>
                <label style={{ fontWeight: '500', color: '#6c757d' }}>银行账号</label>
                <p>{onboarding.bankInfo?.bankAccount || '-'}</p>
              </div>
            </div>
          </div>

          <div className="card">
            <h2 className="card-title">时间线</h2>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: '1rem' }}>
              <div>
                <label style={{ fontWeight: '500', color: '#6c757d' }}>创建时间</label>
                <p>{formatDate(onboarding.createdAt)}</p>
              </div>
              <div>
                <label style={{ fontWeight: '500', color: '#6c757d' }}>提交时间</label>
                <p>{formatDate(onboarding.submittedAt)}</p>
              </div>
              <div>
                <label style={{ fontWeight: '500', color: '#6c757d' }}>开始审核时间</label>
                <p>{formatDate(onboarding.reviewedAt)}</p>
              </div>
              <div>
                <label style={{ fontWeight: '500', color: '#6c757d' }}>通过时间</label>
                <p>{formatDate(onboarding.approvedAt)}</p>
              </div>
              <div>
                <label style={{ fontWeight: '500', color: '#6c757d' }}>驳回时间</label>
                <p>{formatDate(onboarding.rejectedAt)}</p>
              </div>
              <div>
                <label style={{ fontWeight: '500', color: '#6c757d' }}>最后更新时间</label>
                <p>{formatDate(onboarding.updatedAt)}</p>
              </div>
            </div>
          </div>
        </>
      )}

      {activeTab === 'audit' && (
        <div className="card">
          <h2 className="card-title">审核记录</h2>
          {onboarding.auditRecords.length === 0 ? (
            <p style={{ color: '#6c757d', textAlign: 'center', padding: '1rem' }}>暂无审核记录</p>
          ) : (
            <div className="audit-trail">
              {onboarding.auditRecords.map((record) => (
                <div key={record.id} className="audit-item">
                  <div className="audit-time">{formatDate(record.createdAt)}</div>
                  <div>
                    <div>
                      <span className="audit-action">{getActionLabel(record.action)}</span>
                      <span className="audit-user" style={{ marginLeft: '0.5rem' }}>
                        - {record.user.name}
                      </span>
                    </div>
                    {record.fromStatus && (
                      <div style={{ fontSize: '0.875rem', color: '#6c757d', marginTop: '0.25rem' }}>
                        {getStatusLabel(record.fromStatus)} → {getStatusLabel(record.toStatus)}
                      </div>
                    )}
                    {record.comment && (
                      <div className="audit-comment">{record.comment}</div>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {activeTab === 'rejection' && (
        <div className="card">
          <h2 className="card-title">驳回历史</h2>
          {onboarding.rejectionReasons.length === 0 ? (
            <p style={{ color: '#6c757d', textAlign: 'center', padding: '1rem' }}>暂无驳回记录</p>
          ) : (
            <div>
              {onboarding.rejectionReasons.map((reason) => (
                <div 
                  key={reason.id} 
                  className={`rejection-reason ${reason.isResolved ? 'resolved' : ''}`}
                >
                  <div className="rejection-category">{reason.category || '-'}</div>
                  <div className="rejection-text">{reason.reason || '-'}</div>
                  {reason.suggestion && (
                    <div className="rejection-suggestion">建议: {reason.suggestion}</div>
                  )}
                  <div style={{ marginTop: '0.5rem', display: 'flex', justifyContent: 'space-between' }}>
                    <div style={{ fontSize: '0.875rem', color: '#6c757d' }}>
                      {formatDate(reason.createdAt)}
                    </div>
                    <div>
                      {reason.isResolved ? (
                        <span style={{ color: '#28a745', fontWeight: '500' }}>✓ 已解决</span>
                      ) : (
                        <span style={{ color: '#dc3545', fontWeight: '500' }}>⚠ 待处理</span>
                      )}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      <div className="card">
        <h2 className="card-title">操作</h2>
        <div className="actions">
          {isEditable && (
            <a href={`/onboarding`} className="btn btn-primary">
              编辑资料
            </a>
          )}
          
          {availableActions.includes(AuditAction.SUBMIT) && (
            <a href={`/onboarding`} className="btn btn-success">
              提交申请
            </a>
          )}
          
          {availableActions.includes(AuditAction.RESUBMIT) && (
            <button
              type="button"
              className="btn btn-success"
              onClick={handleResubmit}
              disabled={processing || unresolvedReasons.length > 0}
            >
              {processing ? '处理中...' : '重新提交'}
            </button>
          )}
          
          {availableActions.includes(AuditAction.REVIEW) && MOCK_ROLE === 'AUDITOR' && (
            <button
              type="button"
              className="btn btn-primary"
              onClick={handleReview}
              disabled={processing}
            >
              {processing ? '处理中...' : '开始审核'}
            </button>
          )}
          
          {availableActions.includes(AuditAction.APPROVE) && MOCK_ROLE === 'AUDITOR' && (
            <>
              <div style={{ width: '100%', marginBottom: '1rem' }}>
                <div className="form-group" style={{ marginBottom: 0 }}>
                  <label>审核意见（可选）</label>
                  <textarea
                    value={approveComment}
                    onChange={(e) => setApproveComment(e.target.value)}
                    placeholder="请输入审核意见..."
                    rows={2}
                  />
                </div>
              </div>
              <button
                type="button"
                className="btn btn-success"
                onClick={handleApprove}
                disabled={processing}
              >
                {processing ? '处理中...' : '通过审核'}
              </button>
            </>
          )}
          
          {availableActions.includes(AuditAction.REJECT) && MOCK_ROLE === 'AUDITOR' && (
            <button
              type="button"
              className="btn btn-danger"
              onClick={() => setShowRejectModal(true)}
              disabled={processing}
            >
              驳回申请
            </button>
          )}
          
          <a href="/onboarding/list" className="btn btn-secondary">
            返回列表
          </a>
        </div>
      </div>

      {showRejectModal && (
        <div style={{
          position: 'fixed',
          top: 0,
          left: 0,
          right: 0,
          bottom: 0,
          background: 'rgba(0, 0, 0, 0.5)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          zIndex: 1000,
        }}>
          <div className="card" style={{ width: '100%', maxWidth: '600px', maxHeight: '80vh', overflow: 'auto' }}>
            <h2 className="card-title">驳回申请</h2>
            <p style={{ marginBottom: '1rem', color: '#6c757d' }}>
              请填写驳回原因，申请人将根据这些原因进行修改。
            </p>

            {rejectionReasons.map((reason, index) => (
              <div key={index} style={{ marginBottom: '1.5rem', padding: '1rem', background: '#f8f9fa', borderRadius: '4px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.5rem' }}>
                  <span style={{ fontWeight: '500' }}>驳回原因 #{index + 1}</span>
                  {rejectionReasons.length > 1 && (
                    <button
                      type="button"
                      className="btn btn-danger"
                      style={{ padding: '0.25rem 0.75rem', fontSize: '0.875rem' }}
                      onClick={() => removeRejectionReason(index)}
                    >
                      删除
                    </button>
                  )}
                </div>
                <div className="form-group">
                  <label>问题分类</label>
                  <select
                    value={reason.category}
                    onChange={(e) => updateRejectionReason(index, 'category', e.target.value)}
                  >
                    <option value="">请选择分类</option>
                    {categories.map(cat => (
                      <option key={cat} value={cat}>{cat}</option>
                    ))}
                  </select>
                </div>
                <div className="form-group">
                  <label>问题描述</label>
                  <textarea
                    value={reason.reason}
                    onChange={(e) => updateRejectionReason(index, 'reason', e.target.value)}
                    placeholder="请详细描述存在的问题..."
                    rows={3}
                  />
                </div>
                <div className="form-group">
                  <label>修改建议（可选）</label>
                  <textarea
                    value={reason.suggestion}
                    onChange={(e) => updateRejectionReason(index, 'suggestion', e.target.value)}
                    placeholder="请给出修改建议..."
                    rows={2}
                  />
                </div>
              </div>
            ))}

            <button
              type="button"
              className="btn btn-secondary"
              style={{ marginBottom: '1rem' }}
              onClick={addRejectionReason}
            >
              + 添加驳回原因
            </button>

            <div className="actions" style={{ justifyContent: 'flex-end' }}>
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => {
                  setShowRejectModal(false);
                  setRejectionReasons([{ category: '', reason: '', suggestion: '' }]);
                }}
              >
                取消
              </button>
              <button
                type="button"
                className="btn btn-danger"
                onClick={handleReject}
                disabled={processing}
              >
                {processing ? '处理中...' : '确认驳回'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
