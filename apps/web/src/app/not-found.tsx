import Link from 'next/link';

export default function NotFound() {
  return (
    <div className="mx-auto max-w-lg py-16 text-center animate-pop-in">
      <div className="rounded-3xl border border-white/10 bg-[#12161f] p-8 shadow-2xl">
        <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-[#ff5500]/15 font-mono text-2xl font-black text-[#ff5500]">
          404
        </div>
        <h1 className="mt-4 text-2xl font-black text-white">Страница не найдена</h1>
        <p className="mt-2 text-sm text-zinc-400">
          Похоже, эта ссылка устарела или в адресе есть опечатка. Вернитесь в лобби, чтобы начать
          новый матч.
        </p>
        <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
          <Link
            href="/"
            className="rounded-xl bg-gradient-to-r from-[#ff5500] to-[#ff7b00] px-6 py-3 text-sm font-black uppercase tracking-wider text-white hover:brightness-110"
          >
            В лобби
          </Link>
          <Link
            href="/leaderboard"
            className="rounded-xl border border-white/12 bg-white/5 px-5 py-3 text-sm font-bold text-zinc-200 hover:bg-white/10"
          >
            Лидерборд
          </Link>
        </div>
      </div>
    </div>
  );
}
