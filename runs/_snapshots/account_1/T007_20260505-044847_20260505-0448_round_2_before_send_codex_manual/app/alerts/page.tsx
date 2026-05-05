import { alertsApi, teamsApi } from '@/lib/api'
import Link from 'next/link'

export default async function AlertsPage() {
  const [alertsResult, teamsResult] = await Promise.all([
    alertsApi.getAll(),
    teamsApi.getAll(),
  ])

  const alerts = alertsResult.data || []
  const teams = teamsResult.data || []

  const teamsMap = new Map()
  if (Array.isArray(teams)) {
    teams.forEach((team: any) => {
      teamsMap.set(team.id, team)
    })
  }

  return (
    <main className="container mx-auto p-4">
      <div className="flex justify-between items-center mb-6">
        <h1 className="text-3xl font-bold">提醒中心</h1>
        <Link href="/" className="text-blue-500 hover:text-blue-700">
          ← 返回首页
        </Link>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-4 gap-4 mb-8">
        <div className="bg-white p-4 rounded-lg shadow-md">
          <h3 className="text-sm font-medium text-gray-600 mb-1">总提醒数</h3>
          <p className="text-2xl font-bold text-gray-900">
            {Array.isArray(alerts) ? alerts.length : 0}
          </p>
        </div>
        <div className="bg-white p-4 rounded-lg shadow-md">
          <h3 className="text-sm font-medium text-gray-600 mb-1">未读</h3>
          <p className="text-2xl font-bold text-blue-600">
            {Array.isArray(alerts) ? alerts.filter((a: any) => a.status === 'UNREAD').length : 0}
          </p>
        </div>
        <div className="bg-white p-4 rounded-lg shadow-md">
          <h3 className="text-sm font-medium text-gray-600 mb-1">用量超额</h3>
          <p className="text-2xl font-bold text-red-600">
            {Array.isArray(alerts) ? alerts.filter((a: any) => a.type === 'USAGE_EXCEEDED').length : 0}
          </p>
        </div>
        <div className="bg-white p-4 rounded-lg shadow-md">
          <h3 className="text-sm font-medium text-gray-600 mb-1">用量警告</h3>
          <p className="text-2xl font-bold text-yellow-600">
            {Array.isArray(alerts) ? alerts.filter((a: any) => a.type === 'USAGE_WARNING').length : 0}
          </p>
        </div>
      </div>

      <div className="space-y-4">
        {Array.isArray(alerts) && alerts.length > 0 ? (
          alerts.map((alert: any) => {
            const team = teamsMap.get(alert.teamId)
            return (
              <div
                key={alert.id}
                className={`bg-white rounded-lg shadow-md overflow-hidden ${
                  alert.status === 'UNREAD' ? 'border-l-4 border-blue-500' : ''
                }`}
              >
                <div className="p-6">
                  <div className="flex justify-between items-start mb-2">
                    <div className="flex items-center gap-3">
                      <span className={`px-2 py-1 text-xs font-medium rounded ${
                        alert.type === 'USAGE_EXCEEDED'
                          ? 'bg-red-100 text-red-800'
                          : alert.type === 'USAGE_WARNING'
                          ? 'bg-yellow-100 text-yellow-800'
                          : 'bg-blue-100 text-blue-800'
                      }`}>
                        {alert.type === 'USAGE_EXCEEDED'
                          ? '用量超额'
                          : alert.type === 'USAGE_WARNING'
                          ? '用量警告'
                          : alert.type === 'BILLING_REMINDER'
                          ? '账单提醒'
                          : '订阅到期'}
                      </span>
                      <span className={`px-2 py-1 text-xs font-medium rounded ${
                        alert.status === 'UNREAD'
                          ? 'bg-blue-100 text-blue-800'
                          : alert.status === 'READ'
                          ? 'bg-gray-100 text-gray-800'
                          : 'bg-gray-200 text-gray-600'
                      }`}>
                        {alert.status === 'UNREAD'
                          ? '未读'
                          : alert.status === 'READ'
                          ? '已读'
                          : '已忽略'}
                      </span>
                    </div>
                    <p className="text-sm text-gray-500">
                      {new Date(alert.createdAt).toLocaleString()}
                    </p>
                  </div>

                  <h3 className="text-lg font-semibold mb-2">{alert.title}</h3>
                  <p className="text-gray-600 mb-4">{alert.message}</p>

                  <div className="flex justify-between items-center">
                    <div className="flex items-center gap-4">
                      {team && (
                        <Link
                          href={`/teams/${team.id}`}
                          className="text-sm text-blue-600 hover:text-blue-800"
                        >
                          查看团队: {team.name} →
                        </Link>
                      )}
                    </div>
                    <div className="flex gap-2">
                      {alert.status === 'UNREAD' && (
                        <form action="/api/alerts" method="POST" className="inline">
                          <input type="hidden" name="id" value={alert.id} />
                          <input type="hidden" name="status" value="READ" />
                          <button
                            type="submit"
                            className="text-sm text-blue-600 hover:text-blue-800 px-3 py-1 border border-blue-300 rounded"
                          >
                            标记已读
                          </button>
                        </form>
                      )}
                      <form action="/api/alerts" method="POST" className="inline">
                        <input type="hidden" name="id" value={alert.id} />
                        <input type="hidden" name="status" value="DISMISSED" />
                        <button
                          type="submit"
                          className="text-sm text-gray-600 hover:text-gray-800 px-3 py-1 border border-gray-300 rounded"
                        >
                          忽略
                        </button>
                      </form>
                    </div>
                  </div>

                  {alert.metadata && Object.keys(alert.metadata).length > 0 && (
                    <div className="mt-4 p-3 bg-gray-50 rounded">
                      <h4 className="text-sm font-medium text-gray-700 mb-2">详细信息</h4>
                      <div className="text-sm text-gray-600 space-y-1">
                        {Object.entries(alert.metadata).map(([key, value]: [string, any]) => (
                          <div key={key} className="flex justify-between">
                            <span>{key}:</span>
                            <span className="font-medium">
                              {typeof value === 'object' ? JSON.stringify(value) : String(value)}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              </div>
            )
          })
        ) : (
          <div className="bg-yellow-50 border border-yellow-200 rounded-lg p-6">
            <p className="text-yellow-800">暂无提醒</p>
          </div>
        )}
      </div>

      <div className="mt-8 bg-white p-6 rounded-lg shadow-md">
        <h2 className="text-xl font-semibold mb-4">创建新提醒</h2>
        <form action="/api/alerts" method="POST" className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                团队ID
              </label>
              <input
                type="text"
                name="teamId"
                required
                className="w-full px-4 py-2 border border-gray-300 rounded focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                提醒类型
              </label>
              <select
                name="type"
                required
                className="w-full px-4 py-2 border border-gray-300 rounded focus:outline-none focus:ring-2 focus:ring-blue-500"
              >
                <option value="USAGE_WARNING">用量警告</option>
                <option value="USAGE_EXCEEDED">用量超额</option>
                <option value="BILLING_REMINDER">账单提醒</option>
                <option value="SUBSCRIPTION_EXPIRY">订阅到期</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              标题
            </label>
            <input
              type="text"
              name="title"
              required
              className="w-full px-4 py-2 border border-gray-300 rounded focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              消息内容
            </label>
            <textarea
              name="message"
              required
              rows={3}
              className="w-full px-4 py-2 border border-gray-300 rounded focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              状态
            </label>
            <select
              name="status"
              className="w-full px-4 py-2 border border-gray-300 rounded focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              <option value="UNREAD">未读</option>
              <option value="READ">已读</option>
              <option value="DISMISSED">已忽略</option>
            </select>
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              className="bg-green-500 text-white px-6 py-2 rounded hover:bg-green-600"
            >
              创建提醒
            </button>
          </div>
        </form>
      </div>
    </main>
  )
}
