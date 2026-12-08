# Imbir Keeper

Корпоративный мессенджер с задачами: чаты отделов, лента обновлений Daily, задачи с исполнителями и календарём, уведомления, профиль. Вёрстка по видео-референсу, работает как мобильное приложение (iOS-навигация, шторки, свайпы) и как настольное ПО (боковая панель, разделённые панели, Ctrl+K).

Работает с настоящим API ([crm-imbir-back](https://github.com/labyvaby/crm-imbir-back), модуль Keeper) или на мок-сервере в браузере (данные в `localStorage`). Публичное демо — всегда мок.

Демо: https://seitek2002.github.io/imbir-crm/

## Запуск

```bash
npm install
npm run dev        # http://localhost:5180
```

Вход: любой демо-сотрудник, пароль `123456` (по умолчанию подставлен `aiperi@imbir.example`).

### С настоящим бэкендом

```bash
cp .env.example .env.development.local   # и поставьте VITE_API_MODE=api
npm run dev                              # строго на порту 5180 — он разрешён в CORS
```

`VITE_API_MODE=demo` возвращает мок — показать приложение без сервера. После смены режима перезапустите `npm run dev`.

Учётные записи стенда выдаёт владелец бэкенда. Адрес API кладите только в `.env.development.local`: `.env` и `.env.local` читает и сборка, и демо на GitHub Pages ушло бы с мока.

| Скрипт | Что делает |
| --- | --- |
| `npm run build` | проверка типов + сборка |
| `npm run lint` | ESLint |
| `npm run lint:fsd` | steiger — проверка правил FSD |
| `npm run format` | Prettier |

Pre-commit (husky + lint-staged) форматирует изменённые файлы.

## Публикация демо

```bash
npm run deploy
```

Команда собирает сайт и пушит его в ветку `gh-pages` этого репозитория, откуда его отдаёт GitHub Pages.

Всё, что попадает в сборку, видно всем, включая демо-данные из `src/shared/api/mock/seed.ts`. Не кладите туда настоящие имена, переписку, ключи и пароли.

## Стек

React 19 + TypeScript, Vite, Tailwind CSS v4, zustand (клиентское состояние), TanStack Query (серверное), react-router.

## Архитектура — Feature-Sliced Design

```
src/
  app/        точка входа, роутинг, переходы между экранами, глобальные стили
  pages/      экраны (страница + её собственные части)
  widgets/    app-shell: таб-бар, боковая панель, раскладка «список + детали»
  features/   действия, нужные в нескольких местах: фильтры и форма задач,
              поиск/палитра, настройки, блокировка, realtime-мост
  entities/   chat, message, task, user, notification, session — запросы и UI сущностей
  shared/     api (клиент + мок-сервер), ui-кит, lib (i18n, форматирование, хуки), model, config
```

## Мок-бэкенд

`src/shared/api/mock` — «сервер» с REST-маршрутами (`/chats`, `/tasks`, `/me`, …), задержкой сети, кодами ошибок и событиями «websocket» (`realtime.ts`). Коллеги «живые»: отвечают в личке, читают сообщения, иногда пишут сами и двигают задачи.

Контракт API — `src/shared/api/types.ts`. Транспорт (`src/shared/api/client.ts`) выбирается по `VITE_API_URL`: `fetch` к API или мок, который грузится отдельным чанком только в мок-режиме. События приходят через WebSocket (`src/shared/api/socket.ts`) или от мока в один и тот же `realtime`-хаб, их принимает `src/features/realtime-bridge`.

Сбросить демо-данные (только мок): Профиль → О приложении → «Сбросить демо-данные».

## Бренд

Название, компания и домен почты — в `src/shared/config/brand.ts`.
