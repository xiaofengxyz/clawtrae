import { teamsApi, plansApi, subscriptionsApi, invoicesApi, alertsApi } from '@/lib/api'
import Link from 'next/link'

export default async function Page() {
  const [teamsResult, plansResult] = await Promise.all([
    teamsApi.getAll(),
    plansApi.getAll(),
  ])

  const teams = teamsResult.data || []
  const plans = plansResult.data || []

  return (
    <main className="container mx-auto p-4">
      <h1 className="text-3xl font-bold mb-6">SaaS 订阅与用量看板</h1>
      
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 mb-8">
        <div className="bg-white p-6 rounded-lg shadow-md">
          <h2 className="text-xl font-semibold mb-4">团队管理</h2>
          <p className="text-gray-600 mb-4">共 {Array.isArray(teams) ? teams.length : 0} 个团队</p>
          <Link href="/teams" className="text-blue-500 hover:text-blue-700">
            查看所有团队 →
          </Link>
        </div>

        <div className="bg-white p-6 rounded-lg shadow-md">
          <h2 className="text-xl font-semibold mb-4">套餐管理</h2>
          <p className="text-gray-600 mb-4">共 {Array.isArray(plans) ? plans.length : 0} 个套餐</p>
          <Link href="/plans" className="text-blue-500 hover:text-blue-700">
            查看所有套餐 →
          </Link>
        </div>

        <div className="bg-white p-6 rounded-lg shadow-md">
          <h2 className="text-xl font-semibold mb-4">用量看板</h2>
          <p className="text-gray-600 mb-4">监控各团队资源使用情况</p>
          <Link href="/usage" className="text-blue-500 hover:text-blue-700">
            查看用量统计 →
          </Link>
        </div>

        <div className="bg-white p-6 rounded-lg shadow-md">
          <h2 className="text-xl font-semibold mb-4">账单管理</h2>
          <p className="text-gray-600 mb-4">查看和管理团队账单</p>
          <Link href="/invoices" className="text-blue-500 hover:text-blue-700">
            查看所有账单 →
          </Link>
        </div>

        <div className="bg-white p-6 rounded-lg shadow-md">
          <h2 className="text-xl font-semibold mb-4">提醒中心</h2>
          <p className="text-gray-600 mb-4">查看用量警告和超额提醒</p>
          <Link href="/alerts" className="text-blue-500 hover:text-blue-700">
            查看所有提醒 →
          </Link>
        </div>

        <div className="bg-white p-6 rounded-lg shadow-md">
          <h2 className="text-xl font-semibold mb-4">账单预估</h2>
          <p className="text-gray-600 mb-4">预估下一个账单周期的费用</p>
          <Link href="/invoice-estimate" className="text-blue-500 hover:text-blue-700">
            预估账单 →
          </Link>
        </div>
      </div>

      <div className="bg-white p-6 rounded-lg shadow-md">
        <h2 className="text-xl font-semibold mb-4">快速操作</h2>
        <div className="flex flex-wrap gap-4">
          <Link href="/teams" className="bg-blue-500 text-white px-4 py-2 rounded hover:bg-blue-600">
            创建新团队
          </Link>
          <Link href="/plans" className="bg-green-500 text-white px-4 py-2 rounded hover:bg-green-600">
            创建新套餐
          </Link>
        </div>
      </div>
    </main>
  )
}
