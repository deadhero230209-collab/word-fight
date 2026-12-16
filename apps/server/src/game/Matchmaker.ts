import type { GameMode } from '@wordfight/shared';

export interface QueueEntry {
  userId: string;
  mode: GameMode;
  elo: number;
  joinedAt: number;
}

export const MATCHMAKING = {
  baseWindow: 100,
  windowStep: 50,
  stepEveryMs: 5_000,
} as const;

export function searchWindow(waitedMs: number): number {
  return MATCHMAKING.baseWindow + MATCHMAKING.windowStep * Math.floor(waitedMs / MATCHMAKING.stepEveryMs);
}

/**
 * Elo-window matchmaking queue. Mirrors the Redis ZSET design (score = Elo) so it can be
 * moved to `queue:common` / `queue:all_include` sorted sets for multi-instance deployments.
 */
export class Matchmaker {
  private readonly queues: Record<GameMode, Map<string, QueueEntry>> = {
    common: new Map(),
    all_include: new Map(),
  };

  join(userId: string, mode: GameMode, elo: number, now = Date.now()): QueueEntry {
    this.leave(userId);
    const entry: QueueEntry = { userId, mode, elo, joinedAt: now };
    this.queues[mode].set(userId, entry);
    return entry;
  }

  leave(userId: string): QueueEntry | null {
    for (const q of Object.values(this.queues)) {
      const e = q.get(userId);
      if (e) {
        q.delete(userId);
        return e;
      }
    }
    return null;
  }

  entryOf(userId: string): QueueEntry | null {
    for (const q of Object.values(this.queues)) {
      const e = q.get(userId);
      if (e) return e;
    }
    return null;
  }

  size(mode: GameMode): number {
    return this.queues[mode].size;
  }

  /**
   * Pairs players whose Elo difference fits the search window of the player who has been
   * waiting longer (the window grows by +50 every 5 s). Returns pairs and removes them.
   */
  tick(now = Date.now()): [QueueEntry, QueueEntry][] {
    const pairs: [QueueEntry, QueueEntry][] = [];
    for (const q of Object.values(this.queues)) {
      const sorted = [...q.values()].sort((a, b) => a.elo - b.elo);
      const taken = new Set<string>();
      // longest waiting first
      const byWait = [...sorted].sort((a, b) => a.joinedAt - b.joinedAt);
      for (const a of byWait) {
        if (taken.has(a.userId)) continue;
        const win = searchWindow(now - a.joinedAt);
        let best: QueueEntry | null = null;
        for (const b of sorted) {
          if (b.userId === a.userId || taken.has(b.userId)) continue;
          const diff = Math.abs(a.elo - b.elo);
          const allowed = Math.max(win, searchWindow(now - b.joinedAt));
          if (diff <= allowed && (!best || diff < Math.abs(a.elo - best.elo))) best = b;
        }
        if (best) {
          taken.add(a.userId);
          taken.add(best.userId);
          q.delete(a.userId);
          q.delete(best.userId);
          pairs.push([a, best]);
        }
      }
    }
    return pairs;
  }
}
