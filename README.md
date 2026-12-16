# Word Fight — 1v1 Competitive English Word Arena

Соревновательная веб-игра 1v1 на словарный запас и скорость ввода английских слов (`1 → 2 → 3 → ... → N` букв → Sudden Death), рейтинговая система в стиле Faceit (Levels 1–10, динамический Elo с учётом отрыва), тренировочный бот уровней 1–10, приватные комнаты по инвайт-ссылке и Post-Match Review.

## Структура проекта

- `packages/shared` — общие типы, правила дивизионов (`Common` / `All-Include`), расчёт Elo (`calculateMatchElo`), шкала уровней 1–10 и контракт WebSocket/REST.
- `apps/server` — Fastify + Socket.IO сервер:
  - `scripts/build-dictionaries.ts` — скачивание и сборка словарей `common.txt` (20 000 частых слов) и `all_include.txt` (~281 600 слов) из открытых источников.
  - `src/dictionary/` — загрузка словарей в RAM (`Set` O(1) + частотные корзины для бота) и прокси определений/транскрипции (`dictionaryapi.dev`).
  - `src/game/` — движок матча (`Match.ts`), валидатор и запрет наращивания окончаний (`rules.ts`), античит таймингов и rate-limiter (`anticheat.ts`), серверный бот 1–10 (`bot.ts`), Elo-матчмейкер (`Matchmaker.ts`), менеджер матчей и приватных комнат (`MatchManager.ts`).
  - `src/store/Store.ts` — интерфейс хранилища (MVP: `JsonStore` в `data/db.json`, с готовой схемой PostgreSQL в `db/schema.sql`).
- `apps/web` — Next.js (App Router) + Tailwind CSS + Zustand + Socket.IO Client:
  - `/` — Лобби (переключатель `Common`/`All-Include` с Faceit-значками, `Play Ranked`, `Train vs Bot` 1–10, `Play with Friend`, «Топ-5 дня» и последние 3 матча).
  - `/play` — Арена матча (таймер, ячейки букв, античит ввода, индикатор печати соперника, лента слов, звуковые эффекты Web Audio) и экран Post-Match Review (анимация Elo с расшифровкой, разбор слов с транскрипцией и добавлением в список повторения).
  - `/room/[code]` — вход в приватную комнату по инвайт-ссылке.
  - `/leaderboard` — лидерборды по дивизионам.
  - `/profile` и `/profile/[id]` — профиль игрока (график Elo, статистика, личный список слов для повторения, история матчей).

## Запуск

```bash
# 1. Установка зависимостей
npm install

# 2. Сборка словарей (уже собраны в apps/server/data/)
npm run dict

# 3. Запуск (сервер :4000, Next.js :3001 и единый gateway :3000 для ПК и Wi-Fi)
npm run dev
# или production-сборка:
npm run build
npm start

# 4. Публичная HTTPS-ссылка для телефонов из любой сети (Cloudflare Quick Tunnel)
npm run tunnel
```

## Тесты и сборка

```bash
npm test        # 50 юнит- и интеграционных тестов (Elo, правила, античит, матч, бот, Socket.IO + HTTP)
npm run typecheck
npm run build
```
