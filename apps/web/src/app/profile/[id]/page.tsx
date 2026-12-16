'use client';

import { useParams } from 'next/navigation';
import { ProfileView } from '@/components/ProfileView';

export default function UserProfilePage() {
  const params = useParams<{ id: string }>();
  const id = String(params?.id ?? '');
  if (!id) return null;
  return <ProfileView userId={id} />;
}
