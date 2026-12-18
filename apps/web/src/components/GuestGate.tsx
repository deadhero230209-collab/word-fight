'use client';

import { useState } from 'react';
import { useGameStore } from '@/store/useGameStore';
import { HowToPlayModal } from './HowToPlayModal';

const SUGGESTIONS = ['Lexicon', 'Vortex', 'Syntax', 'Cipher', 'Nova', 'Kestrel', 'Blaze', 'Echo'];

export function GuestGate({
  title = 'Войти на арену Word Fight',
  subtitle = 'Введите никнейм — вы получите стартовые 1000 Elo (Level 3) и код восстановления аккаунта.',
  cta = 'Начать играть',
}: {
  title?: string;
  subtitle?: string;
  cta?: string;
}) {
  const signInGuest = useGameStore((s) => s.signInGuest);
  const loginUser = useGameStore((s) => s.loginUser);
  const recoverUser = useGameStore((s) => s.recoverUser);

  const [tab, setTab] = useState<'new' | 'login' | 'recover'>('new');
  const [name, setName] = useState('');
  const [password, setPassword] = useState('');
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [rulesOpen, setRulesOpen] = useState(false);

  const submitNew = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = name.trim();
    if (trimmed.length < 2) {
      setErr('Ник должен содержать хотя бы 2 символа');
      return;
    }
    if (password && password.length < 4) {
      setErr('Пароль должен быть не короче 4 символов');
      return;
    }
    setBusy(true);
    setErr(null);
    try {
      await signInGuest(trimmed, password || undefined);
    } catch (error) {
      setErr(error instanceof Error ? error.message : 'Не удалось подключиться к серверу');
    } finally {
      setBusy(false);
    }
  };

  const submitLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !password) {
      setErr('Введите ник и пароль');
      return;
    }
    setBusy(true);
    setErr(null);
    try {
      await loginUser(name.trim(), password);
    } catch (error) {
      setErr(error instanceof Error ? error.message : 'Неверный ник или пароль');
    } finally {
      setBusy(false);
    }
  };

  const submitRecover = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!code.trim()) {
      setErr('Введите код вида WF-XXXX-XXXX');
      return;
    }
    setBusy(true);
    setErr(null);
    try {
      await recoverUser(code.trim());
    } catch (error) {
      setErr(error instanceof Error ? error.message : 'Код восстановления не найден');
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
    <div className="mx-auto max-w-md py-8 sm:py-12 animate-pop-in">
      <div className="rounded-2xl border border-white/10 bg-[#12161f] p-6 sm:p-7 shadow-2xl shadow-black/50">
        <div className="mb-4 flex items-center gap-3">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#ff5500] to-[#ff8c00] text-lg font-black text-white">
            W
          </div>
          <div>
            <h1 className="text-xl font-black text-white">{title}</h1>
            <p className="text-xs text-zinc-400">3 → 4 → 5 → ... → 16 букв · дуэль 1v1</p>
          </div>
        </div>

        <p className="mb-4 text-sm leading-relaxed text-zinc-400">{subtitle}</p>

        {/* Mode Tabs */}
        <div className="mb-5 grid grid-cols-3 gap-1 rounded-xl bg-[#0b0d12] p-1">
          {(
            [
              ['new', 'Новый игрок'],
              ['login', 'По паролю'],
              ['recover', 'По коду'],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => {
                setTab(id);
                setErr(null);
              }}
              className={`rounded-lg py-2 text-xs font-bold transition-colors cursor-pointer ${
                tab === id ? 'bg-white/10 text-white' : 'text-zinc-500 hover:text-zinc-300'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {tab === 'new' && (
          <form onSubmit={submitNew} className="space-y-4">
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

            <div>
              <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-zinc-400">
                Пароль <span className="normal-case font-normal text-zinc-500">(необязательно — для входа с других устройств)</span>
              </label>
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Минимум 4 символа"
                className="w-full rounded-xl border border-white/12 bg-[#0b0d12] px-4 py-2.5 text-sm text-white placeholder:text-zinc-600 focus:border-[#ff5500] focus:outline-none"
              />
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
        )}

        {tab === 'login' && (
          <form onSubmit={submitLogin} className="space-y-4">
            <div>
              <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-zinc-400">
                Никнейм
              </label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                autoFocus
                placeholder="Ваш ник"
                className="w-full rounded-xl border border-white/12 bg-[#0b0d12] px-4 py-3 text-base font-semibold text-white placeholder:text-zinc-600 focus:border-[#ff5500] focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-zinc-400">
                Пароль
              </label>
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Ваш пароль"
                className="w-full rounded-xl border border-white/12 bg-[#0b0d12] px-4 py-3 text-base text-white placeholder:text-zinc-600 focus:border-[#ff5500] focus:outline-none"
              />
            </div>
            {err && (
              <div className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-300">
                {err}
              </div>
            )}
            <button
              type="submit"
              disabled={busy}
              className="w-full rounded-xl bg-gradient-to-r from-[#ff5500] to-[#ff7b00] px-5 py-3.5 text-sm font-black uppercase tracking-wider text-white hover:brightness-110 disabled:opacity-50 cursor-pointer"
            >
              {busy ? 'Входим...' : 'Войти в аккаунт'}
            </button>
          </form>
        )}

        {tab === 'recover' && (
          <form onSubmit={submitRecover} className="space-y-4">
            <div>
              <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-zinc-400">
                Код восстановления
              </label>
              <input
                type="text"
                value={code}
                onChange={(e) => setCode(e.target.value.toUpperCase())}
                autoFocus
                placeholder="WF-XXXX-XXXX"
                className="w-full rounded-xl border border-white/12 bg-[#0b0d12] px-4 py-3 font-mono text-base font-bold uppercase tracking-widest text-white placeholder:font-sans placeholder:tracking-normal placeholder:text-zinc-600 focus:border-[#ff5500] focus:outline-none"
              />
              <p className="mt-1.5 text-[11px] text-zinc-500">
                Код восстановления отображается в вашем профиле и при выходе из аккаунта.
              </p>
            </div>
            {err && (
              <div className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-300">
                {err}
              </div>
            )}
            <button
              type="submit"
              disabled={busy}
              className="w-full rounded-xl bg-gradient-to-r from-[#ff5500] to-[#ff7b00] px-5 py-3.5 text-sm font-black uppercase tracking-wider text-white hover:brightness-110 disabled:opacity-50 cursor-pointer"
            >
              {busy ? 'Восстанавливаем...' : 'Восстановить аккаунт'}
            </button>
          </form>
        )}

        <div className="mt-5 border-t border-white/8 pt-4 text-center">
          <button
            type="button"
            onClick={() => setRulesOpen(true)}
            className="text-xs font-bold text-zinc-400 hover:text-white underline decoration-white/20 underline-offset-4 cursor-pointer"
          >
            Как устроена игра? (Правила за 30 секунд)
          </button>
        </div>
      </div>

      {rulesOpen && <HowToPlayModal onClose={() => setRulesOpen(false)} />}
    </div>
  );
}
