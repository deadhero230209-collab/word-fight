'use client';

import { useGameStore } from '@/store/useGameStore';
import { GuestGate } from '@/components/GuestGate';
import { ProfileView } from '@/components/ProfileView';

export default function MyProfilePage() {
  const ready = useGameStore((s) => s.ready);
  const me = useGameStore((s) => s.me);

  if (!ready) {
    return <div className="mx-auto max-w-5xl h-64 animate-pulse rounded-3xl bg-white/5" />;
  }
  if (!me) {
    return <GuestGate />;
  }
  return <ProfileView userId={me.user.id} />;
}
