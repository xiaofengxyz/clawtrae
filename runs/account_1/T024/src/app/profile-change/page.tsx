'use client';

import { useState, useCallback } from 'react';
import { ProfileChangeStatus } from '@prisma/client';
import { 
  saveBasicInfoChanges, 
  saveBusinessInfoChanges, 
  saveQualificationChanges, 
  saveBankInfoChanges,
  submitProfileChange,
  createProfileChangeRequest
} from '../actions';
import { getProfileChangeStatusLabel, isEditableProfileChangeStatus } from '../../lib/state-machine';

const MOCK_USER_ID = 'user-1';
const MOCK_ROLE = 'MEMBER';

type TabType = 'basic' | 'business' | 'qualification' | 'bank';

const tabs: { key: TabType; label: string }[] = [
  { key: 'basic', label: '基本信息' },
  { key: 'business', label: '工商信息' },
  { key: 'qualification', label: '资质信息' },
  { key: 'bank', label: '银行信息' },
];

type MockProfileChange = {
  id: string;
  requestTitle: string;
  status: ProfileChangeStatus;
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
  rejectionReasons: {
    id: string;
    category: string;
    reason: string;
    suggestion: string | null;
    isResolved: boolean;
    createdAt: Date;
  }[];
};

export default function ProfileChangePage() {
  const [activeTab, setActiveTab] = useState<TabType>('basic');
  const [message, setMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [saving, setSaving] = useState(false);
  const [profileChange, setProfileChange] = useState<MockProfileChange>({
    id: 'mock-profile-change-1',
    requestTitle: '资料变更申请',
    status: ProfileChangeStatus.DRAFT,
    basicInfoChanges: null,
    businessInfoChanges: null,
    qualificationChanges: null,
    bankInfoChanges: null,
    rejectionReasons: [],
  });

  const showMessage = useCallback((type: 'success' | 'error', text: string) => {
    setMessage({ type, text });
    setTimeout(() => setMessage(null), 3000);
  }, []);

  const handleSaveBasicInfoChanges = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setSaving(true);
    
    const formData = new FormData(e.currentTarget);
    formData.append('userId', MOCK_USER_ID);
    formData.append('requestId', profileChange.id);

    try {
      const result = await saveBasicInfoChanges(formData);
      if (result.success) {
        showMessage('success', '基本信息保存成功');
        setProfileChange(prev => ({
          ...prev,
          basicInfoChanges: {
            contactName: formData.get('contactName') as string || null,
            contactPhone: formData.get('contactPhone') as string || null,
            contactEmail: formData.get('contactEmail') as string || null,
            companyAddress: formData.get('companyAddress') as string || null,
          }
        }));
      } else {
        showMessage('error', result.error || '保存失败');
      }
    } catch (err) {
      showMessage('error', '保存失败，请重试');
    } finally {
      setSaving(false);
    }
  };

  const handleSaveBusinessInfoChanges = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setSaving(true);
    
    const formData = new FormData(e.currentTarget);
    formData.append('userId', MOCK_USER_ID);
    formData.append('requestId', profileChange.id);

    try {
      const result = await saveBusinessInfoChanges(formData);
      if (result.success) {
        showMessage('success', '工商信息保存成功');
        setProfileChange(prev => ({
          ...prev,
          businessInfoChanges: {
            businessLicense: formData.get('businessLicense') as string || null,
            unifiedSocialCode: formData.get('unifiedSocialCode') as string || null,
            legalPerson: formData.get('legalPerson') as string || null,
            businessScope: formData.get('businessScope') as string || null,
          }
        }));
      } else {
        showMessage('error', result.error || '保存失败');
      }
    } catch (err) {
      showMessage('error', '保存失败，请重试');
    } finally {
      setSaving(false);
    }
  };

  const handleSaveQualificationChanges = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setSaving(true);
    
    const formData = new FormData(e.currentTarget);
    formData.append('userId', MOCK_USER_ID);
    formData.append('requestId', profileChange.id);

    try {
      const result = await saveQualificationChanges(formData);
      if (result.success) {
        showMessage('success', '资质信息保存成功');
        setProfileChange(prev => ({
          ...prev,
          qualificationChanges: {
            roadTransportLicense: formData.get('roadTransportLicense') as string || null,
            vehicleCount: formData.get('vehicleCount') ? parseInt(formData.get('vehicleCount') as string) : null,
            driverCount: formData.get('driverCount') ? parseInt(formData.get('driverCount') as string) : null,
            serviceArea: formData.get('serviceArea') as string || null,
          }
        }));
      } else {
        showMessage('error', result.error || '保存失败');
      }
    } catch (err) {
      showMessage('error', '保存失败，请重试');
    } finally {
      setSaving(false);
    }
  };

  const handleSaveBankInfoChanges = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setSaving(true);
    
    const formData = new FormData(e.currentTarget);
    formData.append('userId', MOCK_USER_ID);
    formData.append('requestId', profileChange.id);

    try {
      const result = await saveBankInfoChanges(formData);
      if (result.success) {
        showMessage('success', '银行信息保存成功');
        setProfileChange(prev => ({
          ...prev,
          bankInfoChanges: {
            bankName: formData.get('bankName') as string || null,
            bankAccount: formData.get('bankAccount') as string || null,
            accountName: formData.get('accountName') as string || null,
          }
        }));
      } else {
        showMessage('error', result.error || '保存失败');
      }
    } catch (err) {
      showMessage('error', '保存失败，请重试');
    } finally {
      setSaving(false);
    }
  };

  const handleSubmit = async () => {
    if (!confirm('确定要提交资料变更申请吗？提交后将进入审核流程。')) {
      return;
    }

    try {
      const result = await submitProfileChange(profileChange.id, MOCK_USER_ID);
      if (result.success) {
        showMessage('success', '提交成功，申请已进入审核流程');
        setProfileChange(prev => ({
          ...prev,
          status: ProfileChangeStatus.SUBMITTED,
        }));
      } else {
        showMessage('error', result.error || '提交失败');
      }
    } catch (err) {
      showMessage('error', '提交失败，请重试');
    }
  };

  const isEditable = isEditableProfileChangeStatus(profileChange.status);
  const statusClass = `status-${profileChange.status.toLowerCase().replace('_', '-')}`;

  const hasRejectionReasons = profileChange.rejectionReasons.length > 0;
  const unresolvedReasons = profileChange.rejectionReasons.filter(r => !r.isResolved);

  return (
    <div className="container">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
        <h1 style={{ color: '#1e3a5f' }}>资料变更申请</h1>
        <span className={`status-badge ${statusClass}`}>
          {getProfileChangeStatusLabel(profileChange.status)}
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
              <div style={{ marginTop: '0.5rem', fontSize: '0.875rem', color: '#6c757d' }}>
                {reason.isResolved ? '✓ 已解决' : '⚠ 待处理'}
              </div>
            </div>
          ))}
        </div>
      )}

      <div className="card">
        <div className="form-group">
          <label htmlFor="requestTitle">申请标题</label>
          <input
            id="requestTitle"
            name="requestTitle"
            defaultValue={profileChange.requestTitle || ''}
            disabled={!isEditable}
            placeholder="请输入申请标题，如：联系信息变更"
          />
        </div>

        <div className="step-indicator">
          {tabs.map((tab, index) => (
            <div 
              key={tab.key} 
              className={`step ${activeTab === tab.key ? 'active' : ''}`}
              onClick={() => setActiveTab(tab.key)}
              style={{ cursor: 'pointer' }}
            >
              <div className="step-circle">{index + 1}</div>
              <div className="step-label">{tab.label}</div>
            </div>
          ))}
        </div>

        <div className="tabs">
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
          <form onSubmit={handleSaveBasicInfoChanges}>
            <div className="form-group">
              <label htmlFor="contactName">联系人姓名</label>
              <input
                id="contactName"
                name="contactName"
                defaultValue={profileChange.basicInfoChanges?.contactName || ''}
                disabled={!isEditable}
                placeholder="请输入新的联系人姓名"
              />
            </div>
            <div className="form-group">
              <label htmlFor="contactPhone">联系电话</label>
              <input
                id="contactPhone"
                name="contactPhone"
                defaultValue={profileChange.basicInfoChanges?.contactPhone || ''}
                disabled={!isEditable}
                placeholder="请输入新的联系电话"
              />
            </div>
            <div className="form-group">
              <label htmlFor="contactEmail">联系邮箱</label>
              <input
                id="contactEmail"
                name="contactEmail"
                type="email"
                defaultValue={profileChange.basicInfoChanges?.contactEmail || ''}
                disabled={!isEditable}
                placeholder="请输入新的联系邮箱"
              />
            </div>
            <div className="form-group">
              <label htmlFor="companyAddress">公司地址</label>
              <input
                id="companyAddress"
                name="companyAddress"
                defaultValue={profileChange.basicInfoChanges?.companyAddress || ''}
                disabled={!isEditable}
                placeholder="请输入新的公司地址"
              />
            </div>
            {isEditable && (
              <div className="actions">
                <button type="submit" className="btn btn-primary" disabled={saving}>
                  {saving ? '保存中...' : '保存'}
                </button>
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => setActiveTab('business')}
                >
                  下一步
                </button>
              </div>
            )}
          </form>
        )}

        {activeTab === 'business' && (
          <form onSubmit={handleSaveBusinessInfoChanges}>
            <div className="form-group">
              <label htmlFor="businessLicense">营业执照编号</label>
              <input
                id="businessLicense"
                name="businessLicense"
                defaultValue={profileChange.businessInfoChanges?.businessLicense || ''}
                disabled={!isEditable}
                placeholder="请输入新的营业执照编号"
              />
            </div>
            <div className="form-group">
              <label htmlFor="unifiedSocialCode">统一社会信用代码</label>
              <input
                id="unifiedSocialCode"
                name="unifiedSocialCode"
                defaultValue={profileChange.businessInfoChanges?.unifiedSocialCode || ''}
                disabled={!isEditable}
                placeholder="请输入新的统一社会信用代码"
              />
            </div>
            <div className="form-group">
              <label htmlFor="legalPerson">法定代表人</label>
              <input
                id="legalPerson"
                name="legalPerson"
                defaultValue={profileChange.businessInfoChanges?.legalPerson || ''}
                disabled={!isEditable}
                placeholder="请输入新的法定代表人"
              />
            </div>
            <div className="form-group">
              <label htmlFor="businessScope">经营范围</label>
              <input
                id="businessScope"
                name="businessScope"
                defaultValue={profileChange.businessInfoChanges?.businessScope || ''}
                disabled={!isEditable}
                placeholder="请输入新的经营范围"
              />
            </div>
            {isEditable && (
              <div className="actions">
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => setActiveTab('basic')}
                >
                  上一步
                </button>
                <button type="submit" className="btn btn-primary" disabled={saving}>
                  {saving ? '保存中...' : '保存'}
                </button>
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => setActiveTab('qualification')}
                >
                  下一步
                </button>
              </div>
            )}
          </form>
        )}

        {activeTab === 'qualification' && (
          <form onSubmit={handleSaveQualificationChanges}>
            <div className="form-group">
              <label htmlFor="roadTransportLicense">道路运输经营许可证编号</label>
              <input
                id="roadTransportLicense"
                name="roadTransportLicense"
                defaultValue={profileChange.qualificationChanges?.roadTransportLicense || ''}
                disabled={!isEditable}
                placeholder="请输入新的道路运输经营许可证编号"
              />
            </div>
            <div className="form-group">
              <label htmlFor="vehicleCount">自有车辆数量</label>
              <input
                id="vehicleCount"
                name="vehicleCount"
                type="number"
                min="1"
                defaultValue={profileChange.qualificationChanges?.vehicleCount || ''}
                disabled={!isEditable}
                placeholder="请输入新的自有车辆数量"
              />
            </div>
            <div className="form-group">
              <label htmlFor="driverCount">持证司机数量</label>
              <input
                id="driverCount"
                name="driverCount"
                type="number"
                min="1"
                defaultValue={profileChange.qualificationChanges?.driverCount || ''}
                disabled={!isEditable}
                placeholder="请输入新的持证司机数量"
              />
            </div>
            <div className="form-group">
              <label htmlFor="serviceArea">服务区域</label>
              <input
                id="serviceArea"
                name="serviceArea"
                defaultValue={profileChange.qualificationChanges?.serviceArea || ''}
                disabled={!isEditable}
                placeholder="请输入新的服务区域"
              />
            </div>
            {isEditable && (
              <div className="actions">
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => setActiveTab('business')}
                >
                  上一步
                </button>
                <button type="submit" className="btn btn-primary" disabled={saving}>
                  {saving ? '保存中...' : '保存'}
                </button>
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => setActiveTab('bank')}
                >
                  下一步
                </button>
              </div>
            )}
          </form>
        )}

        {activeTab === 'bank' && (
          <form onSubmit={handleSaveBankInfoChanges}>
            <div className="form-group">
              <label htmlFor="bankName">开户银行</label>
              <input
                id="bankName"
                name="bankName"
                defaultValue={profileChange.bankInfoChanges?.bankName || ''}
                disabled={!isEditable}
                placeholder="请输入新的开户银行"
              />
            </div>
            <div className="form-group">
              <label htmlFor="bankAccount">银行账号</label>
              <input
                id="bankAccount"
                name="bankAccount"
                defaultValue={profileChange.bankInfoChanges?.bankAccount || ''}
                disabled={!isEditable}
                placeholder="请输入新的银行账号"
              />
            </div>
            <div className="form-group">
              <label htmlFor="accountName">账户名称</label>
              <input
                id="accountName"
                name="accountName"
                defaultValue={profileChange.bankInfoChanges?.accountName || ''}
                disabled={!isEditable}
                placeholder="请输入新的账户名称"
              />
            </div>
            {isEditable && (
              <div className="actions">
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => setActiveTab('qualification')}
                >
                  上一步
                </button>
                <button type="submit" className="btn btn-primary" disabled={saving}>
                  {saving ? '保存中...' : '保存'}
                </button>
              </div>
            )}
          </form>
        )}
      </div>

      {isEditable && (
        <div className="card">
          <h2 className="card-title">提交申请</h2>
          <p style={{ marginBottom: '1rem', color: '#6c757d' }}>
            确认所有变更信息填写完整后，点击下方按钮提交资料变更申请。提交后将进入审核流程。
          </p>
          <button
            type="button"
            className="btn btn-success"
            onClick={handleSubmit}
          >
            提交资料变更申请
          </button>
        </div>
      )}

      {!isEditable && (
        <div className="card">
          <h2 className="card-title">状态说明</h2>
          <div className="alert alert-info">
            当前申请状态为 <strong>{getProfileChangeStatusLabel(profileChange.status)}</strong>，
            处于审核流程中。请等待审核结果。
          </div>
          <div className="actions">
            <a href="/profile-change/list" className="btn btn-secondary">
              返回列表
            </a>
          </div>
        </div>
      )}
    </div>
  );
}
