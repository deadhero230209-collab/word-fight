'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import {
  MODE_CONFIG,
  MODES,
  pluralLettersNom,
  PRIVATE_LIMITS,
  type GameMode,
  type PrivateRoomSettings,
} from '@wordfight/shared';
import { useGameStore } from '@/store/useGameStore';

export function PrivateRoomModal({
  mode: initialMode,
  onClose,
}: {
  mode: GameMode;
  onClose: () => void;
}) {
  const router = useRouter();
  const createRoom = useGameStore((s) => s.createRoom);
  const joinRoom = useGameStore((s) => s.joinRoom);
  const hostedRoom = useGameStore((s) => s.hostedRoom);

  const [tab, setTab] = useState<'create' | 'join'>('create');
  const [selectedMode, setSelectedMode] = useState<GameMode>(initialMode);
  const [settings, setSettings] = useState<PrivateRoomSettings>({
    roundSeconds: PRIVATE_LIMITS.roundSeconds.default,
    hp: PRIVATE_LIMITS.hp.default,
    startLength: PRIVATE_LIMITS.startLength.default,
    targetScore: PRIVATE_LIMITS.targetScore.default,
  });
  const [joinCode, setJoinCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const handleCreate = async () => {
    setBusy(true);
    setErr(null);
    const res = await createRoom(selectedMode, settings);
    setBusy(false);
    if (!res.ok || !res.code) {
      setErr(res.error ?? 'Ошибка создания комнаты');
      return;
    }
    onClose();
    router.push(`/room/${res.code}`);
  };

  const handleJoin = async (e: React.FormEvent) => {
    e.preventDefault();
    const code = joinCode.trim().toUpperCase().replace(/^.*\/room\//i, '').replace(/[^A-Z0-9]/g, '');
    if (!code) return;
    setBusy(true);
    setErr(null);
    const res = await joinRoom(code);
    setBusy(false);
    if (!res.ok) setErr(res.error ?? 'Не удалось войти');
    else onClose();
  };

  return (
    <div
      className="fixed inset-0 z-[100] flex items-start sm:items-center justify-center overflow-y-auto bg-black/75 p-4 pt-6 sm:pt-4 backdrop-blur-sm"
      onClick={(e) => e.target === e.currentTarget && onClose()}
    >
      <div className="my-auto w-full max-w-md rounded-3xl border border-white/12 bg-[#12161f] p-6 shadow-2xl animate-pop-in">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="text-lg font-black text-white">Дружеский матч</h2>
            <p className="text-xs text-zinc-400">Приватная комната без влияния на Elo</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Закрыть"
            className="rounded-lg px-2.5 py-1.5 text-sm text-zinc-400 hover:bg-white/10 hover:text-white cursor-pointer"
          >
            ✕
          </button>
        </div>

        {hostedRoom && (
          <div className="mt-4 flex items-center justify-between gap-3 rounded-2xl border border-orange-500/30 bg-orange-500/10 p-3.5">
            <div className="text-xs text-orange-100">
              У вас уже открыта комната{' '}
              <strong className="font-mono text-white">{hostedRoom.code}</strong>
            </div>
            <button
              type="button"
              onClick={() => {
                onClose();
                router.push(`/room/${hostedRoom.code}`);
              }}
              className="shrink-0 rounded-xl bg-[#ff5500] px-3 py-1.5 text-xs font-black text-white hover:brightness-110 cursor-pointer"
            >
              Открыть →
            </button>
          </div>
        )}

        <div className="mt-4 grid grid-cols-2 gap-1 rounded-xl bg-[#0b0d12] p-1">
          <button
            type="button"
            onClick={() => {
              setTab('create');
              setErr(null);
            }}
            className={`rounded-lg py-2 text-xs font-bold transition-colors cursor-pointer ${
              tab === 'create' ? 'bg-white/10 text-white' : 'text-zinc-500 hover:text-zinc-300'
            }`}
          >
            Создать комнату
          </button>
          <button
            type="button"
            onClick={() => {
              setTab('join');
              setErr(null);
            }}
            className={`rounded-lg py-2 text-xs font-bold transition-colors cursor-pointer ${
              tab === 'join' ? 'bg-white/10 text-white' : 'text-zinc-500 hover:text-zinc-300'
            }`}
          >
            Войти по коду
          </button>
        </div>

        {tab === 'create' ? (
          <div className="mt-5 space-y-4">
            {/* Division selector inside Private Room creation */}
            <div>
              <div className="mb-1.5 text-xs font-semibold text-zinc-300">Словарь (дивизион)</div>
              <div className="grid grid-cols-2 gap-2">
                {MODES.map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setSelectedMode(m)}
                    className={`rounded-xl border px-3 py-2 text-left transition-colors cursor-pointer ${
                      selectedMode === m
                        ? 'border-[#ff5500] bg-[#ff5500]/15 text-white'
                        : 'border-white/10 bg-[#0b0d12] text-zinc-400 hover:text-white'
                    }`}
                  >
                    <div className="text-xs font-black">{MODE_CONFIG[m].label}</div>
                    <div className="text-[10px] opacity-75">{MODE_CONFIG[m].subtitle}</div>
                  </button>
                ))}
              </div>
            </div>

            {(
              [
                ['roundSeconds', 'Таймер раунда', `${settings.roundSeconds} сек`, PRIVATE_LIMITS.roundSeconds],
                ['hp', 'Число жизней', `${settings.hp} HP`, PRIVATE_LIMITS.hp],
                ['startLength', 'Стартовая длина слова', pluralLettersNom(settings.startLength), PRIVATE_LIMITS.startLength],
                ['targetScore', 'Очков для победы', `${settings.targetScore}`, PRIVATE_LIMITS.targetScore],
              ] as const
            ).map(([key, label, formatted, lim]) => (
              <div key={key}>
                <div className="mb-1 flex justify-between text-xs">
                  <span className="font-semibold text-zinc-300">{label}</span>
                  <span className="font-mono font-bold text-[#ff5500]">{formatted}</span>
                </div>
                <input
                  type="range"
                  min={lim.min}
                  max={lim.max}
                  value={settings[key]}
                  onChange={(e) => setSettings((s) => ({ ...s, [key]: Number(e.target.value) }))}
                  className="wf-slider w-full"
                />
              </div>
            ))}

            {err && <p className="text-xs text-rose-300">{err}</p>}

            <button
              type="button"
              disabled={busy}
              onClick={handleCreate}
              className="w-full rounded-xl bg-gradient-to-r from-[#ff5500] to-[#ff7b00] py-3 text-sm font-black uppercase tracking-wider text-white shadow-lg shadow-orange-600/25 hover:brightness-110 disabled:opacity-50 cursor-pointer"
            >
              {busy ? 'Создаём...' : 'Создать комнату'}
            </button>
          </div>
        ) : (
          <form onSubmit={handleJoin} className="mt-5 space-y-4">
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-zinc-400">
                Код комнаты или инвайт-ссылка
              </label>
              <input
                type="text"
                value={joinCode}
                onChange={(e) => setJoinCode(e.target.value)}
                placeholder="Например, A7K2QX"
                autoFocus
                className="w-full rounded-xl border border-white/12 bg-[#0b0d12] px-4 py-3 font-mono text-base font-bold uppercase tracking-widest text-white placeholder:font-sans placeholder:normal-case placeholder:tracking-normal placeholder:text-zinc-600 focus:border-[#ff5500] focus:outline-none"
              />
            </div>
            {err && <p className="text-xs text-rose-300">{err}</p>}
            <button
              type="submit"
              disabled={busy || !joinCode.trim()}
              className="w-full rounded-xl bg-gradient-to-r from-[#ff5500] to-[#ff7b00] py-3 text-sm font-black uppercase tracking-wider text-white hover:brightness-110 disabled:opacity-50 cursor-pointer"
            >
              {busy ? 'Подключаемся...' : 'Присоединиться'}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
