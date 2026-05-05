import { teamsApi, usageEventsApi, usageLimitsApi } from '@/lib/api'
import Link from 'next/link'
import { getCurrentMonthRange, calculateUsagePercentage, isOverLimit, isApproachingLimit } from '@/lib/utils'

export default async function UsagePage() {
  const [teamsResult, usageEventsResult, usageLimitsResult] = await Promise.all([
    teamsApi.getAll(),
    usageEventsApi.getAll(),
    usageLimitsApi.getAll(),
  ])

  const teams = teamsResult.data || []
  const usageEvents = usageEventsResult.data || []
  const usageLimits = usageLimitsResult.data || []

  const { start, end } = getCurrentMonthRange()

  const teamUsageStats = Array.isArray(teams) ? teams.map((team: any) => {
    const teamEvents = (Array.isArray(usageEvents) ? usageEvents : []).filter(
      (event: any) => event.teamId === team.id
    )
    
    const teamLimits = (Array.isArray(usageLimits) ? usageLimits : []).filter(
      (limit: any) => limit.teamId === team.id
    )

    const usageByType: Record<string, any> = {}

    const usageTypes = ['API_CALLS', 'STORAGE', 'USERS', 'BANDWIDTH']
    usageTypes.forEach(type => {
      const typeEvents = teamEvents.filter((event: any) => event.type === type)
      const totalUsage = typeEvents.reduce((sum: number, event: any) => {
        return sum + (event.amount?.toNumber() || 0)
      }, 0)

      const typeLimit = teamLimits.find((limit: any) => limit.type === type)

      usageByType[type] = {
        used: totalUsage,
        limit: typeLimit?.hardLimit?.toNumber() || 0,
        softLimit: typeLimit?.softLimit?.toNumber() || null,
        percentage: calculateUsagePercentage(totalUsage, typeLimit?.hardLimit?.toNumber() || 0),
        isOverLimit: isOverLimit(totalUsage, typeLimit?.hardLimit?.toNumber() || 0),
        isApproachingLimit: isApproachingLimit(
          totalUsage,
          typeLimit?.softLimit?.toNumber() || typeLimit?.hardLimit?.toNumber() || 0,
          0.8
        ),
      }
    })

    return {
      team,
      usageByType,
      hasOverLimit: Object.values(usageByType).some((usage: any) => usage.isOverLimit),
      hasApproachingLimit: Object.values(usageByType).some((usage: any) => usage.isApproachingLimit),
    }
  }) : []

  return (
    <main className="container mx-auto p-4">
      <div className="flex justify-between items-center mb-6">
        <div>
          <h1 className="text-3xl font-bold">用量看板</h1>
          <p className="text-gray-600">
            计费周期: {start.toLocaleDateString()} - {end.toLocaleDateString()}
          </p>
        </div>
        <Link href="/" className="text-blue-500 hover:text-blue-700">
          ← 返回首页
        </Link>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 mb-8">
        <div className="bg-white p-6 rounded-lg shadow-md">
          <h2 className="text-xl font-semibold mb-4">统计概览</h2>
          <div className="space-y-3">
            <div className="flex justify-between">
              <span className="text-gray-600">团队总数</span>
              <span className="font-medium">{teamUsageStats.length}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-gray-600">用量超额团队</span>
              <span className="font-medium text-red-600">
                {teamUsageStats.filter((stat: any) => stat.hasOverLimit).length}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-gray-600">用量接近限制团队</span>
              <span className="font-medium text-yellow-600">
                {teamUsageStats.filter((stat: any) => stat.hasApproachingLimit && !stat.hasOverLimit).length}
              </span>
            </div>
          </div>
        </div>
      </div>

      <div className="space-y-6">
        {teamUsageStats.length > 0 ? (
          teamUsageStats.map((stat: any) => (
            <div key={stat.team.id} className="bg-white rounded-lg shadow-md overflow-hidden">
              <div className="p-6 border-b border-gray-200">
                <div className="flex justify-between items-center">
                  <div>
                    <h2 className="text-xl font-semibold">{stat.team.name}</h2>
                    <p className="text-sm text-gray-600">
                      创建于 {new Date(stat.team.createdAt).toLocaleDateString()}
                    </p>
                  </div>
                  <div className="flex gap-2">
                    {stat.hasOverLimit && (
                      <span className="px-2 py-1 bg-red-100 text-red-800 text-xs font-medium rounded">
                        用量超额
                      </span>
                    )}
                    {stat.hasApproachingLimit && !stat.hasOverLimit && (
                      <span className="px-2 py-1 bg-yellow-100 text-yellow-800 text-xs font-medium rounded">
                        用量警告
                      </span>
                    )}
                    <Link
                      href={`/teams/${stat.team.id}`}
                      className="text-blue-500 hover:text-blue-700 text-sm"
                    >
                      查看详情 →
                    </Link>
                  </div>
                </div>
              </div>

              <div className="p-6">
                <h3 className="font-medium mb-4">用量明细</h3>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {Object.entries(stat.usageByType).map(([type, usage]: [string, any]) => (
                    <div
                      key={type}
                      className={`p-4 rounded-lg border ${
                        usage.isOverLimit
                          ? 'border-red-200 bg-red-50'
                          : usage.isApproachingLimit
                          ? 'border-yellow-200 bg-yellow-50'
                          : 'border-gray-200 bg-gray-50'
                      }`}
                    >
                      <div className="flex justify-between items-center mb-2">
                        <span className="font-medium">{type}</span>
                        <span className="text-sm">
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
                            style={{ width: `${Math.min(usage.percentage, 100)}%` }}
                          />
                        </div>
                      )}

                      <div className="flex justify-between text-xs text-gray-600">
                        <span>使用: {usage.percentage.toFixed(1)}%</span>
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
                    </div>
                  ))}
                </div>
              </div>
            </div>
          ))
        ) : (
          <div className="bg-yellow-50 border border-yellow-200 rounded-lg p-6">
            <p className="text-yellow-800">暂无团队数据，请先创建团队</p>
          </div>
        )}
      </div>
    </main>
  )
}
