import { plansApi } from '@/lib/api'
import Link from 'next/link'

export default async function PlansPage() {
  const plansResult = await plansApi.getAll()
  const plans = plansResult.data || []

  return (
    <main className="container mx-auto p-4">
      <div className="flex justify-between items-center mb-6">
        <h1 className="text-3xl font-bold">套餐管理</h1>
        <Link href="/" className="text-blue-500 hover:text-blue-700">
          ← 返回首页
        </Link>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {Array.isArray(plans) && plans.length > 0 ? (
          plans.map((plan: any) => (
            <div key={plan.id} className="bg-white rounded-lg shadow-md overflow-hidden">
              <div className="p-6">
                <div className="flex justify-between items-start mb-4">
                  <div>
                    <h2 className="text-xl font-semibold">{plan.name}</h2>
                    <span className={`inline-block px-2 py-1 text-xs font-medium rounded ${
                      plan.type === 'FREE'
                        ? 'bg-gray-100 text-gray-800'
                        : plan.type === 'PRO'
                        ? 'bg-blue-100 text-blue-800'
                        : 'bg-purple-100 text-purple-800'
                    }`}>
                      {plan.type}
                    </span>
                  </div>
                  <div className="text-right">
                    <p className="text-2xl font-bold text-green-600">
                      ${plan.price.toFixed(2)}
                    </p>
                    <p className="text-sm text-gray-500">{plan.currency}/月</p>
                  </div>
                </div>

                {plan.description && (
                  <p className="text-gray-600 mb-4">{plan.description}</p>
                )}

                {plan.features && plan.features.length > 0 && (
                  <div className="mb-4">
                    <h3 className="font-medium mb-2">功能特性</h3>
                    <ul className="space-y-1">
                      {plan.features.map((feature: string, index: number) => (
                        <li key={index} className="flex items-center text-sm text-gray-600">
                          <span className="text-green-500 mr-2">✓</span>
                          {feature}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {plan.limits && Object.keys(plan.limits).length > 0 && (
                  <div>
                    <h3 className="font-medium mb-2">用量限制</h3>
                    <div className="space-y-2">
                      {Object.entries(plan.limits).map(([type, limits]: [string, any]) => (
                        <div key={type} className="text-sm">
                          <span className="font-medium">{type}:</span>
                          <span className="text-gray-600 ml-2">
                            硬限制 {limits.hardLimit || '无限制'}
                            {limits.softLimit && ` (软限制 ${limits.softLimit})`}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </div>
          ))
        ) : (
          <div className="col-span-full">
            <div className="bg-yellow-50 border border-yellow-200 rounded-lg p-6">
              <p className="text-yellow-800">暂无套餐数据，请创建套餐</p>
            </div>
          </div>
        )}
      </div>

      <div className="mt-8 bg-white p-6 rounded-lg shadow-md">
        <h2 className="text-xl font-semibold mb-4">创建新套餐</h2>
        <form action="/api/plans" method="POST" className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                套餐名称
              </label>
              <input
                type="text"
                name="name"
                required
                className="w-full px-4 py-2 border border-gray-300 rounded focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                套餐类型
              </label>
              <select
                name="type"
                required
                className="w-full px-4 py-2 border border-gray-300 rounded focus:outline-none focus:ring-2 focus:ring-blue-500"
              >
                <option value="FREE">FREE</option>
                <option value="PRO">PRO</option>
                <option value="ENTERPRISE">ENTERPRISE</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                价格
              </label>
              <input
                type="number"
                name="price"
                step="0.01"
                min="0"
                className="w-full px-4 py-2 border border-gray-300 rounded focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                货币
              </label>
              <input
                type="text"
                name="currency"
                defaultValue="USD"
                className="w-full px-4 py-2 border border-gray-300 rounded focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              描述
            </label>
            <textarea
              name="description"
              rows={3}
              className="w-full px-4 py-2 border border-gray-300 rounded focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              功能特性 (JSON数组，例如: ["功能1", "功能2"])
            </label>
            <textarea
              name="features"
              rows={3}
              defaultValue='[]'
              className="w-full px-4 py-2 border border-gray-300 rounded focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              用量限制 (JSON对象，例如: {"API_CALLS": {"softLimit": 1000, "hardLimit": 5000}})
            </label>
            <textarea
              name="limits"
              rows={3}
              defaultValue='{}'
              className="w-full px-4 py-2 border border-gray-300 rounded focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              className="bg-green-500 text-white px-6 py-2 rounded hover:bg-green-600"
            >
              创建套餐
            </button>
          </div>
        </form>
      </div>
    </main>
  )
}
