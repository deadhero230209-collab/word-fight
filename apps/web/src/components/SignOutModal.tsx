'use client';

import { useState } from 'react';
import { useGameStore } from '@/store/useGameStore';

export function SignOutModal({ onClose }: { onClose: () => void }) {
  const me = useGameStore((s) => s.me);
  const signOut = useGameStore((s) => s.signOut);
  const setAccountPassword = useGameStore((s) => s.setAccountPassword);

  const [copied, setCopied] = useState(false);
  const [password, setPassword] = useState('');
  const [pwSaved, setPwSaved] = useState(false);
  const [pwErr, setPwErr] = useState<string | null>(null);
  const [savingPw, setSavingPw] = useState(false);

  if (!me) return null;

  const copyCode = async () => {
    try {
      await navigator.clipboard.writeText(me.recoveryCode);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // clipboard blocked
    }
  };

  const savePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (password.length < 4) {
      setPwErr('Минимум 4 символа');
      return;
    }
    setSavingPw(true);
    setPwErr(null);
    try {
      await setAccountPassword(password);
      setPwSaved(true);
      setPassword('');
    } catch (err) {
      setPwErr(err instanceof Error ? err.message : 'Ошибка сохранения пароля');
    } finally {
      setSavingPw(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[100] flex items-start sm:items-center justify-center overflow-y-auto bg-black/75 p-4 pt-6 sm:pt-4 backdrop-blur-sm"
      onClick={(e) => e.target === e.currentTarget && onClose()}
    >
      <div className="my-auto w-full max-w-md rounded-3xl border border-white/12 bg-[#12161f] p-6 shadow-2xl animate-pop-in">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-black text-white">Выйти из аккаунта?</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Закрыть"
            className="rounded-lg px-2.5 py-1 text-sm text-zinc-400 hover:bg-white/10 hover:text-white cursor-pointer"
          >
            ✕
          </button>
        </div>

        <p className="mt-2 text-xs leading-relaxed text-zinc-400">
          Вы играете под ником <strong className="text-white">{me.user.username}</strong>. Чтобы не
          потерять рейтинг Elo, историю матчей и словарь, сохраните код восстановления или задайте
          пароль.
        </p>

        <div className="mt-4 rounded-2xl border border-amber-500/30 bg-amber-500/10 p-4">
          <div className="text-[11px] font-bold uppercase tracking-wider text-amber-300">
            Ваш код восстановления
          </div>
          <div className="mt-1.5 flex items-center justify-between gap-2">
            <code className="font-mono text-lg font-black tracking-wider text-white">
              {me.recoveryCode}
            </code>
            <button
              type="button"
              onClick={copyCode}
              className="shrink-0 rounded-xl bg-amber-500/20 px-3 py-1.5 text-xs font-bold text-amber-200 hover:bg-amber-500/30 cursor-pointer"
            >
              {copied ? 'Скопировано ✓' : 'Копировать'}
            </button>
          </div>
          <p className="mt-1.5 text-[11px] text-zinc-400">
            По этому коду можно вернуть аккаунт на этом или любом другом устройстве.
          </p>
        </div>

        {!me.user.hasPassword && !pwSaved ? (
          <form onSubmit={savePassword} className="mt-4 space-y-2 rounded-2xl border border-white/8 bg-[#0b0d12] p-3.5">
            <div className="text-xs font-bold text-zinc-300">
              Или задайте пароль для входа по нику «{me.user.username}»
            </div>
            <div className="flex gap-2">
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Новый пароль (от 4 симв.)"
                className="w-full rounded-xl border border-white/12 bg-[#12161f] px-3 py-2 text-xs text-white placeholder:text-zinc-500 focus:border-[#ff5500] focus:outline-none"
              />
              <button
                type="submit"
                disabled={savingPw}
                className="shrink-0 rounded-xl bg-white/10 px-3 py-2 text-xs font-bold text-white hover:bg-white/15 cursor-pointer"
              >
                Сохранить
              </button>
            </div>
            {pwErr && <div className="text-[11px] text-rose-300">{pwErr}</div>}
          </form>
        ) : (
          <div className="mt-4 rounded-xl border border-emerald-500/25 bg-emerald-500/10 px-3.5 py-2 text-xs font-semibold text-emerald-300">
            ✓ Пароль задан — вы всегда сможете войти по нику и паролю
          </div>
        )}

        <div className="mt-5 flex gap-2.5">
          <button
            type="button"
            onClick={onClose}
            className="flex-1 rounded-xl border border-white/12 bg-white/5 py-2.5 text-sm font-bold text-white hover:bg-white/10 cursor-pointer"
          >
            Остаться
          </button>
          <button
            type="button"
            onClick={() => {
              signOut();
              onClose();
            }}
            className="flex-1 rounded-xl bg-rose-600 py-2.5 text-sm font-bold text-white hover:bg-rose-500 cursor-pointer"
          >
            Да, выйти
          </button>
        </div>
      </div>
    </div>
  );
}
