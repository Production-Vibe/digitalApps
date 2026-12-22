# Архитектура «ЦифровойНаряд»

Статус: справочная спецификация (уточняется при изменении структуры
сервера/схемы). Источник правды: `server/src/**`, `server/prisma/schema.prisma`.

## Цель системы

Заменить бумажные наряды цифровым потоком производства подъёмных агрегатов (ПА):

`планирование запусков` → `выдача нарядов нач. смены` → `выполнение оператором` →
`контроль ОТК` — до полной готовности партии.

## Стек

```
Excel (VBA)  →  Node.js (Express + EJS + Prisma)  →  PostgreSQL
```

- Номенклатура загружается из Excel (VBA) через REST `/api/vba/ingest`
  (`uploadCatalog`) в таблицу `Catalog`; полный импорт файла — скриптом
  `server/scripts/import-excel.ts` (`npm run import:excel`, атомарная замена +
  удаление orphan-ссылок на старые коды).
- PostgreSQL — единственное хранилище (15 таблиц-моделей).
- Node.js — серверная логика + веб-интерфейсы ролей (EJS-страницы, JWT-авторизация).

## Модель данных

Канон — `server/prisma/schema.prisma` (15 моделей):

| Модель | Назначение | Заполняется |
|---|---|---|
| `Catalog` | Полная номенклатура (2208 позиций из Excel) | импорт-скрипт / VBA / seed / UI (master, admin) |
| `Launches` | Запуски на конкретные ПА | master (`POST /api/launches`) |
| `WorkOrders` | Цифровые наряды операторов (канон наряда) | shift (`POST /api/work-orders/issue`) |
| `Transitions` | Технологические переходы наряда (FK по `orderNumber`) | оператор / VBA |
| `ClosedOrders` | Итоги закрытых нарядов | ОТК (`POST /api/otk/close`) |
| `Shifts` | Смены операторов и их станки | оператор (`open`/`close`) |
| `PrintQueue` | Очередь печати документов | shift (при выдаче наряда) |
| `Employees` | login, bcrypt-password, fullName, role, `isActive` (деактивация) | seed / регистрация / администрирование (`admin`) |
| `Equipment` | Справочник станков | seed / администрирование |
| `Queue` | Очередь назначений операторам | зарезервирована (не питается routes) |
| `Notification` | Уведомления ролей (бейдж/тост внутри приложения) | хуки событий (`lib/notify.ts`) |
| `PushSubscription` | Web Push-подписки (login, endpoint, VAPID-keys) | `POST /api/push/subscribe` (`public/push-init.js`) |
| `DictionaryValue` | Словари полей каталога (ADR-009) | сид / `dict:migrate` / master quick-add / импорт |
| `ProductDoc` | Документы изделия (тип, файл, путь-источник, статус); уникален по `(type, file, path)` | `npm run docs:import` (`scripts/import-product-docs.ts`, флаг `--dry`) |
| `ProductDocLink` | Связь документ↔позиция каталога; одна деталь в нескольких сборках ⇒ много связей | там же |

## REST-модули

Все API-модули — в `server/src/routes/*.ts`, подключены в `server/src/app.ts`:

| Модуль | Префикс | Публичные методы |
|---|---|---|
| `auth.routes.ts` | `/api` | `login`, **`register`** (самозапись operator), `refresh`, `session`, `logout`, `me` |
| `page.routes.ts` | `/` | `GET /login`, `/master`, `/shift`, `/operator`, `/otk`, `/admin` (EJS) |
| `catalog.routes.ts` | `/api/catalog` | `GET /`, `GET /:code`, `GET /tree/units` (вложенное дерево номенклатуры), `POST /next-code` (автокод), `POST /` (валидация словарей + материализация), `PUT /:code`, `DELETE /:code` (каскад `ProductDocLink`), `DELETE /prefix/:prefix` (удаление группы по коду одним действием; каскад `ProductDocLink`, 409 по боевым ссылкам) |
| `equipment.routes.ts` | `/api/equipment` | `GET /`, `POST /`, `DELETE /:id` |
| `product-docs.routes.ts` | `/api/product-docs` | `GET /` (документы позиции по `partCode`, сгруппированы по типу + все позиции документа), `GET /counts` (счётчики по кодам для дерева) |
| `launches.routes.ts` | `/api/launches` | `GET /`, `GET /pa/occupied`, `POST /`, `PUT /:id`, `DELETE /:id` |
| `workorders.routes.ts` | `/api/work-orders` | `GET /`, `POST /issue`, `GET /my/list`, `GET /my/closed`, `PUT /:number/status` |
| `shifts.routes.ts` | `/api/shifts` | `GET /active-operators`, `GET /my`, `POST /open`, `POST /close/:id` |
| `transitions.routes.ts` | `/api/transitions` | `GET /`, `POST /`, `POST /complete`, `POST /check` |
| `otk.routes.ts` | `/api/otk` | `GET /queue`, `GET /naryad/:number`, `POST /close`, `POST /rework`, `GET /closing-info/:number` |
| `employees.routes.ts` | `/api/employees` | `GET /` (только активные `isActive=true`) |
| `admin.routes.ts` | `/api/admin` | `GET/POST /employees`, `PUT/PATCH /employees/:login` (`requireAuth('admin')`) |
| `analytics.routes.ts` | `/api/analytics` | `GET /dashboard` (master; сводка + номенклатура с метриками + отчёты за период) |
| `notifications.routes.ts` | `/api/notifications` | `GET /my`, `POST /:id/read`, `POST /read-all` |
| `dictionaries.routes.ts` | `/api/dictionaries` | `GET /:type`, `POST /:type` (quick-add), `PUT /:type/:id`, `POST /:type/:id/deactivate` |
| `push.routes.ts` | `/api/push` | `GET /vapid-key`, `POST /subscribe`, `POST /unsubscribe` |
| `vba.routes.ts` | `/api/vba` | `POST /ingest` (X-VBA-Secret) |

## Точки входа и авторизация

- `GET /login` — страница входа и **регистрации** (EJS). `POST /api/login` —
  bcrypt-сверка по `Employees`, выдаёт `accessToken` (12ч, в памяти JS) + кука
  `nd_refresh` (refreshToken 7д, `httpOnly` + `SameSite=Strict`, `Secure` при
  `COOKIE_SECURE=true`; при «Запомнить меня» maxAge 7д, иначе session-кука) +
  `user`. **`POST /api/register`** — самозапись **только оператором** (роль
  фиксирует сервер), после создания — авто-вход тем же механизмом. Общий
  помощник `startSession` в `auth.routes.ts`. `GET /api/session` —
  восстановление сессии по refresh-куке; деактивированные (`isActive=false`)
  не проходят вход/сессию.
- **Роли:** `admin` — superuser (проходит любой `requireAuth(...roles)` и
  открывает все страницы; домашняя — `/admin`); `master/shift/operator/otk`
  создаются администратором в UI `/admin` (роль `admin` в форме создания
  недоступна). Страницы `/master|/shift|/operator|/otk|/admin` рендерятся
  сервером (EJS), фактический доступ — на клиенте: `initSession()`
  (`public/api.js`) сверится с `/api/session`, редирект на `/login` при
  отсутствии сессии; guard ролей принимает `admin`. Данные — только через
  авторизованные API (`requireAuth(...roles)`).
- JWT-содержимое: `{ login, fullName, role }`; refresh — `{ login, persist }`.
  Роль в подписанном токене — спуфинг через URL невозможен.
- Защита входа: `express-rate-limit` (120 запросов/15 мин на `/login`+`/refresh`),
  in-memory блокировка логина (5 неудач → 15 мин; `lib/login-throttle.ts`),
  helmet (CSP выключен), `x-powered-by` скрыт.
- VBA: `POST /api/vba/ingest` с `X-VBA-Secret`.

## Жизненный цикл работы (end-to-end)

1. **Загрузка номенклатуры:** Excel (VBA) → `uploadCatalog` → `Catalog`; полный
   импорт — `npm run import:excel` (`server/scripts/import-excel.ts`), каталог
   заменяется атомарно, orphan-ссылки (запуски/наряды на удалённые коды) чистятся.
2. **Планирование запусков:** master → `POST /api/launches` (код детали, кол-во,
   № ПА, тип) → `Launches` со статусом `to_launch`.
3. **Выдача нарядов:** shift выдаёт наряд (оператор → станок → количество) →
   `POST /api/work-orders/issue` → `WorkOrders` (`created`) + `PrintQueue`.
   Полная выдача переводит запуск в `issued`.
4. **Выполнение:** оператор активирует смену (`POST /api/shifts/open`, станок),
   принимает наряд в работу (`in_progress`), отмечает тех. переходы
   (`POST /api/transitions`). Все переходы выполнены → `waiting_otk`.
5. **Контроль ОТК:** ОТК проверяет переходы (`POST /api/transitions/check`,
   `accepted`/`defect`), закрывает наряд (`POST /api/otk/close`) → `closed` +
   итоги в `ClosedOrders`. Возврат на доработку (`POST /api/otk/rework`) →

6. `rework` → оператору, правит, снова `waiting_otk` → `closed`.
7. **Печать (VBA-этап):** при выдаче создаётся job в `PrintQueue`; печать
   комплекта приложений — VBA-слушателем.

## Общая схема

Обзорная визуализация: поток ролей end-to-end и связи 15 моделей данных.
Источники правды — раздел «Жизненный цикл работы» + `server/src/lib/naryad-status.ts`
(статусы) и `server/prisma/schema.prisma` (FK-связи).

### Поток ролей

```mermaid
flowchart TD
  master["master<br/>планирование запусков"] -->|"POST /api/launches"| launch["Launches<br/>to_launch → issued"]
  launch --> shift["shift<br/>выдача нарядов"]
  shift -->|"POST /api/work-orders/issue"| wo["WorkOrders<br/>created"]
  wo --> operator["operator<br/>выполнение, техпереходы"]
  operator -->|"POST /api/transitions<br/>in_progress → completed"| tr["Transitions"]
  tr -->|"все переходы выполнены<br/>→ waiting_otk"| otk["otk<br/>приёмка / закрытие"]
  otk -->|"POST /api/otk/close<br/>closed"| co["ClosedOrders"]
  otk -->|"POST /api/otk/rework<br/>rework"| operator
```

### ER-диаграмма (15 моделей Prisma)

Все FK-связи — по `server/prisma/schema.prisma`. Модели без FK
(`Shifts`, `Employees`, `Notification`, `Equipment`, `PushSubscription`,
`DictionaryValue`) показаны без отношений; `Launches.relatedLaunchId` —
rework-связь запуска с самим собой (`"LaunchRework"`).

```mermaid
erDiagram
  direction TB;
  Catalog {
    string code PK
  }
  Launches {
    string id PK
    string partCode FK
  }
  WorkOrders {
    string number PK
    string partCode FK
    string launchId FK
  }
  Transitions {
    string id PK
    string orderNumber FK
  }
  ClosedOrders {
    string id PK
    string orderNumber FK
  }
  Shifts {
    string id PK
  }
  PrintQueue {
    datetime id PK
    string orderNumber FK
    string partCode FK
  }
  Employees {
    string login PK
  }
  Notification {
    string id PK
  }
  Equipment {
    int id PK
  }
  Queue {
    int id PK
    string code FK
  }
  PushSubscription {
    string id PK
  }
  DictionaryValue {
    int id PK
  }
  ProductDoc {
    string id PK
  }
  ProductDocLink {
    string docId PK,FK
    string partCode PK,FK
  }
  Catalog ||--o{ Launches : "partCode"
  Launches |o--o{ Launches : "relatedLaunchId (rework)"
  Catalog ||--o{ WorkOrders : "partCode"
  Launches |o--o{ WorkOrders : "launchId"
  WorkOrders ||--o{ Transitions : "orderNumber"
  WorkOrders ||--o{ ClosedOrders : "orderNumber"
  WorkOrders ||--o| PrintQueue : "orderNumber"
  Catalog ||--o{ PrintQueue : "partCode"
  Catalog ||--o{ Queue : "code"
  ProductDoc ||--o{ ProductDocLink : "docId"
  Catalog ||--o{ ProductDocLink : "partCode"
```

## Docker-контуры

Единственный контур разработки — Docker (`server/docker-compose.yml`):

- сервис `db` — `postgres:16-alpine`; хост-порт **`5434:5432`** (БД `digital_narad`).
- сервис `app` — сборка `server/Dockerfile` (builder: `prisma generate` + `tsc`;
  runtime: node + `dist`), старт `prisma migrate deploy && node dist/app.js`.
  К БД ходит внутри Docker-сети на `db:5432` — смена хост-порта на приложение
  не влияет.
- Секреты — `server/.env` (не в git; шаблон `server/.env.example`).

Запуск: `docker compose up --build` (контейнеры `db` + `app`). Локальный
Windows PostgreSQL (`MOSD` на порту 5432) более не используется — контур
разработки только один, Docker.

## Технические конвенции

- Один Express-процесс, доменное разбиение на routes.
- Защита входа — **per-instance** (состояние в памяти процесса):
  `express-rate-limit` + `login-throttle`; при рестарте/кластеризации счётчики
  обнуляются (при масштабировании — вынести в shared-store, напр. Redis).
- Валидация/инварианты: OТК-закрытие требует проверенные переходы (кроме
  `rework`-direct-close), `accepted+defect ≤ qty`, запуск меняется только из
  `to_launch`, смена не открывается на занятый станок.
- Числа: единое «умное» округление `roundSmart(n)` (`server/src/lib/round.ts` +
  JS-зеркало в `server/src/public/ui.js`) — `|x| ≥ 0.01` → максимум 2 знака,
  `0 < |x| < 0.01` → до 1 значащей цифры, `0 → 0`, хвостовые нули в отображении
  убираются. Применяется на записи в БД, в агрегатах аналитики и во всех
  интерполяциях UI (`fmtNum`/`roundSmart`).
- ID: `Н-yyMMdd-HHmmss` (наряд), `ЗП-…` (запуск), `СМ-…` (смена); переходы —
  `005, 010, 015…` (`server/src/lib/id.ts`). Метка времени — секундная, поэтому
  при создании нескольких сущностей в одну секунду к ID добавляется суффикс
  `-N` (`Н-260917-072540`, `Н-260917-072540-2`, …) — уникальность PK сохраняется,
  обычный формат не меняется.
- Коды номенклатуры: разделители `.` и `/` (`21.1/9`, `1.1.1`) считаются
  взаимозаменяемыми по сегментам; дерево строится нормализованным ключом
  (`splitCode` в `catalog-tree.ts`), исходный код позиции сохраняется в `byNorm`.
- Автокод номенклатуры (ADR-009): код новой позиции формирует сервер
  (`lib/codes.ts`) — `max(прямые дети)+1`, top `max+1` (22→23); разделитель
  `/`; удалённые номера не переиспользуются. Ручной ввод/смена кода — только
  admin; master обязан слать код из `POST /api/catalog/next-code`. Отсутствующие
  строки-контейнеры по пути создаются автоматически («материализация»,
  `materialized`/`wouldMaterialize`). 5 полей каталога (`blankType/material/
  materialGrade/blankSize/priority`) валидируются словарём `DictionaryValue`
  (без FK): в UI — строго (`toCanonical` → 400), в импорте VBA/Excel — лояльно
  (`resolveOrCreate`, авто-добавление значений).
- Удаление номенклатуры (master/admin): `DELETE /:code` и `DELETE /prefix/:prefix`
  (группа по префиксу кода) блокируются только боевыми ссылками
  (`Launches/WorkOrders/PrintQueue/Queue` → 409 с `refs`); `ProductDocLink`
  снимается каскадно в одной транзакции (связи документов не считаются боевыми
  данными), `ProductDoc` не удаляются. Повторное удаление идемпотентно (204).
  В дереве у контейнера — кнопка «Удалить всю группу» (с подтверждением), у
  виртуальных узлов правка скрыта.
- Статусы — единые константы `server/src/lib/naryad-status.ts` (+ по enum в
  Prisma-схеме).
- Дата в UI: `dd.MM.yyyy HH:mm` (`fmtDate` в `api.js`).
- Web Push: PWA (`manifest.webmanifest` + `public/sw.js`) подключён на всех
  страницах; VAPID-ключи из `server/.env` (`npm run push:keys`); доставка через
  `lib/push.ts` — если ключи не заданы, приложение работает без push.

## См. также

- `roles.md` — роли, интерфейсы, роутинг.
- `data-model.md` — структура записей моделей Prisma.
- `server/docs/vba-integration.md` — VBA REST-интеграция.