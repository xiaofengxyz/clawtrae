import './globals.css';
import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'MeridianOps Partner Portal',
  description: '承运商入驻管理系统',
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="zh-CN">
      <body>
        <nav style={{ 
          background: '#1e3a5f', 
          padding: '1rem 2rem',
          display: 'flex',
          gap: '2rem',
          alignItems: 'center'
        }}>
          <a 
            href="/" 
            style={{ 
              color: 'white', 
              textDecoration: 'none',
              fontWeight: 'bold',
              fontSize: '1.2rem'
            }}
          >
            MeridianOps
          </a>
          <a 
            href="/dashboard" 
            style={{ color: 'white', textDecoration: 'none' }}
          >
            仪表盘
          </a>
          <a 
            href="/onboarding" 
            style={{ color: 'white', textDecoration: 'none' }}
          >
            入驻管理
          </a>
          <a 
            href="/onboarding/list" 
            style={{ color: 'white', textDecoration: 'none' }}
          >
            审核列表
          </a>
        </nav>
        <main style={{ padding: '2rem' }}>
          {children}
        </main>
      </body>
    </html>
  );
}
