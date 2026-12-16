'use client';

import { useState } from 'react';
import {
  MODE_CONFIG,
  PRIVATE_LIMITS,
  type GameMode,
  type PrivateRoomSettings,
} from '@wordfight/shared';
import { useGameStore } from '@/store/useGameStore';

export function PrivateRoomModal({
  mode,
  onClose,
}: {
  mode: GameMode;
  onClose: () => void;
}) {
  const createRoom = useGameStore((s) => s.createRoom);
  const joinRoom = useGameStore((s) => s.joinRoom);
  const leaveRoom = useGameStore((s) => s.leaveRoom);
  const hostedRoom = useGameStore((s) => s.hostedRoom);

  const [tab, setTab] = useState<'create' | 'join'>(hostedRoom ? 'create' : 'create');
  const [settings, setSettings] = useState<PrivateRoomSettings>({
    roundSeconds: PRIVATE_LIMITS.roundSeconds.default,
    hp: PRIVATE_LIMITS.hp.default,
    startLength: PRIVATE_LIMITS.startLength.default,
    targetScore: PRIVATE_LIMITS.targetScore.default,
  });
  const [joinCode, setJoinCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const inviteUrl =
    hostedRoom && typeof window !== 'undefined'
      ? `${window.location.origin}/room/${hostedRoom.code}`
      : '';

  const handleCreate = async () => {
    setBusy(true);
    setErr(null);
    const res = await createRoom(mode, settings);
    setBusy(false);
    if (!res.ok) setErr(res.error ?? 'Ошибка создания комнаты');
  };

  const handleJoin = async (e: React.FormEvent) => {
    e.preventDefault();
    const code = joinCode.trim().toUpperCase().replace(/^.*\/room\//i, '');
    if (!code) return;
    setBusy(true);
    setErr(null);
    const res = await joinRoom(code);
    setBusy(false);
    if (!res.ok) setErr(res.error ?? 'Не удалось войти');
    else onClose();
  };

  const copyLink = async () => {
    if (!inviteUrl) return;
    try {
      await navigator.clipboard.writeText(inviteUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // clipboard blocked
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
      <div className="w-full max-w-md rounded-3xl border border-white/12 bg-[#12161f] p-6 shadow-2xl animate-pop-in">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-lg font-black text-white">Дружеский матч (Private Room)</h2>
            <p className="text-xs text-zinc-400">
              Дивизион: <span className="font-bold text-orange-300">{MODE_CONFIG[mode].label}</span> · без влияния на Elo
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg px-2.5 py-1.5 text-sm text-zinc-400 hover:bg-white/10 hover:text-white cursor-pointer"
          >
            ✕
          </button>
        </div>

        {hostedRoom ? (
          <div className="mt-5 space-y-4">
            <div className="rounded-2xl border border-orange-500/30 bg-orange-500/10 p-4 text-center">
              <div className="text-xs font-bold uppercase tracking-widest text-orange-300">
                Код комнаты
              </div>
              <div className="mt-1 font-mono text-3xl font-black tracking-[0.2em] text-white">
                {hostedRoom.code}
              </div>
              <div className="mt-2 flex items-center justify-center gap-2 text-xs text-zinc-300">
                <span className="h-2 w-2 rounded-full bg-emerald-400 animate-ping" />
                <span>Ждём подключения соперника...</span>
              </div>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-zinc-400">
                Инвайт-ссылка
              </label>
              <div className="flex gap-2">
                <input
                  readOnly
                  value={inviteUrl}
                  onFocus={(e) => e.target.select()}
                  className="w-full rounded-xl border border-white/12 bg-[#0b0d12] px-3 py-2.5 font-mono text-xs text-zinc-200"
                />
                <button
                  type="button"
                  onClick={copyLink}
                  className="shrink-0 rounded-xl bg-[#ff5500] px-4 py-2 text-xs font-black uppercase text-white hover:brightness-110 cursor-pointer"
                >
                  {copied ? 'Скопировано!' : 'Копировать'}
                </button>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2 text-xs text-zinc-400">
              <div className="rounded-xl bg-white/5 px-3 py-2">
                Таймер: <strong className="text-white">{hostedRoom.settings.roundSeconds}с</strong>
              </div>
              <div className="rounded-xl bg-white/5 px-3 py-2">
                Жизни: <strong className="text-white">{hostedRoom.settings.hp} HP</strong>
              </div>
              <div className="rounded-xl bg-white/5 px-3 py-2">
                Старт: <strong className="text-white">{hostedRoom.settings.startLength} букв</strong>
              </div>
              <div className="rounded-xl bg-white/5 px-3 py-2">
                До: <strong className="text-white">{hostedRoom.settings.targetScore} очков</strong>
              </div>
            </div>

            <button
              type="button"
              onClick={() => {
                leaveRoom();
              }}
              className="w-full rounded-xl border border-rose-500/30 bg-rose-500/10 py-2.5 text-xs font-bold uppercase tracking-wider text-rose-300 hover:bg-rose-500/20 cursor-pointer"
            >
              Отменить комнату
            </button>
          </div>
        ) : (
          <>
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
                {(
                  [
                    ['roundSeconds', 'Таймер раунда (сек)', PRIVATE_LIMITS.roundSeconds],
                    ['hp', 'Число жизней (HP)', PRIVATE_LIMITS.hp],
                    ['startLength', 'Стартовая длина слова', PRIVATE_LIMITS.startLength],
                    ['targetScore', 'Очков для победы', PRIVATE_LIMITS.targetScore],
                  ] as const
                ).map(([key, label, lim]) => (
                  <div key={key}>
                    <div className="mb-1 flex justify-between text-xs">
                      <span className="font-semibold text-zinc-300">{label}</span>
                      <span className="font-mono font-bold text-[#ff5500]">{settings[key]}</span>
                    </div>
                    <input
                      type="range"
                      min={lim.min}
                      max={lim.max}
                      value={settings[key]}
                      onChange={(e) =>
                        setSettings((s) => ({ ...s, [key]: Number(e.target.value) }))
                      }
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
                  {busy ? 'Создаём...' : 'Создать и получить ссылку'}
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
          </>
        )}
      </div>
    </div>
  );
}
