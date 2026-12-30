import type { Metadata, Viewport } from 'next';
import './globals.css';

export const viewport: Viewport = {
  themeColor: '#10b981',
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
};

export const metadata: Metadata = {
  title: '복약지도 & 재처방 알림 | MedGuide',
  description:
    '처방받은 약의 효능, 복용 시간(아침/점심/저녁/취침전), 처방일 및 다시 병원에 가야 하는 재처방 예정일(D-Day)을 한눈에 관리하는 스마트 복약지도 웹앱',
  appleWebApp: {
    capable: true,
    title: 'MedGuide',
    statusBarStyle: 'default',
  },
  icons: {
    icon: '/icons/icon-192.png',
    apple: '/icons/icon-192.png',
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="ko">
      <body className="antialiased text-slate-900 selection:bg-emerald-200 selection:text-emerald-950">
        {children}
      </body>
    </html>
  );
}

