import type { FastifyInstance, FastifyRequest } from 'fastify';
import { isGameMode, MODES, type GameMode, type MeDto, type ProfileDto } from '@wordfight/shared';
import type { Dictionaries } from '../dictionary/Dictionary';
import { lookupDefinition } from '../dictionary/define';
import { KeyedRateLimiter } from '../game/anticheat';
import type { MatchManager } from '../game/MatchManager';
import { toMatchSummaryDto, toRatingDto, toUserDto, type Store, type UserRecord } from '../store/Store';

function bearer(req: FastifyRequest): string | null {
  const h = req.headers.authorization;
  if (!h?.startsWith('Bearer ')) return null;
  return h.slice(7).trim();
}

function clientIp(req: FastifyRequest): string {
  const xff = req.headers['x-forwarded-for'];
  if (typeof xff === 'string' && xff.trim()) return xff.split(',')[0].trim();
  return req.ip || 'unknown';
}

function meDto(store: Store, manager: MatchManager, user: UserRecord): MeDto {
  const ratings = Object.fromEntries(MODES.map((m) => [m, toRatingDto(store.getRating(user.id, m))])) as MeDto['ratings'];
  return {
    user: toUserDto(user),
    recoveryCode: user.recoveryCode,
    ratings,
    hostedRoom: manager.roomOfHost(user.id),
  };
}

export interface RouteOptions {
  store: Store;
  manager: MatchManager;
  dicts: Dictionaries;
  /** override rate limit for tests (default: 6 accounts / 10 min per IP) */
  authRateLimit?: number;
}

export function registerRoutes(app: FastifyInstance, deps: RouteOptions) {
  const { store, manager, dicts } = deps;
  const signupLimiter = new KeyedRateLimiter(deps.authRateLimit ?? 6, 10 * 60_000);
  const loginLimiter = new KeyedRateLimiter(25, 10 * 60_000);

  const authUser = (req: FastifyRequest) => {
    const t = bearer(req);
    return t ? store.getUserByToken(t) : null;
  };
  const modeOf = (q: unknown): GameMode => {
    const m = (q as { mode?: string })?.mode;
    return isGameMode(m) ? m : 'common';
  };

  app.get('/api/health', async () => ({
    ok: true,
    activeMatches: manager.activeMatches,
    dictionaries: {
      common: dicts.common.size,
      all_include: dicts.all_include.size,
    },
  }));

  app.get('/api/stats', async () => manager.getStats());

  app.post('/api/auth/guest', async (req, reply) => {
    if (!signupLimiter.hit(clientIp(req))) {
      return reply.code(429).send({ error: 'Слишком много регистраций с вашего IP. Попробуйте через пару минут.' });
    }
    const body = (req.body ?? {}) as { username?: string; password?: string };
    const name = String(body.username ?? '').trim();
    if (name.length < 2) return reply.code(400).send({ error: 'Ник должен быть не короче 2 символов' });
    const password = typeof body.password === 'string' && body.password.trim() ? body.password.trim() : undefined;
    if (password && password.length < 4) {
      return reply.code(400).send({ error: 'Пароль должен быть не короче 4 символов' });
    }
    const user = store.createGuest(name, password);
    return { token: user.token, ...meDto(store, manager, user) };
  });

  app.post('/api/auth/register', async (req, reply) => {
    if (!signupLimiter.hit(clientIp(req))) {
      return reply.code(429).send({ error: 'Слишком много регистраций с вашего IP. Попробуйте позже.' });
    }
    const body = (req.body ?? {}) as { username?: string; password?: string };
    const name = String(body.username ?? '').trim();
    const password = String(body.password ?? '');
    if (name.length < 2) return reply.code(400).send({ error: 'Ник должен быть не короче 2 символов' });
    if (password.length < 4) return reply.code(400).send({ error: 'Пароль должен быть не короче 4 символов' });
    if (store.getUserByUsername(name)) {
      return reply.code(409).send({ error: 'Этот ник уже занят — войдите по паролю или выберите другой' });
    }
    const user = store.createGuest(name, password);
    return { token: user.token, ...meDto(store, manager, user) };
  });

  app.post('/api/auth/login', async (req, reply) => {
    if (!loginLimiter.hit(clientIp(req))) {
      return reply.code(429).send({ error: 'Слишком много попыток входа. Попробуйте через несколько минут.' });
    }
    const body = (req.body ?? {}) as { username?: string; password?: string };
    const name = String(body.username ?? '').trim();
    const password = String(body.password ?? '');
    const user = store.getUserByUsername(name);
    if (!user || !store.verifyPassword(user, password)) {
      return reply.code(401).send({ error: 'Неверный ник или пароль' });
    }
    return { token: user.token, ...meDto(store, manager, user) };
  });

  app.post('/api/auth/recover', async (req, reply) => {
    if (!loginLimiter.hit(clientIp(req))) {
      return reply.code(429).send({ error: 'Слишком много попыток восстановления. Попробуйте позже.' });
    }
    const body = (req.body ?? {}) as { code?: string };
    const code = String(body.code ?? '').trim();
    if (!code) return reply.code(400).send({ error: 'Введите код восстановления (WF-XXXX-XXXX)' });
    const user = store.getUserByRecoveryCode(code);
    if (!user) return reply.code(404).send({ error: 'Аккаунт с таким кодом восстановления не найден' });
    return { token: user.token, ...meDto(store, manager, user) };
  });

  app.post('/api/auth/password', async (req, reply) => {
    const user = authUser(req);
    if (!user) return reply.code(401).send({ error: 'UNAUTHORIZED' });
    const body = (req.body ?? {}) as { password?: string };
    const password = String(body.password ?? '');
    if (password.length < 4) return reply.code(400).send({ error: 'Пароль должен быть не короче 4 символов' });
    const updated = store.setPassword(user.id, password)!;
    return meDto(store, manager, updated);
  });

  app.get('/api/me', async (req, reply) => {
    const user = authUser(req);
    if (!user) return reply.code(401).send({ error: 'UNAUTHORIZED' });
    return meDto(store, manager, user);
  });

  app.get('/api/me/matches', async (req, reply) => {
    const user = authUser(req);
    if (!user) return reply.code(401).send({ error: 'UNAUTHORIZED' });
    const limit = Math.min(50, Number((req.query as { limit?: string }).limit) || 3);
    return store.matchesOf(user.id, { limit }).map((m) => toMatchSummaryDto(m));
  });

  app.get('/api/leaderboard', async (req) => {
    const limit = Math.min(100, Number((req.query as { limit?: string }).limit) || 50);
    return store.leaderboard(modeOf(req.query), limit);
  });

  app.get('/api/top-today', async (req) => store.topToday(modeOf(req.query), 5));

  app.get('/api/matches/:id', async (req, reply) => {
    const m = store.getMatch((req.params as { id: string }).id);
    if (!m) return reply.code(404).send({ error: 'NOT_FOUND' });
    return toMatchSummaryDto(m, true);
  });

  app.get('/api/users/:id/profile', async (req, reply) => {
    const id = (req.params as { id: string }).id;
    const user = store.getUser(id);
    if (!user) return reply.code(404).send({ error: 'NOT_FOUND' });
    const mode = modeOf(req.query);
    const rating = store.getRating(id, mode);
    const all = store.matchesOf(id, { mode });

    let longest: string | null = null;
    let totalMs = 0;
    let n = 0;
    for (const m of all) {
      const seat = m.player1Id === id ? 'p1' : 'p2';
      for (const w of m.words) {
        if (w.by !== seat) continue;
        n++;
        totalMs += w.responseMs;
        if (!longest || w.word.length > longest.length) longest = w.word;
      }
    }
    const ranked = all.filter((m) => m.kind === 'ranked');
    const history = ranked
      .slice()
      .reverse()
      .map((m) => ({ at: m.endedAt, elo: (m.player1Id === id ? m.eloAfterP1 : m.eloAfterP2) ?? rating.elo }));

    const dto: ProfileDto = {
      user: toUserDto(user),
      mode,
      rating: toRatingDto(rating),
      stats: {
        winrate: rating.matchesPlayed ? rating.wins / rating.matchesPlayed : 0,
        rankedMatches: ranked.length,
        practiceMatches: all.length - ranked.length,
        longestWord: longest,
        avgResponseMs: n ? Math.round(totalMs / n) : null,
        wordsTyped: n,
      },
      eloHistory: [{ at: user.createdAt, elo: 1000 }, ...history],
      recentMatches: all.slice(0, 15).map((m) => toMatchSummaryDto(m)),
    };
    return dto;
  });

  app.get('/api/rooms/:code', async (req, reply) => {
    const info = manager.roomInfo((req.params as { code: string }).code);
    if (!info) return reply.code(404).send({ error: 'Комната не найдена или уже закрыта' });
    return info;
  });

  app.get('/api/words/:word/define', async (req, reply) => {
    const word = String((req.params as { word: string }).word ?? '').trim().toLowerCase();
    if (!/^[a-z]{1,45}$/.test(word)) return reply.code(400).send({ error: 'INVALID_WORD' });
    return lookupDefinition(word, dicts, store);
  });

  app.get('/api/me/vocab', async (req, reply) => {
    const user = authUser(req);
    if (!user) return reply.code(401).send({ error: 'UNAUTHORIZED' });
    return store.getVocab(user.id);
  });

  app.post('/api/me/vocab', async (req, reply) => {
    const user = authUser(req);
    if (!user) return reply.code(401).send({ error: 'UNAUTHORIZED' });
    const body = (req.body ?? {}) as { word?: string; phonetic?: string | null; definition?: string | null };
    const word = String(body.word ?? '').trim().toLowerCase();
    if (!/^[a-z]{1,45}$/.test(word)) return reply.code(400).send({ error: 'INVALID_WORD' });
    return store.addVocab(user.id, {
      word,
      phonetic: body.phonetic ?? null,
      definition: body.definition ?? null,
    });
  });

  app.delete('/api/me/vocab/:word', async (req, reply) => {
    const user = authUser(req);
    if (!user) return reply.code(401).send({ error: 'UNAUTHORIZED' });
    const word = String((req.params as { word: string }).word ?? '');
    return store.removeVocab(user.id, word);
  });
}
