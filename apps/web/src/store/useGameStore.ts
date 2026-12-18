'use client';

import { create } from 'zustand';
import type {
  GameMode,
  LobbyStatsPayload,
  MatchEndPayload,
  MatchFoundPayload,
  MatchPhase,
  MatchStatePayload,
  MatchWordEntry,
  MeDto,
  PrivateRoomSettings,
  QueueStatusPayload,
  RejectReason,
  RoomInfoDto,
  RoundResultPayload,
  RoundStartPayload,
  Seat,
  VocabEntryDto,
  WordAcceptedPayload,
} from '@wordfight/shared';
import { api, ApiError } from '@/lib/api';
import { disconnectSocket, getActiveSocket, getSocket } from '@/lib/socket';
import { sfx } from '@/lib/sound';

const TOKEN_KEY = 'wf:token';
const MODE_KEY = 'wf:mode';

export interface ActiveMatchState {
  found: MatchFoundPayload;
  phase: MatchPhase;
  /** epoch ms when countdown completes */
  countdownEndsAt: number;
  round: RoundStartPayload | null;
  /** client-clock epoch ms when current round started */
  roundStartedAt: number;
  scoreP1: number;
  scoreP2: number;
  hpP1: number;
  hpP2: number;
  words: MatchWordEntry[];
  submitted: Record<Seat, boolean>;
  opponentTyping: number;
  opponentConnected: boolean;
  opponentGraceMs: number;
  lastReject: { id: number; reason: RejectReason; word: string } | null;
  lastAccept: { id: number; payload: WordAcceptedPayload } | null;
  lastRoundResult: RoundResultPayload | null;
}

export interface LastPlayConfig {
  kind: 'ranked' | 'bot';
  mode: GameMode;
  botLevel?: number;
}

interface GameStore {
  ready: boolean;
  token: string | null;
  me: MeDto | null;
  vocab: VocabEntryDto[];
  mode: GameMode;
  connected: boolean;
  /** true while initial socket connect / match:resync is in flight */
  resyncing: boolean;
  errorBanner: string | null;

  lobbyStats: LobbyStatsPayload;
  queue: QueueStatusPayload;
  hostedRoom: RoomInfoDto | null;

  activeMatch: ActiveMatchState | null;
  matchEnd: MatchEndPayload | null;
  rematchRequestedBy: Seat[];
  lastPlayConfig: LastPlayConfig | null;

  /** monotonic counter bumped when match:found arrives so router can jump to /play */
  matchLaunchSeq: number;

  bootstrap: () => Promise<void>;
  signInGuest: (username: string, password?: string) => Promise<void>;
  loginUser: (username: string, password: string) => Promise<void>;
  recoverUser: (code: string) => Promise<void>;
  setAccountPassword: (password: string) => Promise<void>;
  signOut: () => void;
  refreshMe: () => Promise<void>;
  setMode: (mode: GameMode) => void;
  clearError: () => void;

  // Vocab actions
  addVocabWord: (word: string, phonetic?: string | null, definition?: string | null) => Promise<void>;
  removeVocabWord: (word: string) => Promise<void>;

  // Socket actions
  joinQueue: (mode?: GameMode) => void;
  leaveQueue: () => void;
  startBot: (botLevel: number, mode?: GameMode) => void;
  createRoom: (
    mode: GameMode,
    settings: PrivateRoomSettings,
  ) => Promise<{ ok: boolean; code?: string; error?: string }>;
  joinRoom: (code: string) => Promise<{ ok: boolean; error?: string }>;
  leaveRoom: () => void;
  sendTyping: (length: number) => void;
  submitWord: (word: string, timings: number[]) => void;
  leaveMatch: () => void;
  requestRematch: (matchId: string) => Promise<{ ok: boolean; error?: string }>;
  clearMatchEnd: () => void;
}

const EMPTY_QUEUE: QueueStatusPayload = {
  inQueue: false,
  mode: null,
  waitingMs: 0,
  window: 0,
  playersInQueue: 0,
};

const EMPTY_STATS: LobbyStatsPayload = {
  online: 0,
  inMatch: 0,
  queue: { common: 0, all_include: 0 },
};

let seq = 0;

function bindSocket(
  token: string,
  set: (fn: (s: GameStore) => Partial<GameStore>) => void,
  get: () => GameStore,
) {
  const socket = getSocket(token);
  socket.removeAllListeners();

  set(() => ({ resyncing: true }));

  socket.on('connect', () => {
    set(() => ({ connected: true, resyncing: true, errorBanner: null }));
    socket.emit('match:resync', {});
  });

  socket.on('disconnect', () => {
    set(() => ({ connected: false, resyncing: true }));
  });

  socket.on('connect_error', (err) => {
    if (err.message === 'UNAUTHORIZED') {
      get().signOut();
    } else {
      set(() => ({ connected: false, resyncing: false }));
    }
  });

  socket.on('lobby:stats', (lobbyStats) => {
    set(() => ({ lobbyStats }));
  });

  socket.on('queue:status', (queue) => {
    set(() => ({ queue }));
  });

  socket.on('match:none', () => {
    set(() => ({ resyncing: false }));
  });

  socket.on('match:found', (found) => {
    sfx.roundStart(false);
    set((s) => ({
      queue: EMPTY_QUEUE,
      hostedRoom: null,
      matchEnd: null,
      rematchRequestedBy: [],
      resyncing: false,
      matchLaunchSeq: s.matchLaunchSeq + 1,
      lastPlayConfig:
        found.kind === 'bot'
          ? { kind: 'bot', mode: found.mode, botLevel: found.opponent.botLevel ?? 5 }
          : found.kind === 'ranked'
            ? { kind: 'ranked', mode: found.mode }
            : s.lastPlayConfig,
      activeMatch: {
        found,
        phase: 'countdown',
        countdownEndsAt: Date.now() + found.startsInMs,
        round: null,
        roundStartedAt: 0,
        scoreP1: 0,
        scoreP2: 0,
        hpP1: found.settings.hp,
        hpP2: found.settings.hp,
        words: [],
        submitted: { p1: false, p2: false },
        opponentTyping: 0,
        opponentConnected: true,
        opponentGraceMs: 0,
        lastReject: null,
        lastAccept: null,
        lastRoundResult: null,
      },
    }));
  });

  socket.on('match:state', (state: MatchStatePayload) => {
    set((s) => ({
      queue: EMPTY_QUEUE,
      hostedRoom: null,
      matchEnd: null,
      rematchRequestedBy: [],
      resyncing: false,
      matchLaunchSeq:
        s.activeMatch?.found.matchId === state.found.matchId ? s.matchLaunchSeq : s.matchLaunchSeq + 1,
      activeMatch: {
        found: state.found,
        phase: state.phase,
        countdownEndsAt: Date.now(),
        round: state.round,
        roundStartedAt: state.round ? Date.now() - state.roundElapsedMs : 0,
        scoreP1: state.scoreP1,
        scoreP2: state.scoreP2,
        hpP1: state.hpP1,
        hpP2: state.hpP2,
        words: state.words,
        submitted: state.submitted,
        opponentTyping: 0,
        opponentConnected: state.opponentConnected,
        opponentGraceMs: 0,
        lastReject: null,
        lastAccept: null,
        lastRoundResult: null,
      },
    }));
  });

  socket.on('round:start', (round) => {
    sfx.roundStart(round.suddenDeath);
    set((s) => {
      if (!s.activeMatch) return {};
      return {
        activeMatch: {
          ...s.activeMatch,
          phase: 'round',
          round,
          roundStartedAt: Date.now(),
          submitted: { p1: false, p2: false },
          opponentTyping: 0,
          lastReject: null,
          lastAccept: null,
          lastRoundResult: null,
        },
      };
    });
  });

  socket.on('opponent:typing', ({ length }) => {
    set((s) => {
      if (!s.activeMatch) return {};
      return { activeMatch: { ...s.activeMatch, opponentTyping: length } };
    });
  });

  socket.on('opponent:connection', ({ connected, graceMs }) => {
    set((s) => {
      if (!s.activeMatch) return {};
      return {
        activeMatch: { ...s.activeMatch, opponentConnected: connected, opponentGraceMs: graceMs },
      };
    });
  });

  socket.on('word:rejected', ({ reason, word }) => {
    sfx.reject();
    set((s) => {
      if (!s.activeMatch) return {};
      return {
        activeMatch: {
          ...s.activeMatch,
          lastReject: { id: ++seq, reason, word },
        },
      };
    });
  });

  socket.on('word:accepted', (payload) => {
    set((s) => {
      if (!s.activeMatch) return {};
      const isMe = payload.by === s.activeMatch.found.youAre;
      if (isMe) sfx.accept(payload.scored);
      const entry: MatchWordEntry = {
        round: s.activeMatch.round?.round ?? 1,
        by: payload.by,
        word: payload.word,
        length: payload.word.length,
        responseMs: payload.responseMs,
      };
      return {
        activeMatch: {
          ...s.activeMatch,
          scoreP1: payload.scoreP1,
          scoreP2: payload.scoreP2,
          words: [...s.activeMatch.words, entry],
          submitted: { ...s.activeMatch.submitted, [payload.by]: true },
          opponentTyping: isMe ? s.activeMatch.opponentTyping : 0,
          lastAccept: { id: ++seq, payload },
          lastReject: isMe ? null : s.activeMatch.lastReject,
        },
      };
    });
  });

  socket.on('round:result', (result) => {
    set((s) => {
      if (!s.activeMatch) return {};
      if (result.hpLost.includes(s.activeMatch.found.youAre)) sfx.hpLost();
      return {
        activeMatch: {
          ...s.activeMatch,
          phase: 'intermission',
          scoreP1: result.scoreP1,
          scoreP2: result.scoreP2,
          hpP1: result.hpP1,
          hpP2: result.hpP2,
          opponentTyping: 0,
          lastRoundResult: result,
        },
      };
    });
  });

  socket.on('match:end', (end) => {
    if (end.winner === end.youAre) sfx.victory();
    else sfx.defeat();
    set(() => ({
      activeMatch: null,
      matchEnd: end,
      rematchRequestedBy: [],
      resyncing: false,
    }));
    void get().refreshMe();
  });

  socket.on('rematch:status', ({ matchId, requestedBy }) => {
    set((s) => {
      if (s.matchEnd?.matchId !== matchId) return {};
      return { rematchRequestedBy: requestedBy };
    });
  });

  socket.on('room:closed', ({ reason }) => {
    set(() => ({
      hostedRoom: null,
      errorBanner: reason === 'expired' ? 'Комната закрыта по истечении 30 минут' : null,
    }));
  });

  socket.on('error:message', ({ message }) => {
    set(() => ({ errorBanner: message }));
  });
}

function applyAuth(
  res: { token: string; user: MeDto['user']; recoveryCode: string; ratings: MeDto['ratings']; hostedRoom: RoomInfoDto | null },
  set: (fn: (s: GameStore) => Partial<GameStore>) => void,
  get: () => GameStore,
) {
  if (typeof window !== 'undefined') {
    window.localStorage.setItem(TOKEN_KEY, res.token);
  }
  set(() => ({
    token: res.token,
    me: {
      user: res.user,
      recoveryCode: res.recoveryCode,
      ratings: res.ratings,
      hostedRoom: res.hostedRoom,
    },
    hostedRoom: res.hostedRoom,
    errorBanner: null,
  }));
  bindSocket(res.token, set, get);
  void api
    .getVocab(res.token)
    .then((vocab) => set(() => ({ vocab })))
    .catch(() => {});
}

export const useGameStore = create<GameStore>((set, get) => ({
  ready: false,
  token: null,
  me: null,
  vocab: [],
  mode: 'common',
  connected: false,
  resyncing: false,
  errorBanner: null,
  lobbyStats: EMPTY_STATS,
  queue: EMPTY_QUEUE,
  hostedRoom: null,
  activeMatch: null,
  matchEnd: null,
  rematchRequestedBy: [],
  lastPlayConfig: null,
  matchLaunchSeq: 0,

  bootstrap: async () => {
    if (typeof window === 'undefined') return;
    const savedMode = window.localStorage.getItem(MODE_KEY);
    if (savedMode === 'common' || savedMode === 'all_include') {
      set({ mode: savedMode });
    }
    void api
      .stats()
      .then((lobbyStats) => set({ lobbyStats }))
      .catch(() => {});
    const token = window.localStorage.getItem(TOKEN_KEY);
    if (!token) {
      set({ ready: true, resyncing: false });
      return;
    }
    try {
      const [me, vocab] = await Promise.all([api.me(token), api.getVocab(token)]);
      set({ token, me, vocab, hostedRoom: me.hostedRoom, ready: true, resyncing: true });
      bindSocket(token, set, get);
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        window.localStorage.removeItem(TOKEN_KEY);
      }
      set({ ready: true, resyncing: false });
    }
  },

  signInGuest: async (username: string, password?: string) => {
    const res = await api.guestAuth(username, password);
    applyAuth(res, set, get);
  },

  loginUser: async (username: string, password: string) => {
    const res = await api.login(username, password);
    applyAuth(res, set, get);
  },

  recoverUser: async (code: string) => {
    const res = await api.recover(code);
    applyAuth(res, set, get);
  },

  setAccountPassword: async (password: string) => {
    const token = get().token;
    if (!token) return;
    const me = await api.setPassword(token, password);
    set({ me, hostedRoom: me.hostedRoom });
  },

  signOut: () => {
    disconnectSocket();
    if (typeof window !== 'undefined') window.localStorage.removeItem(TOKEN_KEY);
    set({
      token: null,
      me: null,
      vocab: [],
      connected: false,
      resyncing: false,
      queue: EMPTY_QUEUE,
      hostedRoom: null,
      activeMatch: null,
      matchEnd: null,
      rematchRequestedBy: [],
    });
  },

  refreshMe: async () => {
    const token = get().token;
    if (!token) return;
    try {
      const [me, vocab] = await Promise.all([api.me(token), api.getVocab(token)]);
      set({ me, vocab, hostedRoom: me.hostedRoom });
    } catch {
      // ignore transient refresh failure
    }
  },

  setMode: (mode) => {
    if (typeof window !== 'undefined') window.localStorage.setItem(MODE_KEY, mode);
    set({ mode });
  },

  clearError: () => set({ errorBanner: null }),

  addVocabWord: async (word, phonetic = null, definition = null) => {
    const token = get().token;
    if (!token) return;
    const vocab = await api.addVocab(token, { word, phonetic, definition });
    set({ vocab });
  },

  removeVocabWord: async (word) => {
    const token = get().token;
    if (!token) return;
    const vocab = await api.removeVocab(token, word);
    set({ vocab });
  },

  joinQueue: (modeArg) => {
    const mode = modeArg ?? get().mode;
    const s = getActiveSocket();
    if (!s) return;
    set({ matchEnd: null, errorBanner: null, hostedRoom: null });
    s.emit('queue:join', { mode });
  },

  leaveQueue: () => {
    const s = getActiveSocket();
    if (!s) return;
    s.emit('queue:leave', {});
  },

  startBot: (botLevel, modeArg) => {
    const mode = modeArg ?? get().mode;
    const s = getActiveSocket();
    if (!s) return;
    set({ matchEnd: null, errorBanner: null, hostedRoom: null });
    s.emit('bot:start', { mode, botLevel });
  },

  createRoom: (mode, settings) =>
    new Promise((resolve) => {
      const s = getActiveSocket();
      const me = get().me;
      if (!s || !me) return resolve({ ok: false, error: 'Нет подключения к серверу' });
      s.emit('room:create', { mode, settings }, (ack) => {
        if (ack.ok && ack.data?.code) {
          set({
            hostedRoom: {
              code: ack.data.code,
              mode,
              host: me.user.username,
              hostId: me.user.id,
              expiresAt: ack.data.expiresAt,
              settings,
            },
            errorBanner: null,
          });
          resolve({ ok: true, code: ack.data.code });
        } else {
          resolve({ ok: false, error: ack.error ?? 'Не удалось создать комнату' });
        }
      });
    }),

  joinRoom: (code) =>
    new Promise((resolve) => {
      const s = getActiveSocket();
      if (!s) return resolve({ ok: false, error: 'Нет подключения к серверу' });
      set({ matchEnd: null, errorBanner: null });
      s.emit('room:join', { code }, (ack) => {
        if (ack.ok) resolve({ ok: true });
        else resolve({ ok: false, error: ack.error ?? 'Не удалось войти в комнату' });
      });
    }),

  leaveRoom: () => {
    const s = getActiveSocket();
    if (s) s.emit('room:leave', {});
    set({ hostedRoom: null });
  },

  sendTyping: (length) => {
    const m = get().activeMatch;
    const s = getActiveSocket();
    if (!m || !s) return;
    s.emit('match:typing', { matchId: m.found.matchId, length });
  },

  submitWord: (word, timings) => {
    const m = get().activeMatch;
    const s = getActiveSocket();
    if (!m || !s) return;
    s.emit('match:submit_word', { matchId: m.found.matchId, word, timings });
  },

  leaveMatch: () => {
    const m = get().activeMatch;
    const s = getActiveSocket();
    if (!m || !s) return;
    s.emit('match:leave', { matchId: m.found.matchId });
  },

  requestRematch: (matchId) =>
    new Promise((resolve) => {
      const s = getActiveSocket();
      if (!s) return resolve({ ok: false, error: 'Нет подключения к серверу' });
      s.emit('match:rematch', { matchId }, (ack) => {
        if (ack.ok) resolve({ ok: true });
        else resolve({ ok: false, error: ack.error ?? 'Не удалось запросить реванш' });
      });
    }),

  clearMatchEnd: () => set({ matchEnd: null, rematchRequestedBy: [] }),
}));
