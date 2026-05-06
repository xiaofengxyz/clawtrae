import './globals.css';
import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'MeridianOps Partner Portal',
  description: 'Partner portal for MeridianOps',
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="zh-CN">
      <body>{children}</body>
    </html>
  );
}
