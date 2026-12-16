import type { Metadata, Viewport } from 'next';
import { AppShell } from '@/components/AppShell';
import './globals.css';

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  themeColor: '#0b0d12',
};

export const metadata: Metadata = {
  title: 'Word Fight — 1v1 Competitive English Word Arena',
  description:
    'Соревновательная 1v1 игра на словарный запас и скорость: 1 → 2 → 3 → ... → N букв, рейтинг Elo в стиле Faceit (Levels 1–10), тренировочный бот и разбор слов.',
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
