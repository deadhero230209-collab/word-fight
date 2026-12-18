import type { Metadata, Viewport } from 'next';
import { AppShell } from '@/components/AppShell';
import './globals.css';

const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL ?? 'https://word-fight-wdr9.onrender.com';

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  themeColor: '#0b0d12',
};

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: {
    default: 'Word Fight — Дуэль 1v1 по английским словам',
    template: '%s · Word Fight',
  },
  description:
    'Соревновательная 1v1 игра на словарный запас и скорость: растущая длина слов с условиями раунда, рейтинг Elo (Levels 1–10), тренировка с ботом и разбор слов с переводом.',
  openGraph: {
    type: 'website',
    locale: 'ru_RU',
    siteName: 'Word Fight',
    title: 'Word Fight — Дуэль 1v1 по английским словам',
    description:
      'Проверь словарный запас и скорость в дуэлях 1v1: растущая длина слов, рейтинг Elo, бот 1–10 и разбор слов после матча.',
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Word Fight — Дуэль 1v1 по английским словам',
    description: 'Соревновательная 1v1 арена английских слов с рейтингом Elo и приватными дуэлями.',
  },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ru" className="dark">
      <body className="antialiased font-sans">
        <AppShell>{children}</AppShell>
      </body>
    </html>
  );
}
