'use client';

import { useState } from 'react';
import { useGameStore } from '@/store/useGameStore';

const SUGGESTIONS = ['Lexicon', 'Vortex', 'Syntax', 'Cipher', 'Nova', 'Kestrel', 'Blaze', 'Echo'];

export function GuestGate({
  title = 'Войти на арену Word Fight',
  subtitle = 'Введите никнейм — вы получите стартовые 1000 Elo (Level 3) в дивизионах Common и All-Include.',
  cta = 'Начать играть',
}: {
  title?: string;
  subtitle?: string;
  cta?: string;
}) {
  const signInGuest = useGameStore((s) => s.signInGuest);
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = name.trim();
    if (trimmed.length < 2) {
      setErr('Ник должен содержать хотя бы 2 символа');
      return;
    }
    setBusy(true);
    setErr(null);
    try {
      await signInGuest(trimmed);
    } catch (error) {
      setErr(error instanceof Error ? error.message : 'Не удалось подключиться к серверу');
    } finally {
      setBusy(false);
    }
  };

  const pickRandom = () => {
    const base = SUGGESTIONS[Math.floor(Math.random() * SUGGESTIONS.length)];
    const num = Math.floor(10 + Math.random() * 89);
    setName(`${base}${num}`);
    setErr(null);
  };

  return (
    <div className="mx-auto max-w-md py-12 animate-pop-in">
      <div className="rounded-2xl border border-white/10 bg-[#12161f] p-7 shadow-2xl shadow-black/50">
        <div className="mb-5 flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-gradient-to-br from-[#ff5500] to-[#ff8c00] text-lg font-black text-white">
            W
          </div>
          <div>
            <h1 className="text-xl font-black text-white">{title}</h1>
            <p className="text-xs text-zinc-400">1 → 2 → 3 → ... → N букв на скорость</p>
          </div>
        </div>

        <p className="mb-5 text-sm leading-relaxed text-zinc-400">{subtitle}</p>

        <form onSubmit={submit} className="space-y-4">
          <div>
            <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-zinc-400">
              Никнейм
            </label>
            <div className="flex gap-2">
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                maxLength={20}
                autoFocus
                placeholder="Например, AlexPro"
                className="w-full rounded-xl border border-white/12 bg-[#0b0d12] px-4 py-3 text-base font-semibold text-white placeholder:text-zinc-600 focus:border-[#ff5500] focus:outline-none"
              />
              <button
                type="button"
                onClick={pickRandom}
                title="Случайный ник"
                className="shrink-0 rounded-xl border border-white/10 bg-white/5 px-3 text-sm text-zinc-300 hover:bg-white/10 cursor-pointer"
              >
                🎲
              </button>
            </div>
          </div>

          {err && (
            <div className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-300">
              {err}
            </div>
          )}

          <button
            type="submit"
            disabled={busy}
            className="w-full rounded-xl bg-gradient-to-r from-[#ff5500] to-[#ff7b00] px-5 py-3.5 text-sm font-black uppercase tracking-wider text-white shadow-lg shadow-orange-600/25 hover:brightness-110 disabled:opacity-50 transition-all cursor-pointer"
          >
            {busy ? 'Подключение...' : cta}
          </button>
        </form>
      </div>
    </div>
  );
}
