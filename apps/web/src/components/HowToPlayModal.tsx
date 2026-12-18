'use client';

export function HowToPlayModal({ onClose }: { onClose: () => void }) {
  return (
    <div
      className="fixed inset-0 z-[100] flex items-start sm:items-center justify-center overflow-y-auto bg-black/75 p-4 pt-6 sm:pt-4 backdrop-blur-sm"
      onClick={(e) => e.target === e.currentTarget && onClose()}
    >
      <div className="my-auto w-full max-w-2xl rounded-3xl border border-white/12 bg-[#12161f] p-6 shadow-2xl animate-pop-in">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h2 className="text-xl font-black text-white">Как играть в Word Fight</h2>
            <p className="text-xs text-zinc-400">
              Соревновательная 1v1 дуэль на скорость и словарный запас английского языка
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Закрыть"
            className="rounded-xl px-3 py-1.5 text-sm font-bold text-zinc-400 hover:bg-white/10 hover:text-white cursor-pointer"
          >
            ✕
          </button>
        </div>

        <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="rounded-2xl border border-white/8 bg-[#0b0d12] p-4">
            <div className="text-xs font-black uppercase tracking-wider text-[#ff5500]">
              1. Длина и условие раунда
            </div>
            <p className="mt-1.5 text-xs leading-relaxed text-zinc-300">
              Стандартный матч стартует с <strong>3 букв</strong> и растёт на +1 каждый раунд
              (<code className="text-white">3 → 4 → 5 → ...</code>). В каждом раунде добавляется
              случайное условие (например, <em>начинается на «M»</em>, <em>содержит «R»</em> или{' '}
              <em>без буквы «E»</em>), чтобы побеждал словарный запас, а не заученный список.
            </p>
          </div>

          <div className="rounded-2xl border border-white/8 bg-[#0b0d12] p-4">
            <div className="text-xs font-black uppercase tracking-wider text-emerald-400">
              2. Очки и жизни (HP)
            </div>
            <p className="mt-1.5 text-xs leading-relaxed text-zinc-300">
              На каждый раунд даётся <strong>15 секунд</strong>. Кто первым отправил валидное слово —
              получает <strong>+1 очко</strong>. Второй игрок должен успеть ввести другое слово до конца
              таймера, иначе теряет <strong>1 HP</strong> (из 3). Победа — при <strong>10 очках</strong>{' '}
              или когда у соперника заканчиваются жизни (<strong>KO по HP</strong>).
            </p>
          </div>

          <div className="rounded-2xl border border-white/8 bg-[#0b0d12] p-4">
            <div className="text-xs font-black uppercase tracking-wider text-amber-400">
              3. Честная игра и Sudden Death
            </div>
            <p className="mt-1.5 text-xs leading-relaxed text-zinc-300">
              Повторять уже сыгранные в матче слова нельзя. Запрещено наращивать окончания{' '}
              <code className="text-white">-s, -es, -ed, -ing</code> к своим прошлым словам. После
              потолка длины (16 букв в Common) включается <strong>Sudden Death</strong>: случайная
              длина 8–15 букв и 8 секунд на ответ.
            </p>
          </div>

          <div className="rounded-2xl border border-white/8 bg-[#0b0d12] p-4">
            <div className="text-xs font-black uppercase tracking-wider text-sky-400">
              4. Рейтинг Elo (Levels 1–10)
            </div>
            <p className="mt-1.5 text-xs leading-relaxed text-zinc-300">
              Вы стартуете с <strong>1000 Elo (Level 3)</strong>. Первые 5 рейтинговых матчей —{' '}
              <strong>калибровка</strong> (ускоренный расчёт, K=90). База при равных соперниках — ±30
              Elo, а уверенный отрыв по счёту или HP усиливает награду до ×1.40. После матча кликайте
              по словам для перевода и сохранения в личный словарь!
            </p>
          </div>
        </div>

        <div className="mt-5 flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl bg-gradient-to-r from-[#ff5500] to-[#ff7b00] px-6 py-2.5 text-sm font-black uppercase tracking-wider text-white hover:brightness-110 cursor-pointer"
          >
            Понятно, погнали!
          </button>
        </div>
      </div>
    </div>
  );
}
