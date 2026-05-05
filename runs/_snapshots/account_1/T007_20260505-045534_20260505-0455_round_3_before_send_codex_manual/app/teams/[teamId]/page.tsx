import { teamsApi, plansApi, subscriptionsApi, usageLimitsApi, invoicesApi, alertsApi, invoiceEstimateApi } from '@/lib/api'
import Link from 'next/link'

export default async function TeamDetailPage({ params }: { params: { teamId: string } }) {
  const [teamResult, plansResult, subscriptionsResult, usageLimitsResult, invoicesResult, alertsResult, estimateResult] = await Promise.all([
    teamsApi.getById(params.teamId),
    plansApi.getAll(),
    subscriptionsApi.getAll({ teamId: params.teamId }),
    usageLimitsApi.getAll({ teamId: params.teamId }),
    invoicesApi.getAll({ teamId: params.teamId }),
    alertsApi.getAll({ teamId: params.teamId }),
    invoiceEstimateApi.getForTeam(params.teamId),
  ])

  const team = teamResult.data
  const plans = plansResult.data || []
  const subscriptions = subscriptionsResult.data || []
  const usageLimits = usageLimitsResult.data || []
  const invoices = invoicesResult.data || []
  const alerts = alertsResult.data || []
  const estimate = estimateResult.data

  if (!team) {
    return (
      <main className="container mx-auto p-4">
        <div className="bg-red-100 border border-red-400 text-red-700 px-4 py-3 rounded">
          团队不存在或已被删除
        </div>
        <Link href="/teams" className="text-blue-500 hover:text-blue-700 mt-4 inline-block">
          ← 返回团队列表
        </Link>
      </main>
    )
  }

  return (
    <main className="container mx-auto p-4">
      <div className="flex justify-between items-center mb-6">
        <div>
          <h1 className="text-3xl font-bold">{team.name}</h1>
          <p className="text-gray-600">创建于 {new Date(team.createdAt).toLocaleDateString()}</p>
        </div>
        <Link href="/teams" className="text-blue-500 hover:text-blue-700">
          ← 返回团队列表
        </Link>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-8">
        <div className="bg-white p-6 rounded-lg shadow-md">
          <h2 className="text-xl font-semibold mb-4">订阅信息</h2>
          {Array.isArray(subscriptions) && subscriptions.length > 0 ? (
            <div className="space-y-4">
              {subscriptions.map((subscription: any) => (
                <div key={subscription.id} className="border border-gray-200 p-4 rounded">
                  <div className="flex justify-between items-start">
                    <div>
                      <h3 className="font-medium">{subscription.plan?.name}</h3>
                      <p className="text-sm text-gray-600">
                        开始时间: {new Date(subscription.startDate).toLocaleDateString()}
                      </p>
                      {subscription.endDate && (
                        <p className="text-sm text-gray-600">
                          结束时间: {new Date(subscription.endDate).toLocaleDateString()}
                        </p>
                      )}
                    </div>
                    <span className={`px-2 inline-flex text-xs leading-5 font-semibold rounded-full ${
                      subscription.status === 'ACTIVE'
                        ? 'bg-green-100 text-green-800'
                        : 'bg-yellow-100 text-yellow-800'
                    }`}>
                      {subscription.status === 'ACTIVE' ? '活跃' : '非活跃'}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-gray-500">暂无订阅信息</p>
          )}
        </div>

        <div className="bg-white p-6 rounded-lg shadow-md">
          <h2 className="text-xl font-semibold mb-4">用量限制</h2>
          {Array.isArray(usageLimits) && usageLimits.length > 0 ? (
            <div className="space-y-4">
              {usageLimits.map((limit: any) => (
                <div key={limit.id} className="border border-gray-200 p-4 rounded">
                  <div className="flex justify-between items-center mb-2">
                    <h3 className="font-medium">{limit.type}</h3>
                    <div className="text-sm">
                      {limit.softLimit && (
                        <span className="text-yellow-600 mr-2">软限制: {limit.softLimit}</span>
                      )}
                      <span className="text-red-600">硬限制: {limit.hardLimit}</span>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-gray-500">暂无用量限制</p>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-8">
        <div className="bg-white p-6 rounded-lg shadow-md">
          <h2 className="text-xl font-semibold mb-4">账单预估</h2>
          {estimate ? (
            <div className="space-y-4">
              <div className="border-l-4 border-blue-500 pl-4">
                <p className="text-2xl font-bold text-blue-600">
                  {estimate.formattedTotalEstimatedAmount}
                </p>
                <p className="text-sm text-gray-600">预估总金额</p>
              </div>
              <div className="text-sm text-gray-600">
                <p>计费周期: {new Date(estimate.billingPeriod?.start).toLocaleDateString()} - {new Date(estimate.billingPeriod?.end).toLocaleDateString()}</p>
                <p>下次计费日期: {new Date(estimate.billingPeriod?.nextBillingDate).toLocaleDateString()}</p>
              </div>
              {estimate.usageEstimates?.length > 0 && (
                <div className="mt-4">
                  <h3 className="font-medium mb-2">用量明细</h3>
                  <div className="space-y-2">
                    {estimate.usageEstimates.map((usage: any, index: number) => (
                      <div key={index} className="flex justify-between text-sm">
                        <span>{usage.type}</span>
                        <span>{usage.used} / {usage.limit}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          ) : (
            <p className="text-gray-500">无法获取账单预估</p>
          )}
        </div>

        <div className="bg-white p-6 rounded-lg shadow-md">
          <h2 className="text-xl font-semibold mb-4">最近提醒</h2>
          {Array.isArray(alerts) && alerts.length > 0 ? (
            <div className="space-y-3">
              {alerts.slice(0, 5).map((alert: any) => (
                <div key={alert.id} className={`border-l-4 pl-3 py-2 ${
                  alert.type === 'USAGE_EXCEEDED'
                    ? 'border-red-500 bg-red-50'
                    : alert.type === 'USAGE_WARNING'
                    ? 'border-yellow-500 bg-yellow-50'
                    : 'border-blue-500 bg-blue-50'
                }`}>
                  <div className="flex justify-between items-start">
                    <div>
                      <h3 className="font-medium text-sm">{alert.title}</h3>
                      <p className="text-xs text-gray-600">{alert.message}</p>
                    </div>
                    <span className={`px-2 inline-flex text-xs leading-4 font-semibold rounded-full ${
                      alert.status === 'UNREAD'
                        ? 'bg-blue-100 text-blue-800'
                        : 'bg-gray-100 text-gray-800'
                    }`}>
                      {alert.status === 'UNREAD' ? '未读' : '已读'}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-gray-500">暂无提醒</p>
          )}
        </div>
      </div>

      <div className="bg-white p-6 rounded-lg shadow-md">
        <h2 className="text-xl font-semibold mb-4">账单历史</h2>
        {Array.isArray(invoices) && invoices.length > 0 ? (
          <table className="min-w-full divide-y divide-gray-200">
            <thead className="bg-gray-50">
              <tr>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  账单ID
                </th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  金额
                </th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  状态
                </th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  计费周期
                </th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  创建时间
                </th>
              </tr>
            </thead>
            <tbody className="bg-white divide-y divide-gray-200">
              {invoices.map((invoice: any) => (
                <tr key={invoice.id}>
                  <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900">
                    {invoice.id}
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap text-sm font-medium">
                    ${invoice.amount}
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap">
                    <span className={`px-2 inline-flex text-xs leading-5 font-semibold rounded-full ${
                      invoice.status === 'PAID'
                        ? 'bg-green-100 text-green-800'
                        : invoice.status === 'OVERDUE'
                        ? 'bg-red-100 text-red-800'
                        : 'bg-yellow-100 text-yellow-800'
                    }`}>
                      {invoice.status === 'PAID' ? '已支付' : invoice.status === 'OVERDUE' ? '逾期' : '待处理'}
                    </span>
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                    {new Date(invoice.periodStart).toLocaleDateString()} - {new Date(invoice.periodEnd).toLocaleDateString()}
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                    {new Date(invoice.createdAt).toLocaleDateString()}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <p className="text-gray-500">暂无账单记录</p>
        )}
      </div>
    </main>
  )
}
