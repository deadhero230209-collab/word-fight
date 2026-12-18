import type {
  AuthResponse,
  GameMode,
  LeaderboardEntryDto,
  MatchSummaryDto,
  MeDto,
  ProfileDto,
  RoomInfoDto,
  StatsDto,
  VocabEntryDto,
  WordDefinitionDto,
} from '@wordfight/shared';

export function getApiBase(): string {
  if (process.env.NEXT_PUBLIC_API_URL) return process.env.NEXT_PUBLIC_API_URL;
  if (typeof window !== 'undefined') return '';
  return process.env.INTERNAL_API_URL ?? 'http://127.0.0.1:4000';
}

export class ApiError extends Error {
  constructor(
    public readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

async function request<T>(
  path: string,
  opts: { method?: string; token?: string | null; body?: unknown } = {},
): Promise<T> {
  const headers: Record<string, string> = {};
  if (opts.token) headers.authorization = `Bearer ${opts.token}`;
  if (opts.body !== undefined) headers['content-type'] = 'application/json';

  const res = await fetch(`${getApiBase()}${path}`, {
    method: opts.method ?? 'GET',
    headers,
    body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
    cache: 'no-store',
  });

  if (!res.ok) {
    let msg = `HTTP ${res.status}`;
    try {
      const data = (await res.json()) as { error?: string; message?: string };
      if (data.error || data.message) msg = data.error ?? data.message!;
    } catch {
      // ignore non-JSON errors
    }
    throw new ApiError(res.status, msg);
  }
  return (await res.json()) as T;
}

export const api = {
  health: () =>
    request<{ ok: boolean; activeMatches: number; dictionaries: { common: number; all_include: number } }>(
      '/api/health',
    ),
  stats: () => request<StatsDto>('/api/stats'),
  guestAuth: (username: string, password?: string) =>
    request<AuthResponse>('/api/auth/guest', { method: 'POST', body: { username, password } }),
  register: (username: string, password: string) =>
    request<AuthResponse>('/api/auth/register', { method: 'POST', body: { username, password } }),
  login: (username: string, password: string) =>
    request<AuthResponse>('/api/auth/login', { method: 'POST', body: { username, password } }),
  recover: (code: string) =>
    request<AuthResponse>('/api/auth/recover', { method: 'POST', body: { code } }),
  setPassword: (token: string, password: string) =>
    request<MeDto>('/api/auth/password', { method: 'POST', token, body: { password } }),
  me: (token: string) => request<MeDto>('/api/me', { token }),
  myMatches: (token: string, limit = 3) =>
    request<MatchSummaryDto[]>(`/api/me/matches?limit=${limit}`, { token }),
  leaderboard: (mode: GameMode, limit = 50) =>
    request<LeaderboardEntryDto[]>(`/api/leaderboard?mode=${mode}&limit=${limit}`),
  topToday: (mode: GameMode) => request<LeaderboardEntryDto[]>(`/api/top-today?mode=${mode}`),
  profile: (userId: string, mode: GameMode) =>
    request<ProfileDto>(`/api/users/${encodeURIComponent(userId)}/profile?mode=${mode}`),
  match: (id: string) => request<MatchSummaryDto>(`/api/matches/${encodeURIComponent(id)}`),
  room: (code: string) => request<RoomInfoDto>(`/api/rooms/${encodeURIComponent(code)}`),
  defineWord: (word: string) =>
    request<WordDefinitionDto>(`/api/words/${encodeURIComponent(word)}/define`),
  getVocab: (token: string) => request<VocabEntryDto[]>('/api/me/vocab', { token }),
  addVocab: (token: string, entry: { word: string; phonetic?: string | null; definition?: string | null }) =>
    request<VocabEntryDto[]>('/api/me/vocab', { method: 'POST', token, body: entry }),
  removeVocab: (token: string, word: string) =>
    request<VocabEntryDto[]>(`/api/me/vocab/${encodeURIComponent(word)}`, { method: 'DELETE', token }),
};
