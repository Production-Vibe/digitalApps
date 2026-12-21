# Спецификация: один Docker-контур, одна БД (без MOSD)

## Цель

Устранить двойной контур БД (локальный `MOSD` на порту 5432 + Docker `digital_narad` на 5434). Оставить только Docker-контур: приложение + PostgreSQL в контейнерах, единственная точка тестирования — `http://localhost:3000`.

## Целевая схема

```
пользователь (Windows)
    │ localhost:3000  →  приложение (контейнер app, Express+EJS+Prisma)
    ▼
┌─────────────┐      compose-сеть      ┌─────────────┐
│   app       │───────── db:5432 ─────▶│     db      │
│ Express+EJS │  БД: digital_narad     │ postgres:16 │
│  port 3000  │◀────── 5434:5432 ──────│ том pgdata  │
└─────────────┘                        └─────────────┘
    ▲ localhost:5434 (опц. просмотр БД из хоста)
```

## Файлы и изменения

| Файл | Изменение |
|---|---|
| `server/.gitignore` (или корневой `.gitignore`) | Добавить `server/.env` — секреты не в git |
| `server/.env` | Убрать из git-индекса (`git rm --cached`). Содержимое оставить для локальной работы |
| `server/.env.example` | Оставить только Docker-переменные (`POSTGRES_USER/PASSWORD/DB`, `JWT_SECRET`, `VBA_SECRET`, `APP_URL`, VAPID, `COOKIE_SECURE`, `TRUST_PROXY`). Убрать блок dev/MOSD |
| `server/docker-compose.yml` | Оставить без изменений — уже один контур `db`+`app`. Сервис `app` внутри compose ходит в БД по `db:5432`, наружу `3000:3000` и `5434:5432` |
| `server/package.json` | Скрипт `dev` (tsx на хосте) оставить, но в документации пометить как нерекомендуемый (разработка только через Docker) |
| `docs/reports/STATUS.md` | Обновить: один контур, адрес тестирования `localhost:3000`, убрать MOSD как активный |
| `docs/specs/architecture.md` | Убрать раздел «Два контура», оставить только Docker |

## Что НЕ меняем в этом этапе

- Миграции `server/prisma/migrations/*` — только через `prisma migrate dev`
- Секреты не хардкодим в код (уже в `.env`)
- GAS/legacy-ветка `google-apps` — не трогаем
- Локальный MOSD (Windows PG на 5432) — исключён из контура разработки; удаляется пользователем вручную с ПК (агент не может физически удалить стороннюю установку PostgreSQL). Контур разработки — только Docker.

## Definition of Done

1. `cd server && npm run build` — tsc exit 0
2. `npm run check` — `node --check dist/app.js` exit 0
3. `docker compose up --build` — поднимает db + app
4. `GET http://localhost:3000/health` → `{status:'ok', db:'connected'}`
5. Прогон E2E (Playwright) против `localhost:3000` — все role-тесты PASS
6. `git status --short` — чисто, `server/.env` не отслеживается

## Связанные документы

- `docs/specs/architecture.md` — общая архитектура (обновить раздел Docker)
- `docs/reports/STATUS.md` — живое состояние (обновить после завершения)
- `instructions/safety.md` — секреты не в git, деплой через Docker
- `instructions/verification.md` — build + check перед деплоем
