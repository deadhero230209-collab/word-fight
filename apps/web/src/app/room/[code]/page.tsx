import type { Metadata } from 'next';
import { MODE_CONFIG, pluralLettersGen, type RoomInfoDto } from '@wordfight/shared';
import { RoomClient } from '@/components/RoomClient';

const INTERNAL_API = process.env.INTERNAL_API_URL ?? process.env.NEXT_PUBLIC_API_URL ?? 'http://127.0.0.1:4000';

async function fetchRoomMeta(code: string): Promise<RoomInfoDto | null> {
  try {
    const res = await fetch(`${INTERNAL_API}/api/rooms/${encodeURIComponent(code)}`, {
      cache: 'no-store',
    });
    if (!res.ok) return null;
    return (await res.json()) as RoomInfoDto;
  } catch {
    return null;
  }
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ code: string }>;
}): Promise<Metadata> {
  const { code: rawCode } = await params;
  const code = String(rawCode ?? '').toUpperCase();
  const room = await fetchRoomMeta(code);

  if (!room) {
    const title = `Комната ${code} · Word Fight`;
    const description = 'Приватная дуэль 1v1 по английским словам в Word Fight. Создай свою комнату и позови друга!';
    return {
      title,
      description,
      openGraph: { title, description, type: 'website', images: ['/opengraph-image'] },
      twitter: { card: 'summary_large_image', title, description, images: ['/opengraph-image'] },
    };
  }

  const modeLabel = MODE_CONFIG[room.mode].label;
  const title = `Word Fight · ${room.host} вызывает тебя на дуэль 1v1`;
  const description = `Дивизион ${modeLabel} · старт с ${pluralLettersGen(room.settings.startLength)} · ${room.settings.roundSeconds}с на раунд · ${room.settings.hp} HP · до ${room.settings.targetScore} очков. Прими вызов!`;

  return {
    title,
    description,
    openGraph: {
      title,
      description,
      type: 'website',
      images: ['/opengraph-image'],
    },
    twitter: {
      card: 'summary_large_image',
      title,
      description,
      images: ['/opengraph-image'],
    },
  };
}

export default async function RoomInvitePage({
  params,
}: {
  params: Promise<{ code: string }>;
}) {
  const { code } = await params;
  return <RoomClient code={String(code ?? '').toUpperCase()} />;
}
