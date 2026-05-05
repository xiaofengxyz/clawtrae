import { teamsApi, invoiceEstimateApi } from '@/lib/api'
import Link from 'next/link'
import { formatCurrency } from '@/lib/utils'

export default async function InvoiceEstimatePage({
  searchParams,
}: {
  searchParams: { teamId?: string }
}) {
  const teamsResult = await teamsApi.getAll()
  const teams = teamsResult.data || []
  const teamId = searchParams?.teamId

  return (
    <main className="container mx-auto p-4">
      <div className="flex justify-between items-center mb-6">
        <h1 className="text-3xl font-bold">账单预估</h1>
        <Link href="/" className="text-blue-500 hover:text-blue-700">
          ← 返回首页
        </Link>
      </div>

      <div className="bg-white p-6 rounded-lg shadow-md mb-8">
        <h2 className="text-xl font-semibold mb-4">选择团队查看预估</h2>
        {Array.isArray(teams) && teams.length > 0 ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {teams.map((team: any) => (
              <Link
                key={team.id}
                href={`/invoice-estimate?teamId=${team.id}`}
                className={`border rounded-lg p-4 hover:shadow-md transition-colors ${
                  teamId === team.id
                    ? 'border-blue-500 bg-blue-50'
                    : 'border-gray-200 hover:border-blue-500'
                }`}
              >
                <h3 className="font-medium">{team.name}</h3>
                <p className="text-sm text-gray-500">
                  创建于 {new Date(team.createdAt).toLocaleDateString()}
                </p>
              </Link>
            ))}
          </div>
        ) : (
          <p className="text-gray-500">暂无团队数据，请先创建团队</p>
        )}
      </div>

      {teamId && <TeamEstimateSection teamId={teamId} />}
    </main>
  )
}

async function TeamEstimateSection({ teamId }: { teamId: string }) {
  try {
    if (!teamId) {
      return null
    }

    const estimateResult = await invoiceEstimateApi.getForTeam(teamId)
    const estimate = estimateResult.data

    if (!estimate) {
      return (
        <div className="bg-yellow-50 border border-yellow-200 rounded-lg p-6">
          <p className="text-yellow-800">无法获取该团队的账单预估</p>
        </div>
      )
    }

    return (
      <div className="bg-white rounded-lg shadow-md overflow-hidden">
        <div className="p-6 border-b border-gray-200">
          <h2 className="text-2xl font-bold mb-2">
            {estimate.teamName} - 账单预估
          </h2>
          <p className="text-gray-600">
            计费周期: {new Date(estimate.billingPeriod?.start).toLocaleDateString()} - {new Date(estimate.billingPeriod?.end).toLocaleDateString()}
          </p>
          <p className="text-sm text-gray-500 mt-1">
            下次计费日期: {new Date(estimate.billingPeriod?.nextBillingDate).toLocaleDateString()}
          </p>
        </div>

        <div className="p-6">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
            <div>
              <h3 className="text-xl font-semibold mb-4">预估总金额</h3>
              <div className="bg-blue-50 border-l-4 border-blue-500 p-4 rounded">
                <p className="text-3xl font-bold text-blue-600">
                  {estimate.formattedTotalEstimatedAmount}
                </p>
                <p className="text-sm text-gray-600 mt-1">
                  生成时间: {new Date(estimate.generatedAt).toLocaleString()}
                </p>
              </div>

              <div className="mt-6">
                <h4 className="font-medium mb-3">订阅明细</h4>
                {Array.isArray(estimate.subscriptions) && estimate.subscriptions.length > 0 ? (
                  <div className="space-y-3">
                    {estimate.subscriptions.map((sub: any) => (
                      <div key={sub.id} className="border border-gray-200 rounded p-3">
                        <div className="flex justify-between items-center">
                          <div>
                            <p className="font-medium">{sub.planName}</p>
                            <p className="text-sm text-gray-500">{sub.planType}</p>
                          </div>
                          <p className="font-medium text-green-600">
                            {sub.formattedBasePrice}
                          </p>
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-gray-500">暂无活跃订阅</p>
                )}
              </div>
            </div>

            <div>
              <h3 className="text-xl font-semibold mb-4">用量明细</h3>
              {Array.isArray(estimate.usageEstimates) && estimate.usageEstimates.length > 0 ? (
                <div className="space-y-4">
                  {estimate.usageEstimates.map((usage: any, index: number) => (
                    <div
                      key={index}
                      className={`border rounded p-4 ${
                        usage.isOverLimit
                          ? 'border-red-200 bg-red-50'
                          : usage.isApproachingLimit
                          ? 'border-yellow-200 bg-yellow-50'
                          : 'border-gray-200 bg-gray-50'
                      }`}
                    >
                      <div className="flex justify-between items-center mb-2">
                        <h4 className="font-medium">{usage.type}</h4>
                        <span className={`text-sm font-medium ${
                          usage.isOverLimit
                            ? 'text-red-600'
                            : usage.isApproachingLimit
                            ? 'text-yellow-600'
                            : 'text-gray-600'
                        }`}>
                          {usage.used} / {usage.limit || '无限制'}
                        </span>
                      </div>

                      {usage.limit > 0 && (
                        <div className="w-full bg-gray-200 rounded-full h-2.5 mb-2">
                          <div
                            className={`h-2.5 rounded-full transition-all duration-300 ${
                              usage.isOverLimit
                                ? 'bg-red-600'
                                : usage.isApproachingLimit
                                ? 'bg-yellow-500'
                                : 'bg-green-500'
                            }`}
                            style={{ width: `${Math.min(usage.usagePercentage, 100)}%` }}
                          />
                        </div>
                      )}

                      <div className="flex justify-between text-xs text-gray-600 mb-2">
                        <span>使用: {usage.usagePercentage.toFixed(1)}%</span>
                        {usage.softLimit && (
                          <span className="text-yellow-600">
                            软限制: {usage.softLimit}
                          </span>
                        )}
                        {usage.limit > 0 && (
                          <span className="text-red-600">
                            硬限制: {usage.limit}
                          </span>
                        )}
                      </div>

                      {usage.overage > 0 && (
                        <div className="pt-2 border-t border-gray-200">
                          <div className="flex justify-between text-sm">
                            <span className="text-red-600 font-medium">超额: {usage.overage}</span>
                            <span className="text-red-600 font-medium">
                              超额费用: {usage.formattedOverageCost}
                            </span>
                          </div>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-gray-500">暂无用量数据</p>
              )}
            </div>
          </div>
        </div>
      </div>
    )
  } catch (error) {
    console.error('Error in TeamEstimateSection:', error)
    return null
  }
}
