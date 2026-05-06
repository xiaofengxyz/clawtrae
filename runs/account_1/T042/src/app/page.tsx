import Link from 'next/link';

export default function Page() {
  return (
    <main className="min-h-screen bg-gradient-to-br from-blue-50 to-indigo-100">
      <div className="p-8 max-w-4xl mx-auto">
        <header className="mb-12">
          <h1 className="text-4xl font-bold text-gray-800 mb-2">MeridianOps Partner Portal</h1>
          <p className="text-gray-600 text-lg">欢迎使用合作伙伴管理系统</p>
        </header>
        
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <Link href="/export-center">
            <div className="bg-white p-6 rounded-xl shadow-lg hover:shadow-xl transition-shadow cursor-pointer border-l-4 border-blue-500">
              <h2 className="text-xl font-semibold text-gray-800 mb-2">报表导出中心</h2>
              <p className="text-gray-600">导出账单、工单和履约数据</p>
            </div>
          </Link>
          
          <div className="bg-white p-6 rounded-xl shadow-lg border-l-4 border-gray-300 opacity-60">
            <h2 className="text-xl font-semibold text-gray-800 mb-2">其他功能</h2>
            <p className="text-gray-600">即将上线</p>
          </div>
        </div>
      </div>
    </main>
  );
}
