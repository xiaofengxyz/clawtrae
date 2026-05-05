'use client';

import { useState, useEffect } from 'react';

interface UsageType {
  apiCall: number | null;
  storage: number | null;
  bandwidth: number | null;
  compute: number | null;
}

interface UsageMetrics {
  apiCall: number;
  storage: number;
  bandwidth: number;
  compute: number;
}

interface UsageStatus {
  teamId: string;
  periodId: string;
  limits: UsageMetrics;
  usage: UsageMetrics;
  percentages: UsageType;
  status: {
    exceeded: string[];
    critical: string[];
    warning: string[];
  };
  period: {
    start: string;
    end: string;
    daysRemaining: number;
  };
}

interface BillingSummary {
  teamId: string;
  subscription: {
    id: string;
    planName: string;
    planSlug: string;
    status: string;
    billingCycle: string;
    basePrice: string;
    startDate: string;
    endDate?: string;
    nextBillingDate?: string;
    daysUntilBilling?: number;
  };
  currentPeriod: {
    id: string;
    start: string;
    end: string;
    daysRemaining: number;
    estimatedCost: string;
    actualCost?: string;
  } | null;
  estimate: {
    basePrice: string;
    usageCost: string;
    overageCost: string;
    tax: string;
    total: string;
    formatted: {
      basePrice: string;
      usageCost: string;
      overageCost: string;
      tax: string;
      total: string;
    };
  };
  invoices: {
    outstanding: {
      id: string;
      invoiceNumber: string;
      status: string;
      amount: string;
      tax: string;
      dueDate: string;
      formattedAmount: string;
    }[];
    totalOutstanding: string;
    formattedTotalOutstanding: string;
    latest: {
      id: string;
      invoiceNumber: string;
      status: string;
      amount: string;
      dueDate: string;
      periodStart?: string;
      periodEnd?: string;
    } | null;
  };
  breakdown: {
    type: string;
    usage: number;
    limit: number | null;
    cost: string;
    overage: number;
    overageCost: string;
    formattedOverageCost: string;
  }[];
}

interface Alert {
  id: string;
  teamId: string;
  periodId?: string;
  alertType: string;
  level: string;
  status: string;
  title: string;
  message: string;
  threshold?: number;
  currentValue?: number;
  percentage?: number;
  createdAt: string;
  sentAt?: string;
  acknowledgedAt?: string;
}

interface MockData {
  teamId: string;
  teamName: string;
  usageStatus: UsageStatus;
  billingSummary: BillingSummary;
  alerts: Alert[];
}

const formatNumber = (num: number): string => {
  return num.toLocaleString();
};

const getPercentageColor = (percentage: number | null): string => {
  if (percentage === null) return 'text-gray-400';
  if (percentage >= 100) return 'text-red-600';
  if (percentage >= 90) return 'text-orange-600';
  if (percentage >= 70) return 'text-yellow-600';
  return 'text-green-600';
};

const getProgressBarColor = (percentage: number | null): string => {
  if (percentage === null) return 'bg-gray-200';
  if (percentage >= 100) return 'bg-red-500';
  if (percentage >= 90) return 'bg-orange-500';
  if (percentage >= 70) return 'bg-yellow-500';
  return 'bg-green-500';
};

const getAlertLevelColor = (level: string): string => {
  switch (level) {
    case 'CRITICAL':
      return 'bg-red-100 text-red-800 border-red-200';
    case 'WARNING':
      return 'bg-yellow-100 text-yellow-800 border-yellow-200';
    case 'INFO':
      return 'bg-blue-100 text-blue-800 border-blue-200';
    default:
      return 'bg-gray-100 text-gray-800 border-gray-200';
  }
};

const getAlertLevelBadge = (level: string): string => {
  switch (level) {
    case 'CRITICAL':
      return 'bg-red-500';
    case 'WARNING':
      return 'bg-yellow-500';
    case 'INFO':
      return 'bg-blue-500';
    default:
      return 'bg-gray-500';
  }
};

const generateMockData = (): MockData => {
  const teamId = 'team_abc123';
  const now = new Date();
  const periodStart = new Date(now.getFullYear(), now.getMonth(), 1);
  const periodEnd = new Date(now.getFullYear(), now.getMonth() + 1, 1);
  const daysRemaining = Math.ceil((periodEnd.getTime() - now.getTime()) / (1000 * 60 * 60 * 24));

  const apiCallUsage = 7500;
  const apiCallLimit = 10000;
  const storageUsage = 45;
  const storageLimit = 100;
  const bandwidthUsage = 95;
  const bandwidthLimit = 100;
  const computeUsage = 120;
  const computeLimit = 100;

  return {
    teamId,
    teamName: 'Awesome Corp',
    usageStatus: {
      teamId,
      periodId: 'period_xyz789',
      limits: {
        apiCall: apiCallLimit,
        storage: storageLimit,
        bandwidth: bandwidthLimit,
        compute: computeLimit,
      },
      usage: {
        apiCall: apiCallUsage,
        storage: storageUsage,
        bandwidth: bandwidthUsage,
        compute: computeUsage,
      },
      percentages: {
        apiCall: (apiCallUsage / apiCallLimit) * 100,
        storage: (storageUsage / storageLimit) * 100,
        bandwidth: (bandwidthUsage / bandwidthLimit) * 100,
        compute: (computeUsage / computeLimit) * 100,
      },
      status: {
        exceeded: ['compute'],
        critical: ['bandwidth'],
        warning: ['apiCall'],
      },
      period: {
        start: periodStart.toISOString(),
        end: periodEnd.toISOString(),
        daysRemaining,
      },
    },
    billingSummary: {
      teamId,
      subscription: {
        id: 'sub_12345',
        planName: 'Professional',
        planSlug: 'professional',
        status: 'ACTIVE',
        billingCycle: 'MONTHLY',
        basePrice: '99.00',
        startDate: periodStart.toISOString(),
        nextBillingDate: periodEnd.toISOString(),
        daysUntilBilling: daysRemaining,
      },
      currentPeriod: {
        id: 'period_xyz789',
        start: periodStart.toISOString(),
        end: periodEnd.toISOString(),
        daysRemaining,
        estimatedCost: '124.50',
      },
      estimate: {
        basePrice: '99.00',
        usageCost: '0.00',
        overageCost: '20.00',
        tax: '5.50',
        total: '124.50',
        formatted: {
          basePrice: '$99.00',
          usageCost: '$0.00',
          overageCost: '$20.00',
          tax: '$5.50',
          total: '$124.50',
        },
      },
      invoices: {
        outstanding: [
          {
            id: 'inv_001',
            invoiceNumber: 'INV-20260401-ABC123',
            status: 'OVERDUE',
            amount: '124.50',
            tax: '5.50',
            dueDate: new Date(now.getFullYear(), now.getMonth(), 15).toISOString(),
            formattedAmount: '$130.00',
          },
        ],
        totalOutstanding: '130.00',
        formattedTotalOutstanding: '$130.00',
        latest: null,
      },
      breakdown: [
        {
          type: 'apiCall',
          usage: apiCallUsage,
          limit: apiCallLimit,
          cost: '0.00',
          overage: 0,
          overageCost: '0.00',
          formattedOverageCost: '$0.00',
        },
        {
          type: 'storage',
          usage: storageUsage,
          limit: storageLimit,
          cost: '0.00',
          overage: 0,
          overageCost: '0.00',
          formattedOverageCost: '$0.00',
        },
        {
          type: 'bandwidth',
          usage: bandwidthUsage,
          limit: bandwidthLimit,
          cost: '0.00',
          overage: 0,
          overageCost: '0.00',
          formattedOverageCost: '$0.00',
        },
        {
          type: 'compute',
          usage: computeUsage,
          limit: computeLimit,
          cost: '0.00',
          overage: 20,
          overageCost: '20.00',
          formattedOverageCost: '$20.00',
        },
      ],
    },
    alerts: [
      {
        id: 'alert_001',
        teamId,
        periodId: 'period_xyz789',
        alertType: 'usage_exceeded',
        level: 'CRITICAL',
        status: 'SENT',
        title: 'Compute Usage Exceeded',
        message: 'Your compute usage is at 120% of your 100 limit. Current usage: 120.',
        threshold: 100,
        currentValue: 120,
        percentage: 120,
        createdAt: now.toISOString(),
        sentAt: now.toISOString(),
      },
      {
        id: 'alert_002',
        teamId,
        periodId: 'period_xyz789',
        alertType: 'usage_critical',
        level: 'CRITICAL',
        status: 'SENT',
        title: 'Bandwidth Usage Alert',
        message: 'Your bandwidth usage is at 95% of your 100 limit. Current usage: 95.',
        threshold: 100,
        currentValue: 95,
        percentage: 95,
        createdAt: now.toISOString(),
        sentAt: now.toISOString(),
      },
      {
        id: 'alert_003',
        teamId,
        periodId: 'period_xyz789',
        alertType: 'usage_warning',
        level: 'WARNING',
        status: 'PENDING',
        title: 'API Calls Usage Alert',
        message: 'Your API calls usage is at 75% of your 10000 limit. Current usage: 7500.',
        threshold: 10000,
        currentValue: 7500,
        percentage: 75,
        createdAt: now.toISOString(),
      },
      {
        id: 'alert_004',
        teamId,
        alertType: 'invoice_overdue',
        level: 'CRITICAL',
        status: 'SENT',
        title: 'Invoice Overdue',
        message: 'Invoice INV-20260401-ABC123 is overdue. Amount due: $130.00.',
        createdAt: now.toISOString(),
        sentAt: now.toISOString(),
      },
    ],
  };
};

const UsageCard = ({
  title,
  icon,
  usage,
  limit,
  percentage,
}: {
  title: string;
  icon: string;
  usage: number;
  limit: number;
  percentage: number | null;
}) => {
  const displayPercentage = percentage ?? 0;
  const isUnlimited = limit <= 0;

  return (
    <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-6">
      <div className="flex items-center justify-between mb-4">
        <h3 className="text-sm font-medium text-gray-500">{title}</h3>
        <span className="text-2xl">{icon}</span>
      </div>
      <div className="mb-2">
        <span className={`text-2xl font-bold ${getPercentageColor(percentage)}`}>
          {formatNumber(usage)}
        </span>
        {!isUnlimited && (
          <span className="text-sm text-gray-400"> / {formatNumber(limit)}</span>
        )}
        {isUnlimited && (
          <span className="text-sm text-gray-400"> / Unlimited</span>
        )}
      </div>
      {!isUnlimited && (
        <>
          <div className="w-full bg-gray-200 rounded-full h-2.5 mb-2">
            <div
              className={`h-2.5 rounded-full transition-all duration-500 ${getProgressBarColor(percentage)}`}
              style={{ width: `${Math.min(displayPercentage, 100)}%` }}
            />
          </div>
          <p className={`text-sm font-medium ${getPercentageColor(percentage)}`}>
            {displayPercentage.toFixed(1)}% used
          </p>
        </>
      )}
    </div>
  );
};

const AlertCard = ({ alert, onAcknowledge, onResolve }: {
  alert: Alert;
  onAcknowledge?: (id: string) => void;
  onResolve?: (id: string) => void;
}) => {
  return (
    <div className={`border rounded-lg p-4 ${getAlertLevelColor(alert.level)}`}>
      <div className="flex items-start justify-between">
        <div className="flex items-start gap-3">
          <span className={`inline-flex items-center justify-center w-2 h-2 rounded-full ${getAlertLevelBadge(alert.level)} mt-2`} />
          <div>
            <h4 className="font-semibold">{alert.title}</h4>
            <p className="text-sm mt-1 opacity-80">{alert.message}</p>
            <div className="flex items-center gap-4 mt-2 text-xs opacity-70">
              <span>Type: {alert.alertType.replace('_', ' ')}</span>
              <span>Status: {alert.status}</span>
              {alert.percentage && (
                <span>{alert.percentage.toFixed(1)}%</span>
              )}
            </div>
          </div>
        </div>
        <div className="flex gap-2">
          {alert.status === 'PENDING' || alert.status === 'SENT' ? (
            <>
              {onAcknowledge && (
                <button
                  onClick={() => onAcknowledge(alert.id)}
                  className="px-3 py-1 text-xs font-medium rounded bg-white border border-gray-300 hover:bg-gray-50"
                >
                  Acknowledge
                </button>
              )}
              {onResolve && (
                <button
                  onClick={() => onResolve(alert.id)}
                  className="px-3 py-1 text-xs font-medium rounded bg-green-500 text-white hover:bg-green-600"
                >
                  Resolve
                </button>
              )}
            </>
          ) : (
            <span className="text-xs opacity-60">{alert.status}</span>
          )}
        </div>
      </div>
    </div>
  );
};

export default function DashboardPage() {
  const [data, setData] = useState<MockData | null>(null);
  const [loading, setLoading] = useState(true);
  const [alerts, setAlerts] = useState<Alert[]>([]);

  useEffect(() => {
    const fetchData = async () => {
      setLoading(true);
      await new Promise((resolve) => setTimeout(resolve, 500));
      const mockData = generateMockData();
      setData(mockData);
      setAlerts(mockData.alerts);
      setLoading(false);
    };

    fetchData();
  }, []);

  const handleAcknowledgeAlert = (alertId: string) => {
    setAlerts((prev) =>
      prev.map((alert) =>
        alert.id === alertId
          ? { ...alert, status: 'ACKNOWLEDGED' as const, acknowledgedAt: new Date().toISOString() }
          : alert
      )
    );
  };

  const handleResolveAlert = (alertId: string) => {
    setAlerts((prev) =>
      prev.map((alert) =>
        alert.id === alertId
          ? { ...alert, status: 'RESOLVED' as const, resolvedAt: new Date().toISOString() }
          : alert
      )
    );
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <div className="text-center">
          <div className="inline-block h-8 w-8 animate-spin rounded-full border-4 border-solid border-current border-r-transparent align-[-0.125em] motion-reduce:animate-[spin_1.5s_linear_infinite]" />
          <p className="mt-4 text-gray-500">Loading dashboard...</p>
        </div>
      </div>
    );
  }

  if (!data) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <div className="text-center">
          <p className="text-gray-500">No data available</p>
        </div>
      </div>
    );
  }

  const { usageStatus, billingSummary, teamName } = data;
  const activeAlerts = alerts.filter((a) => a.status === 'PENDING' || a.status === 'SENT');
  const criticalAlerts = activeAlerts.filter((a) => a.level === 'CRITICAL');
  const warningAlerts = activeAlerts.filter((a) => a.level === 'WARNING');

  return (
    <div className="min-h-screen bg-gray-50">
      <header className="bg-white shadow-sm border-b border-gray-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6">
          <div className="flex items-center justify-between">
            <div>
              <h1 className="text-2xl font-bold text-gray-900">
                SaaS 订阅与用量看板
              </h1>
              <p className="mt-1 text-sm text-gray-500">
                {teamName} · Billing Period: {new Date(usageStatus.period.start).toLocaleDateString()} -{' '}
                {new Date(usageStatus.period.end).toLocaleDateString()} ·{' '}
                <span className="font-medium text-blue-600">
                  {usageStatus.period.daysRemaining} days remaining
                </span>
              </p>
            </div>
            <div className="flex items-center gap-4">
              <div className="flex items-center gap-2">
                {criticalAlerts.length > 0 && (
                  <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-red-100 text-red-800">
                    {criticalAlerts.length} Critical
                  </span>
                )}
                {warningAlerts.length > 0 && (
                  <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-yellow-100 text-yellow-800">
                    {warningAlerts.length} Warning
                  </span>
                )}
              </div>
              <div className="text-right">
                <p className="text-sm text-gray-500">Subscription</p>
                <p className="font-semibold text-gray-900">
                  {billingSummary.subscription.planName}
                </p>
              </div>
            </div>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {activeAlerts.length > 0 && (
          <div className="mb-8">
            <h2 className="text-lg font-semibold text-gray-900 mb-4 flex items-center gap-2">
              <span className="w-2 h-2 bg-red-500 rounded-full animate-pulse" />
              Active Alerts ({activeAlerts.length})
            </h2>
            <div className="space-y-3">
              {activeAlerts.map((alert) => (
                <AlertCard
                  key={alert.id}
                  alert={alert}
                  onAcknowledge={handleAcknowledgeAlert}
                  onResolve={handleResolveAlert}
                />
              ))}
            </div>
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 mb-8">
          <UsageCard
            title="API Calls"
            icon="📊"
            usage={usageStatus.usage.apiCall}
            limit={usageStatus.limits.apiCall}
            percentage={usageStatus.percentages.apiCall}
          />
          <UsageCard
            title="Storage (GB)"
            icon="💾"
            usage={usageStatus.usage.storage}
            limit={usageStatus.limits.storage}
            percentage={usageStatus.percentages.storage}
          />
          <UsageCard
            title="Bandwidth (GB)"
            icon="📡"
            usage={usageStatus.usage.bandwidth}
            limit={usageStatus.limits.bandwidth}
            percentage={usageStatus.percentages.bandwidth}
          />
          <UsageCard
            title="Compute (hours)"
            icon="⚡"
            usage={usageStatus.usage.compute}
            limit={usageStatus.limits.compute}
            percentage={usageStatus.percentages.compute}
          />
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
          <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-6">
            <h2 className="text-lg font-semibold text-gray-900 mb-6">
              账单预估
            </h2>
            <div className="space-y-4">
              <div className="flex items-center justify-between pb-4 border-b border-gray-100">
                <span className="text-gray-600">Base Plan</span>
                <span className="font-medium">{billingSummary.estimate.formatted.basePrice}</span>
              </div>
              <div className="flex items-center justify-between pb-4 border-b border-gray-100">
                <span className="text-gray-600">Usage Cost</span>
                <span className="font-medium">{billingSummary.estimate.formatted.usageCost}</span>
              </div>
              <div className="flex items-center justify-between pb-4 border-b border-gray-100">
                <span className="text-gray-600">Overage Cost</span>
                <span className={`font-medium ${billingSummary.estimate.overageCost !== '0.00' ? 'text-red-600' : ''}`}>
                  {billingSummary.estimate.formatted.overageCost}
                </span>
              </div>
              <div className="flex items-center justify-between pb-4 border-b border-gray-100">
                <span className="text-gray-600">Tax</span>
                <span className="font-medium">{billingSummary.estimate.formatted.tax}</span>
              </div>
              <div className="flex items-center justify-between pt-2">
                <span className="text-lg font-semibold text-gray-900">Estimated Total</span>
                <span className="text-2xl font-bold text-gray-900">
                  {billingSummary.estimate.formatted.total}
                </span>
              </div>
            </div>

            {billingSummary.invoices.outstanding.length > 0 && (
              <div className="mt-6 p-4 bg-red-50 rounded-lg border border-red-200">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="font-semibold text-red-800">
                      {billingSummary.invoices.outstanding.length} Overdue Invoice(s)
                    </p>
                    <p className="text-sm text-red-600 mt-1">
                      Total outstanding: {billingSummary.invoices.formattedTotalOutstanding}
                    </p>
                  </div>
                  <button className="px-4 py-2 bg-red-600 text-white text-sm font-medium rounded-lg hover:bg-red-700 transition-colors">
                    Pay Now
                  </button>
                </div>
              </div>
            )}
          </div>

          <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-6">
            <h2 className="text-lg font-semibold text-gray-900 mb-6">
              用量详情与超额
            </h2>
            <div className="space-y-4">
              {billingSummary.breakdown.map((item) => {
                const typeLabels: Record<string, string> = {
                  apiCall: 'API Calls',
                  storage: 'Storage',
                  bandwidth: 'Bandwidth',
                  compute: 'Compute',
                };
                const typeIcons: Record<string, string> = {
                  apiCall: '📊',
                  storage: '💾',
                  bandwidth: '📡',
                  compute: '⚡',
                };
                const isOverLimit = item.overage > 0;
                const percentage = item.limit ? (item.usage / item.limit) * 100 : 0;

                return (
                  <div
                    key={item.type}
                    className={`p-4 rounded-lg border ${isOverLimit ? 'bg-red-50 border-red-200' : 'bg-gray-50 border-gray-200'}`}
                  >
                    <div className="flex items-center justify-between mb-3">
                      <div className="flex items-center gap-2">
                        <span className="text-lg">{typeIcons[item.type]}</span>
                        <span className="font-medium text-gray-700">{typeLabels[item.type]}</span>
                      </div>
                      {isOverLimit && (
                        <span className="text-xs font-medium text-red-600 bg-red-100 px-2 py-1 rounded">
                          Overage: {item.formattedOverageCost}
                        </span>
                      )}
                    </div>
                    <div className="flex items-center justify-between mb-2">
                      <span className="text-sm text-gray-500">
                        {item.usage.toLocaleString()} / {item.limit?.toLocaleString() || 'Unlimited'}
                      </span>
                      {item.limit && (
                        <span className={`text-sm font-medium ${getPercentageColor(percentage)}`}>
                          {percentage.toFixed(1)}%
                        </span>
                      )}
                    </div>
                    {item.limit && (
                      <div className="w-full bg-gray-200 rounded-full h-2">
                        <div
                          className={`h-2 rounded-full transition-all duration-500 ${getProgressBarColor(percentage)}`}
                          style={{ width: `${Math.min(percentage, 100)}%` }}
                        />
                      </div>
                    )}
                    {isOverLimit && (
                      <div className="mt-3 pt-3 border-t border-red-200">
                        <div className="flex items-center justify-between text-sm">
                          <span className="text-red-600">Over limit:</span>
                          <span className="font-medium text-red-700">
                            {item.overage.toLocaleString()} units
                          </span>
                        </div>
                        <div className="flex items-center justify-between text-sm mt-1">
                          <span className="text-red-600">Overage cost:</span>
                          <span className="font-medium text-red-700">
                            {item.formattedOverageCost}
                          </span>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        <div className="mt-8 bg-white rounded-xl shadow-sm border border-gray-200 p-6">
          <h2 className="text-lg font-semibold text-gray-900 mb-4">
            架构概览
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <div className="p-4 bg-blue-50 rounded-lg border border-blue-200">
              <h3 className="font-semibold text-blue-800 mb-2">📊 Data Layer</h3>
              <ul className="text-sm text-blue-700 space-y-1">
                <li>• Prisma + PostgreSQL</li>
                <li>• 10+ 数据模型</li>
                <li>• 状态机枚举</li>
                <li>• 索引优化</li>
              </ul>
            </div>
            <div className="p-4 bg-green-50 rounded-lg border border-green-200">
              <h3 className="font-semibold text-green-800 mb-2">🔧 Business Layer</h3>
              <ul className="text-sm text-green-700 space-y-1">
                <li>• Repository 模式</li>
                <li>• 服务层封装</li>
                <li>• 状态机管理</li>
                <li>• 统一错误处理</li>
              </ul>
            </div>
            <div className="p-4 bg-purple-50 rounded-lg border border-purple-200">
              <h3 className="font-semibold text-purple-800 mb-2">✨ Features</h3>
              <ul className="text-sm text-purple-700 space-y-1">
                <li>• 按团队用量封顶</li>
                <li>• 实时账单预估</li>
                <li>• 超额提醒状态流</li>
                <li>• 边界条件验证</li>
              </ul>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
