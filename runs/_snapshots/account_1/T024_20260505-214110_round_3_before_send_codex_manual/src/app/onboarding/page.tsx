'use client';

import { useState, useCallback } from 'react';
import { OnboardingStatus } from '@prisma/client';
import { 
  saveBasicInfo, 
  saveBusinessInfo, 
  saveQualificationInfo, 
  saveBankInfo,
  submitOnboarding,
  createOnboarding
} from '../actions';
import { getStatusLabel, isEditableStatus } from '../../lib/state-machine';

const MOCK_USER_ID = 'user-1';
const MOCK_ROLE = 'MEMBER';

type TabType = 'basic' | 'business' | 'qualification' | 'bank';

const tabs: { key: TabType; label: string }[] = [
  { key: 'basic', label: '基本信息' },
  { key: 'business', label: '工商信息' },
  { key: 'qualification', label: '资质信息' },
  { key: 'bank', label: '银行信息' },
];

type MockOnboarding = {
  id: string;
  carrierName: string | null;
  status: OnboardingStatus;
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
  rejectionReasons: {
    id: string;
    category: string;
    reason: string;
    suggestion: string | null;
    isResolved: boolean;
    createdAt: Date;
  }[];
};

export default function OnboardingPage() {
  const [activeTab, setActiveTab] = useState<TabType>('basic');
  const [message, setMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [saving, setSaving] = useState(false);
  const [onboarding, setOnboarding] = useState<MockOnboarding>({
    id: 'mock-onboarding-1',
    carrierName: '测试承运商',
    status: OnboardingStatus.DRAFT,
    basicInfo: null,
    businessInfo: null,
    qualificationInfo: null,
    bankInfo: null,
    rejectionReasons: [],
  });

  const showMessage = useCallback((type: 'success' | 'error', text: string) => {
    setMessage({ type, text });
    setTimeout(() => setMessage(null), 3000);
  }, []);

  const handleSaveBasicInfo = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setSaving(true);
    
    const formData = new FormData(e.currentTarget);
    formData.append('userId', MOCK_USER_ID);
    formData.append('onboardingId', onboarding.id);

    try {
      const result = await saveBasicInfo(formData);
      if (result.success) {
        showMessage('success', '基本信息保存成功');
        setOnboarding(prev => ({
          ...prev,
          basicInfo: {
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

  const handleSaveBusinessInfo = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setSaving(true);
    
    const formData = new FormData(e.currentTarget);
    formData.append('userId', MOCK_USER_ID);
    formData.append('onboardingId', onboarding.id);

    try {
      const result = await saveBusinessInfo(formData);
      if (result.success) {
        showMessage('success', '工商信息保存成功');
        setOnboarding(prev => ({
          ...prev,
          businessInfo: {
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

  const handleSaveQualificationInfo = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setSaving(true);
    
    const formData = new FormData(e.currentTarget);
    formData.append('userId', MOCK_USER_ID);
    formData.append('onboardingId', onboarding.id);

    try {
      const result = await saveQualificationInfo(formData);
      if (result.success) {
        showMessage('success', '资质信息保存成功');
        setOnboarding(prev => ({
          ...prev,
          qualificationInfo: {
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

  const handleSaveBankInfo = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setSaving(true);
    
    const formData = new FormData(e.currentTarget);
    formData.append('userId', MOCK_USER_ID);
    formData.append('onboardingId', onboarding.id);

    try {
      const result = await saveBankInfo(formData);
      if (result.success) {
        showMessage('success', '银行信息保存成功');
        setOnboarding(prev => ({
          ...prev,
          bankInfo: {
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
    if (!confirm('确定要提交入驻申请吗？提交后将进入审核流程。')) {
      return;
    }

    try {
      const result = await submitOnboarding(onboarding.id, MOCK_USER_ID);
      if (result.success) {
        showMessage('success', '提交成功，申请已进入审核流程');
        setOnboarding(prev => ({
          ...prev,
          status: OnboardingStatus.SUBMITTED,
        }));
      } else {
        showMessage('error', result.error || '提交失败');
      }
    } catch (err) {
      showMessage('error', '提交失败，请重试');
    }
  };

  const isEditable = isEditableStatus(onboarding.status);
  const statusClass = `status-${onboarding.status.toLowerCase().replace('_', '-')}`;

  const hasRejectionReasons = onboarding.rejectionReasons.length > 0;
  const unresolvedReasons = onboarding.rejectionReasons.filter(r => !r.isResolved);

  return (
    <div className="container">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
        <h1 style={{ color: '#1e3a5f' }}>承运商入驻申请</h1>
        <span className={`status-badge ${statusClass}`}>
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
              <div style={{ marginTop: '0.5rem', fontSize: '0.875rem', color: '#6c757d' }}>
                {reason.isResolved ? '✓ 已解决' : '⚠ 待处理'}
              </div>
            </div>
          ))}
        </div>
      )}

      <div className="card">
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
          <form onSubmit={handleSaveBasicInfo}>
            <div className="form-group">
              <label htmlFor="carrierName">承运商名称</label>
              <input
                id="carrierName"
                name="carrierName"
                defaultValue={onboarding.carrierName || ''}
                disabled={!isEditable}
              />
            </div>
            <div className="form-group">
              <label htmlFor="contactName">联系人姓名</label>
              <input
                id="contactName"
                name="contactName"
                defaultValue={onboarding.basicInfo?.contactName || ''}
                disabled={!isEditable}
              />
            </div>
            <div className="form-group">
              <label htmlFor="contactPhone">联系电话</label>
              <input
                id="contactPhone"
                name="contactPhone"
                defaultValue={onboarding.basicInfo?.contactPhone || ''}
                disabled={!isEditable}
              />
            </div>
            <div className="form-group">
              <label htmlFor="contactEmail">联系邮箱</label>
              <input
                id="contactEmail"
                name="contactEmail"
                type="email"
                defaultValue={onboarding.basicInfo?.contactEmail || ''}
                disabled={!isEditable}
              />
            </div>
            <div className="form-group">
              <label htmlFor="companyAddress">公司地址</label>
              <input
                id="companyAddress"
                name="companyAddress"
                defaultValue={onboarding.basicInfo?.companyAddress || ''}
                disabled={!isEditable}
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
          <form onSubmit={handleSaveBusinessInfo}>
            <div className="form-group">
              <label htmlFor="businessLicense">营业执照编号</label>
              <input
                id="businessLicense"
                name="businessLicense"
                defaultValue={onboarding.businessInfo?.businessLicense || ''}
                disabled={!isEditable}
              />
            </div>
            <div className="form-group">
              <label htmlFor="unifiedSocialCode">统一社会信用代码</label>
              <input
                id="unifiedSocialCode"
                name="unifiedSocialCode"
                defaultValue={onboarding.businessInfo?.unifiedSocialCode || ''}
                disabled={!isEditable}
              />
            </div>
            <div className="form-group">
              <label htmlFor="legalPerson">法定代表人</label>
              <input
                id="legalPerson"
                name="legalPerson"
                defaultValue={onboarding.businessInfo?.legalPerson || ''}
                disabled={!isEditable}
              />
            </div>
            <div className="form-group">
              <label htmlFor="businessScope">经营范围</label>
              <input
                id="businessScope"
                name="businessScope"
                defaultValue={onboarding.businessInfo?.businessScope || ''}
                disabled={!isEditable}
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
          <form onSubmit={handleSaveQualificationInfo}>
            <div className="form-group">
              <label htmlFor="roadTransportLicense">道路运输经营许可证编号</label>
              <input
                id="roadTransportLicense"
                name="roadTransportLicense"
                defaultValue={onboarding.qualificationInfo?.roadTransportLicense || ''}
                disabled={!isEditable}
              />
            </div>
            <div className="form-group">
              <label htmlFor="vehicleCount">自有车辆数量</label>
              <input
                id="vehicleCount"
                name="vehicleCount"
                type="number"
                min="1"
                defaultValue={onboarding.qualificationInfo?.vehicleCount || ''}
                disabled={!isEditable}
              />
            </div>
            <div className="form-group">
              <label htmlFor="driverCount">持证司机数量</label>
              <input
                id="driverCount"
                name="driverCount"
                type="number"
                min="1"
                defaultValue={onboarding.qualificationInfo?.driverCount || ''}
                disabled={!isEditable}
              />
            </div>
            <div className="form-group">
              <label htmlFor="serviceArea">服务区域</label>
              <input
                id="serviceArea"
                name="serviceArea"
                defaultValue={onboarding.qualificationInfo?.serviceArea || ''}
                disabled={!isEditable}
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
          <form onSubmit={handleSaveBankInfo}>
            <div className="form-group">
              <label htmlFor="bankName">开户银行</label>
              <input
                id="bankName"
                name="bankName"
                defaultValue={onboarding.bankInfo?.bankName || ''}
                disabled={!isEditable}
              />
            </div>
            <div className="form-group">
              <label htmlFor="bankAccount">银行账号</label>
              <input
                id="bankAccount"
                name="bankAccount"
                defaultValue={onboarding.bankInfo?.bankAccount || ''}
                disabled={!isEditable}
              />
            </div>
            <div className="form-group">
              <label htmlFor="accountName">账户名称</label>
              <input
                id="accountName"
                name="accountName"
                defaultValue={onboarding.bankInfo?.accountName || ''}
                disabled={!isEditable}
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
            确认所有信息填写完整后，点击下方按钮提交入驻申请。提交后将进入审核流程。
          </p>
          <button
            type="button"
            className="btn btn-success"
            onClick={handleSubmit}
          >
            提交入驻申请
          </button>
        </div>
      )}

      {!isEditable && (
        <div className="card">
          <h2 className="card-title">状态说明</h2>
          <div className="alert alert-info">
            当前申请状态为 <strong>{getStatusLabel(onboarding.status)}</strong>，
            处于审核流程中。请等待审核结果。
          </div>
          <div className="actions">
            <a href="/onboarding/list" className="btn btn-secondary">
              返回列表
            </a>
          </div>
        </div>
      )}
    </div>
  );
}
