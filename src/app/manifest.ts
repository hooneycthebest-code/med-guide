import type { MetadataRoute } from 'next';

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'MedGuide · 가족 복약지도 & 재처방 알림',
    short_name: 'MedGuide',
    description:
      '가족의 복약 현황, 약 효능·주의사항, 복약기간 달력, 재처방 예정일 알람을 스마트폰에서 한눈에 관리하는 웹앱',
    start_url: '/',
    display: 'standalone',
    background_color: '#f0fdf9',
    theme_color: '#10b981',
    orientation: 'portrait',
    lang: 'ko',
    icons: [
      {
        src: '/icons/icon-192.png',
        sizes: '192x192',
        type: 'image/png',
        purpose: 'any',
      },
      {
        src: '/icons/icon-512.png',
        sizes: '512x512',
        type: 'image/png',
        purpose: 'any',
      },
    ],
  };
}
