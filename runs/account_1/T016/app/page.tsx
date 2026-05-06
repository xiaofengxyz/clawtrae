import { listPlans } from '@/lib/plans';
import { prisma } from '@/lib/prisma';

export default async function Page() {
  const plans = await listPlans({ isActive: true });
  const teams = await prisma.team.findMany({
    take: 10,
    orderBy: { createdAt: 'desc' },
    include: {
      _count: {
        select: { subscriptions: true, invoices: true, alerts: true },
      },
    },
  });

  const recentSubscriptions = await prisma.subscription.findMany({
    take: 10,
    orderBy: { createdAt: 'desc' },
    include: { plan: true, team: true },
  });

  const recentInvoices = await prisma.invoice.findMany({
    take: 10,
    orderBy: { createdAt: 'desc' },
    include: { team: true },
  });

  const recentAlerts = await prisma.alert.findMany({
    take: 10,
    orderBy: { createdAt: 'desc' },
    include: { team: true },
  });

  return (
    <main className="min-h-screen bg-gray-50 p-8">
      <div className="max-w-7xl mx-auto">
        <header className="mb-8">
          <h1 className="text-3xl font-bold text-gray-900 mb-2">
            SaaS 订阅与用量看板
          </h1>
          <p className="text-gray-600">
            管理订阅套餐、跟踪用量、处理账单和监控提醒
          </p>
        </header>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 mb-8">
          <StatCard
            title="活跃套餐"
            value={plans.length}
            subtitle="可订阅方案"
            color="bg-blue-500"
          />
          <StatCard
            title="团队数量"
            value={teams.length}
            subtitle="注册团队"
            color="bg-green-500"
          />
          <StatCard
            title="活跃订阅"
            value={recentSubscriptions.filter(s => s.status === 'ACTIVE').length}
            subtitle="当前生效"
            color="bg-purple-500"
          />
          <StatCard
            title="待处理提醒"
            value={recentAlerts.filter(a => a.status === 'PENDING').length}
            subtitle="需要关注"
            color="bg-orange-500"
          />
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-8">
          <Section title="可用套餐" id="plans">
            <div className="space-y-3">
              {plans.map(plan => (
                <div
                  key={plan.id}
                  className="flex items-center justify-between p-4 bg-white rounded-lg border border-gray-200 hover:shadow-md transition-shadow"
                >
                  <div>
                    <h3 className="font-semibold text-gray-900">{plan.name}</h3>
                    <p className="text-sm text-gray-500">{plan.description || '无描述'}</p>
                    <div className="flex gap-4 mt-2 text-xs text-gray-500">
                      <span>价格: ¥{plan.price.toNumber()}/{plan.interval}</span>
                      <span>特性: {plan.features.length} 项</span>
                    </div>
                  </div>
                  <div className="text-right">
                    <span className={`px-2 py-1 text-xs rounded ${
                      plan.isPublic ? 'bg-green-100 text-green-700' : 'bg-gray-100 text-gray-600'
                    }`}>
                      {plan.isPublic ? '公开' : '私有'}
                    </span>
                  </div>
                </div>
              ))}
              {plans.length === 0 && (
                <p className="text-gray-500 text-center py-8">暂无可用套餐</p>
              )}
            </div>
          </Section>

          <Section title="团队列表" id="teams">
            <div className="space-y-3">
              {teams.map(team => (
                <div
                  key={team.id}
                  className="flex items-center justify-between p-4 bg-white rounded-lg border border-gray-200 hover:shadow-md transition-shadow"
                >
                  <div>
                    <h3 className="font-semibold text-gray-900">{team.name}</h3>
                    <p className="text-sm text-gray-500">/{team.slug}</p>
                  </div>
                  <div className="flex gap-3 text-xs">
                    <span className="px-2 py-1 bg-blue-100 text-blue-700 rounded">
                      订阅: {team._count.subscriptions}
                    </span>
                    <span className="px-2 py-1 bg-green-100 text-green-700 rounded">
                      账单: {team._count.invoices}
                    </span>
                    <span className={`px-2 py-1 rounded ${
                      team._count.alerts > 0 ? 'bg-orange-100 text-orange-700' : 'bg-gray-100 text-gray-600'
                    }`}>
                      提醒: {team._count.alerts}
                    </span>
                  </div>
                </div>
              ))}
              {teams.length === 0 && (
                <p className="text-gray-500 text-center py-8">暂无团队</p>
              )}
            </div>
          </Section>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 mb-8">
          <Section title="最近订阅" id="subscriptions">
            <div className="space-y-2">
              {recentSubscriptions.map(sub => (
                <div
                  key={sub.id}
                  className="p-3 bg-white rounded-lg border border-gray-200 text-sm"
                >
                  <div className="flex justify-between items-start">
                    <div>
                      <p className="font-medium text-gray-900">{sub.team?.name}</p>
                      <p className="text-gray-500">{sub.plan?.name}</p>
                    </div>
                    <StatusBadge status={sub.status} />
                  </div>
                  <p className="text-xs text-gray-400 mt-1">
                    创建于: {sub.createdAt.toLocaleDateString()}
                  </p>
                </div>
              ))}
              {recentSubscriptions.length === 0 && (
                <p className="text-gray-500 text-center py-4 text-sm">暂无订阅</p>
              )}
            </div>
          </Section>

          <Section title="最近账单" id="invoices">
            <div className="space-y-2">
              {recentInvoices.map(invoice => (
                <div
                  key={invoice.id}
                  className="p-3 bg-white rounded-lg border border-gray-200 text-sm"
                >
                  <div className="flex justify-between items-start">
                    <div>
                      <p className="font-medium text-gray-900">{invoice.invoiceNumber}</p>
                      <p className="text-gray-500">{invoice.team?.name}</p>
                    </div>
                    <div className="text-right">
                      <p className="font-semibold text-gray-900">¥{invoice.total.toNumber()}</p>
                      <InvoiceStatusBadge status={invoice.status} />
                    </div>
                  </div>
                  <p className="text-xs text-gray-400 mt-1">
                    创建于: {invoice.createdAt.toLocaleDateString()}
                  </p>
                </div>
              ))}
              {recentInvoices.length === 0 && (
                <p className="text-gray-500 text-center py-4 text-sm">暂无账单</p>
              )}
            </div>
          </Section>

          <Section title="最近提醒" id="alerts">
            <div className="space-y-2">
              {recentAlerts.map(alert => (
                <div
                  key={alert.id}
                  className="p-3 bg-white rounded-lg border border-gray-200 text-sm"
                >
                  <div className="flex justify-between items-start">
                    <div className="flex-1">
                      <AlertTypeBadge type={alert.type} />
                      <p className="text-gray-700 mt-1">{alert.message}</p>
                    </div>
                    <AlertStatusBadge status={alert.status} />
                  </div>
                  <p className="text-xs text-gray-400 mt-2">
                    {alert.team?.name} · {alert.createdAt.toLocaleDateString()}
                  </p>
                </div>
              ))}
              {recentAlerts.length === 0 && (
                <p className="text-gray-500 text-center py-4 text-sm">暂无提醒</p>
              )}
            </div>
          </Section>
        </div>

        <Section title="API 端点概览" id="api-endpoints">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
            <EndpointCard
              title="团队管理"
              endpoints={[
                'GET /api/teams',
                'POST /api/teams',
                'GET /api/teams/[teamId]',
              ]}
            />
            <EndpointCard
              title="套餐订阅"
              endpoints={[
                'GET /api/plans',
                'GET /api/subscriptions?teamId=xxx',
                'POST /api/subscriptions',
              ]}
            />
            <EndpointCard
              title="用量与账单"
              endpoints={[
                'GET /api/usage?teamId=xxx',
                'POST /api/usage',
                'GET /api/invoices?teamId=xxx',
              ]}
            />
            <EndpointCard
              title="预估与提醒"
              endpoints={[
                'GET /api/estimation?teamId=xxx',
                'GET /api/alerts?teamId=xxx',
                'GET /api/caps?teamId=xxx',
              ]}
            />
          </div>
        </Section>

        <footer className="mt-8 text-center text-gray-500 text-sm">
          <p>订阅与用量系统 · 基于 Next.js + Prisma + PostgreSQL</p>
        </footer>
      </div>
    </main>
  );
}

function StatCard({
  title,
  value,
  subtitle,
  color,
}: {
  title: string;
  value: number;
  subtitle: string;
  color: string;
}) {
  return (
    <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-6">
      <div className="flex items-center justify-between">
        <div>
          <p className="text-sm font-medium text-gray-600">{title}</p>
          <p className="text-3xl font-bold text-gray-900 mt-1">{value}</p>
          <p className="text-xs text-gray-500 mt-1">{subtitle}</p>
        </div>
        <div className={`w-12 h-12 ${color} rounded-lg opacity-20`} />
      </div>
    </div>
  );
}

function Section({
  title,
  id,
  children,
}: {
  title: string;
  id: string;
  children: React.ReactNode;
}) {
  return (
    <section id={id} className="bg-white rounded-xl shadow-sm border border-gray-200 p-6">
      <h2 className="text-lg font-semibold text-gray-900 mb-4">{title}</h2>
      {children}
    </section>
  );
}

function EndpointCard({
  title,
  endpoints,
}: {
  title: string;
  endpoints: string[];
}) {
  return (
    <div className="bg-gray-50 rounded-lg p-4">
      <h3 className="font-semibold text-gray-700 mb-2">{title}</h3>
      <ul className="space-y-1">
        {endpoints.map((endpoint, index) => (
          <li key={index} className="text-xs font-mono text-gray-600">
            {endpoint}
          </li>
        ))}
      </ul>
    </div>
  );
}

function StatusBadge({ status }: { status: string }) {
  const colors: Record<string, string> = {
    ACTIVE: 'bg-green-100 text-green-700',
    CANCELED: 'bg-gray-100 text-gray-600',
    PAST_DUE: 'bg-red-100 text-red-700',
    TRIALING: 'bg-blue-100 text-blue-700',
    INCOMPLETE: 'bg-yellow-100 text-yellow-700',
  };

  return (
    <span className={`px-2 py-1 text-xs rounded font-medium ${colors[status] || 'bg-gray-100 text-gray-600'}`}>
      {status}
    </span>
  );
}

function InvoiceStatusBadge({ status }: { status: string }) {
  const colors: Record<string, string> = {
    DRAFT: 'bg-gray-100 text-gray-600',
    OPEN: 'bg-blue-100 text-blue-700',
    PAID: 'bg-green-100 text-green-700',
    VOID: 'bg-gray-100 text-gray-500',
    UNCOLLECTIBLE: 'bg-red-100 text-red-700',
  };

  return (
    <span className={`px-2 py-1 text-xs rounded font-medium ${colors[status] || 'bg-gray-100 text-gray-600'}`}>
      {status}
    </span>
  );
}

function AlertTypeBadge({ type }: { type: string }) {
  const colors: Record<string, string> = {
    USAGE_THRESHOLD: 'bg-yellow-100 text-yellow-700',
    OVER_LIMIT: 'bg-red-100 text-red-700',
    INVOICE_REMINDER: 'bg-blue-100 text-blue-700',
  };

  return (
    <span className={`px-2 py-0.5 text-xs rounded font-medium ${colors[type] || 'bg-gray-100 text-gray-600'}`}>
      {type}
    </span>
  );
}

function AlertStatusBadge({ status }: { status: string }) {
  const colors: Record<string, string> = {
    PENDING: 'bg-orange-100 text-orange-700',
    SENT: 'bg-blue-100 text-blue-700',
    ACKNOWLEDGED: 'bg-green-100 text-green-700',
    DISMISSED: 'bg-gray-100 text-gray-500',
  };

  return (
    <span className={`px-2 py-0.5 text-xs rounded font-medium ${colors[status] || 'bg-gray-100 text-gray-600'}`}>
      {status}
    </span>
  );
}
