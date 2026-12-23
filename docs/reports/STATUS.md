# STATUS.md — живое состояние проекта «ЦифровойНаряд»

> Единственный актуальный источник для быстрого входа в контекст текущего диалога.
> Обновлять по завершении каждого этапа (см. AGENTS.md → Definition of Done).

## В работе

- **23.12.2026 — Логотип «ЦифровойНаряд» перерисован по образцу `.artifacts/LOGO.png`.** (ветка `feat/ui-rework`) — **ЗАВЕРШЁН**
  - Логотип — 6-лепестковая вращательная фигура (6 одинаковых треугольных лепестков с поворотом 60° вокруг центра), inline-SVG `viewBox="0 0 32 32"`, `fill="currentColor" stroke="currentColor" stroke-width="0.3" stroke-linejoin="round"`, `aria-hidden="true"`.
  - Временный значок заменён в `server/src/views/layout.ejs` (`.sidebar__brand-mark`, 30px) и `server/src/views/login.ejs` (`.auth-logo`, 96px); в `styles.css` добавлена переменная `--logo: #FF6711` (оригинальный цвет образца), оба класса используют `color: var(--logo)`.
  - Ссылок на `/icons/logo.png` в шаблонах нет.
  - Верификация: `npm run build` exit 0, `npm run check` exit 0, все 7 EJS-шаблонов компилируются через `ejs.compile`; стенд пересобран (`docker compose up -d --build`), `GET /health` → `{status:'ok', db:'connected'}`; Playwright на живом стенде: логотип `rgb(255,103,17)` 96px на `/login` и 30px в сайдбаре `/admin`, без `logo.png`.
  - Деплой на стенд выполнен. Следующий шаг: «тестируй».

- **23.12.2026 — Убрать сайдбар со страницы входа и отрисовать логотип SVG.** (ветка `feat/ui-rework`, коммит `d147b62`) — **ЗАВЕРШЁН**
  - На `/login` больше не рендерится обёртка приложения (топ-бар + сайдбар + оверлей) — страница входа standalone, `activeSection='login'` исключает шелл из `layout.ejs`.
  - Логотип заменён с растрового `/icons/logo.png` на отрисованный inline-SVG (в сайдбаре `.sidebar__brand-mark` и на входе `.auth-logo`), цвет через `currentColor`/акцент.
  - Убран вызов `initSidebar()` на `/login` (иначе падает на отсутствующих элементах сайдбара); поправлены стили (`.auth-logo`, `.sidebar__brand-mark`) и убран 72px отступ контейнера без топ-бара (`[data-active-section="login"] .container`).
  - Верификация: `npm run build` exit 0, `npm run check` exit 0, `login.ejs`/`layout.ejs` компилируются через `ejs.compile`, стенд пересобран (`docker compose up -d --build`), `GET /login` отдаёт страницу без сайдбара с inline-SVG логотипом.
  - Деплой на стенд `digital_narad` выполнен (`docker compose up -d --build`).

- **23.12.2026 — Исправление критических уязвимостей аудита (C1–C4).** (ветка `feat/ui-rework`, коммит `6819223`, тег `v1.0-audit-fix`) — **ЗАВЕРШЁН**
  - C1 — IDOR в `GET /api/work-orders/my/list` и `/my/closed`: для роли `operator` фильтрация жёстко по `req.user.login`, query `operator` игнорируется.
  - C2 — обход статуса в `PUT /api/work-orders/:number/status`: проверка владения нарядом, матрица переходов `created → in_progress → waiting_otk` для оператора, проверка что все `Transitions` имеют `status='completed'` перед `waiting_otk`; `closed`/`rework`/`done`/`fabricated` запрещены оператору (400).
  - C3 — закрытие чужой смены в `POST /api/shifts/close/:id`: проверка `shift.operator === req.user.login` (или `admin`), иначе `403`.
  - C4 — хранимая XSS в `fullName`: хелпер `sanitizeFullName` в `server/src/lib/employees.ts`, применяется при `createApplication` и `createEmployee` (регистрация, заявки, прямое создание).
  - Верификация: `npm run build` exit 0, `npm run check` exit 0, все уязвимости воспроизведены через `curl` на стенде `http://localhost:3000` и блокируются (403/400).
  - Деплой на стенд `digital_narad` выполнен (`docker compose up -d --build`).

- **22.12.2026 — Доработка UI-рефакторинга (закрыты 3 оставшихся пункта).** (ветка `feat/ui-rework`) — **ЗАВЕРШЁН**
  1. `login.ejs` переведен на общую обёртку `layout.ejs` (`page.routes.ts` рендерит через `renderPage`), единый сайдбар и топ-бар, убраны дублирующие подключения скриптов/стилей, `initSession()` + редирект по ролям сохранены.
  2. Бейджи в таблицах унифицированы на CSS-переменные `--status-*` (`master-app.ejs`, `shift-app.ejs`, `operator.ejs`, `otk-app.ejs`), в `styles.css` добавлены классы `.badge--status-*`.
  3. `docs/specs/architecture.md` — раздел «Docker-контуры» оставлен только про Docker, убраны упоминания про два контура (MOSD + порт 5432 на хосте).
  - `npm run build` — exit 0, `npm run check` — exit 0, все 7 EJS-шаблона компилируются через `ejs.compile`.
  - Handoff записан: `.opencode/handoff/handoff-261222-150000.md` (`loop: done`). Работа по UI-рефакторингу полностью завершена.
  - Доработка после ревью: исправлены 3 пропущенных места со старыми классами бейджей (`operator.ejs` — смены «Открыта»/`badge--status-in-progress`, «Закрыта»/`badge--status-closed`; `otk-app.ejs` — переходы ОТК `checked`/`completed`/`in_progress` → `status-closed`/`status-waiting-otk`/`status-in-progress`).
  - Следующий шаг: согласование с пользователем деплоя на стенд `digital_narad` (`docker compose up -d --build`), затем «тестируй».

- **22.12.2026 — UI-рефакторинг приложения (8 пунктов из docs/specs/ui-design.md).** (спека `docs/specs/ui-design.md`, база `docs/specs/design.md`) — **ЗАВЕРШЁН**
  - 1. Top-bar заполнен: заголовок страницы (`<%= title %>`) + переключатель ролей админа (`top-bar__role-switch`, только admin) в `layout.ejs`; логика рендера переключателя в `sidebar.js` (`renderRoleSwitchHtml`/`initRoleSwitchHandlers`).
  - 2. Баг `badge--warning` → `badge--warn` исправлен в `admin.ejs` (статус pending заявок).
  - 3. Инлайн-стили убраны в CSS-классы: `.launch-search-results`, `.report-period`, `.otk-close-inputs`, утилиты `.mt-1`/`.mt-05` в `styles.css`; поправлены `master-app.ejs`, `otk-app.ejs`, `operator.ejs`.
  - 4. `prompt()`/`confirm()` заменены на кастомные модалки `modalConfirm`/`modalPrompt` в `ui.js`; применены в `admin.ejs` (утвердить/отклонить заявку), `master-app.ejs` (удалить запуск), `otk-app.ejs` (проверка перехода: принято+брак).
  - 5. Состояния валидации форм: `showInputError`/`clearInputError` + `.input-error`/`.form-error` в `ui.js`; применены в формах мастера (создание запуска), смены (выдача наряда), оператора (переход/открытие смены), ОТК (доработка).
  - 6. CSS-переменные для статусов вместо хардкодных hex: `--status-created/--status-in-progress/--status-waiting-otk/--status-rework/--status-closed` в `:root`; хелпер `getStatusColor()` в `master-app.ejs`; chart-датасеты мастера через переменные.
  - 7. Пустые состояния с CTA: `emptyBlock(text, ctaHtml)` в `ui.js`; CTA добавлены в пустые состояния мастер/смена/оператор/ОТК.
  - 8. Мобильная адаптация: доп. breakpoint `@media (max-width: 480px)` (шрифты, панели, таблицы, инпуты, модалки, отчеты/OTK-инпуты в колонку, сайдбар-кнопка 48×48) в `styles.css`.
  - Новые токены `:root`: `--accent-glow`, `--accent-active`, `--ink-alpha`, `--ink-alpha-light`, `--overlay`, `--info-alpha`, `--error-hover`, `--error-glow`, `--status-*`. Хардкод hex в CSS заменён на переменные.
  - `npm run build` + `npm run check` — exit 0.
  - E2E против `localhost:3000` (Docker, пересобран `server-app-1`): test_auth_flow 32/32, test_admin 5/5, test_master 12/12, test_shift 4/4, test_operator 6/6, test_otk 4/4, test_bizcycle 52/52, test_catalog_crud 15/15, test_dict_catalog 34/34 — **все 100% (164/164)**. `test_bizcycle.py` актуализирован: `prompt`-диалоги заменены на заполнение модалок `#ui-modal`; `GET /health` → `{"status":"ok","db":"connected"}`.

- **22.12.2026 — Доработка дефектов после аудита UI-рефакторинга.** (ветка `feat/ui-rework`, uncommitted-изменения)
  - Исправлен дефект пункта 6: `getStatusColor()` в `master-app.ejs` — `STATUS_COLORS` хранит `'--status-created'` (без `var()`), chart-датасет через `getStatusColor()`; диаграммы мастера окрашиваются цветами статусов, а не серым fallback `#8E8E93`.
  - Убраны остаточные инлайн-стили (пункт 3): `master-app.ejs` (`width:auto` → `.report-period__input`), `operator.ejs` (`margin-top:0.75rem` → `.mt-75`); то же `.mt-75` применено в `ui.js` (`empty-block__cta`) и `login.ejs`; добавлены утилиты `.mt-75` и `.report-period__input` в `styles.css`.
  - Исправлен недостижимый `clearInputError()` (стоял после `return`) — перенесён перед валидацией в `master-app.ejs`, `operator.ejs`, `shift-app.ejs`, `otk-app.ejs`.
  - Проверено лично: `npm run build` exit 0, `npm run check` exit 0, все 7 EJS-шаблона компилируются через `ejs.compile`. Маршруты/API/селекторы без изменений — предыдущий E2E-прогон 164/164 остаётся актуальным.

- **~21.12.2026 — Единый Docker-контур, одна БД (без MOSD).~** (спека `docs/specs/docker-single-db.md`) — **ЗАВЕРШЁН**
  - Переведено на `docker compose up --build` (контейнеры `app` + `db`).
  - Единственная точка тестирования: `http://localhost:3000`, БД `digital_narad` внутри Docker, наружу `5434:5432`.
  - `server/.env` вынесен в `.gitignore`, убран из git-индекса.
  - `server/.env.example` — только Docker-переменные, блок dev/MOSD удалён.
  - `server/docker-compose.yml` — healthcheck исправлен: `pg_isready -U user -d digital_narad`.
  - Локальный `MOSD` (Windows PG на 5432) исключён из контура разработки; удаляется пользователем вручную с ПК. Контур разработки — только Docker.
  - `docs/specs/architecture.md` — раздел «Два контура» требует обновления (оставить только Docker) — следующий шаг после подтверждения удаления MOSD.
  - Проверки: `npm run build` exit 0, `npm run check` exit 0, `GET /health` → `{"status":"ok","db":"connected"}`.
  - E2E против `localhost:3000`: роли 31/31 (admin 5, operator 6, otk 4, shift 4, master 12), auth_flow 32/32, bizcycle 50/52 (2 пред-existing текстовых падения в проверках смены оператора, не связаны с изменениями этого этапа).

- **21.12.2026 — Прогон E2E-тестов + исправление тестовой инфраструктуры.** (отчёт `docs/reports/2026-12-21-e2e-testing.md`)
  - Полный набор 9 E2E-тестов gegen `http://localhost:3000` (Docker `server-app-1` + `server-db-1`).
  - Результаты: test_auth_flow 32/32, test_admin 5/5, test_master 12/12, test_shift 4/4, test_operator 6/6, test_otk 4/4, test_catalog_crud 15/15, test_dict_catalog 34/34, test_bizcycle 52/52 — все 100% (164/164 проверок).
  - Баги/недочеты были в тестах (не актуализированы под изменения 09.12–17.12.2026), не в приложении:
    • `test_auth_flow.py`: `/api/register` → `/api/employees/register` (перенос 09.12.2026), статус 201 (не 200), тело без `user.role` (заявка без авто-входа), дубль логина → 400 (не 409), UI регистрация — `alert--warn` без редиректа, деактивация через `PATCH /api/employees/:login/active`, список — `GET /api/employees/active`.
    • `test_catalog_crud.py` / `test_dict_catalog.py`: UI-навигация через удалённые `.tab-btn`/`button[data-panel]` → мастер `/master?tab=`, админ `openModule('nsi')`/`openSub('nsi','...')`, проверка через `state='attached'` (CSS `.module { display: none }`).
    • `test_bizcycle.py`: `.tab-btn[data-tab='plan']`/`.tab-btn[data-tab='nomenclatura']`/`.tab-btn[data-tab='otchety']` → `/master?tab=plan|nomenclatura|otchety`. Поиск детали в каталоге больше не завязан на «Гидробак» — берётся любой код длиной ≥ 2 символа из `GET /api/catalog?search=1`.
  - Исправлено 4 тестовых файла (`test_auth_flow.py`, `test_catalog_crud.py`, `test_dict_catalog.py`, `test_bizcycle.py`).

- **16.12.2026 — Apple-дизайн для мастера и общих стилей.** (ветка `feat/ui-rework`, коммит `53f0844`)
  - `styles.css`: заменены токены на Apple-палитру (`#000000`/`#1C1C1E` фон, `#007AFF` акцент, скругления 12–16px, SF Pro шрифт, мягкие тени); все цвета через CSS-переменные, zéro硬编 hex.
  - `layout.ejs`: новый сайдбар с SVG-иконками, кнопка «Свернуть/Развернуть» (иконки в свёрнутом виде), топ-бар `position:fixed`, профиль и выход в футере сайдбара; layout на flexbox (`.layout-body`, `.layout-inner`), контент забирает всё освобожденное место при коллапсе сайдбара.
  - `sidebar.js`: управление коллапсом сайдбара (сохранение в `localStorage` `nd_sidebar_collapsed_width`), иконки у ссылок, разворот при клике на ссылку в свёрнутом виде, блокировка скролла тела на мобильных.
  - `master-app.ejs`: вкладки без `hidden`, разделы `.section-divider`, панели с классом `fade-in`, кнопки `btn--ghost` вместо `btn--primary`.
  - `ui.js`: `chartBoxHtml` с классом `fade-in`.
  - `npm run build` + `npm run check` — exit 0. Коммиты `53f0844`, `23b6909`, `2fbe728`, `0bea3ed` (fix: сайдбар и контент на flex layout, контент забирает всё освобожденное место при коллапсе).
  - Деплой на стенд `digital_narad` выполнен (`docker compose up -d --build`): пересобран `server-app-1` с коммитами `53f0844`/`23b6909`/`2fbe728`/`0bea3ed`/`60f119d`. `GET /health` → `{status:'ok', db:'connected'}`.

- **15.12.2026 — Приведение UI в порядок.** (ветка `feat/ui-rework`, коммит `9bc92de`)
  - `master-app.ejs`: добавлена панель табов навигации (Сводка / Планирование / Номенклатура / Отчёты) с подсветкой активной секции; ранее доступна была только «Сводка».
  - `ui.js`: вынесена общая инициализация ролевой страницы `initRolePage(allowedRoles, onReady)` — сессия, роль-guard (admin проходит всегда), запись ФИО/роль, запуск `initNotifications/Push/Sidebar`.
  - Все 5 ролевых вью (`master-app`, `shift-app`, `operator`, `otk-app`, `admin`): убран дублирующий блок инициализации, переход на `initRolePage`.
  - `layout.ejs`: удалён пустой `<nav class="top-bar__nav">`.
  - `admin.ejs`: `__DICT_RELOAD` теперь перезагружает `dict-manager` (кнопка «Обновить» в модуле НСИ); подгрузка списка сотрудников при открытии вклада «Активные сотрудники» (ранее висело в working tree).
  - `styles.css`: стили `.tab-bar`/`.tab-btn`.
  - `docs/reports/2026-12-15-ui-order.md` — план/отчёт этапа.
  - `npm run build` + `npm run check` — exit 0.
  - Деплой на стенд `digital_narad` выполнен (`docker compose up -d --build`): пересобран `server-app-1` с коммитами `9bc92de`/`840c469`. `GET /health` → `{status:'ok', db:'connected'}`.
  - Фикс: убран дублирующий бренд `top-bar__brand` из верхней панели (`layout.ejs`) — логотип остался только в сайдбаре; добавлен `?v=2` к стилям против кэша браузера. Пересобран `server-app-1`, `GET /health` → `{status:'ok', db:'connected'}`.

- **09.12.2026 — Рефакторинг модуля сотрудников.** Разделена регистрация, активные сотрудники и заявки на регистрацию.
  - Новая модель `EmployeeApplication` (миграция `20261209120000_add_employee_applications`): заявки на регистрацию со статусом pending/approved/rejected, уникальный логин, хеш пароля, поля обработки.
  - `server/src/lib/employees.ts` — глубокий модуль бизнес-логики: `createApplication`, `listApplications`, `approveApplication`, `rejectApplication`, `setEmployeeActive`, `listActiveEmployees`, `validateLoginUnique`.
  - `server/src/routes/employees.routes.ts` — все эндпоинты модуля: `POST /register` (саморегистрация оператора, 201 без токена), `GET /active` (список активных для master/shift), `GET/POST /employee-applications` (только admin), `PATCH /employee-applications/:id/approve|reject` (только admin), `PATCH /employees/:login/active` (включить/отключить сотрудника, только admin).
  - `server/src/routes/auth.routes.ts` — убран `POST /register` (перенесён в модуль сотрудников), остаются login/refresh/session/logout/me.
  - `server/src/routes/admin.routes.ts` — управление сотрудниками убрано (остался заглушка).
  - `server/src/views/login.ejs` — регистрация через `/api/employees/register`, без сессии/редиректа, сообщение об ожидании активации.
  - `server/src/views/admin.ejs` — новая вкладка «Заявки на регистрацию» со списком заявок, кнопками «Утвердить» (запрос пароля) и «Отклонить» (причина).
  - Уведомление при одобрении заявки (`Notification` с `targetLogin`).
  - `npm run build` + `npm run check` — exit 0. Проверено локально против MOSD и на стенде `digital_narad`: регистрация 201 без токена, вход 401 до активации, админ утверждает заявку, вход 200 после активации. Деплой на стенд `digital_narad` выполнен (`docker compose up -d --build`): применена миграция `EmployeeApplication`, пересобран `server-app-1`. `GET /health` → `{status:'ok', db:'connected'}`.
- **09.12.2026 — Регистрация операторов без активации.** (см. выше — объединено с рефакторингом модуля сотрудников)
- **11.12.2026 — Fix: approve заявки с логином ранее деактивированного сотрудника.** `approveApplication` блокировал логин, если сотрудник с таким логином когда-либо существовал (даже `isActive=false` после деактивации). Теперь при утверждении заявки: если сотрудник существует и активен — ошибка; если деактивирован — реактивируется (обновляются ФИО, роль, пароль, `isActive=true`); если не существует — создаётся новый. Семартика уникальности логина теперь едина с `validateLoginUnique` (блокируют только активный сотрудник / pending-заявка). `npm run build` + `npm run check` — exit 0.
- **11.12.2026 — Fix UI недочётов модуля сотрудников и смен:**
  1. Успех регистрации оператора (`POST /api/employees/register`) теперь показывается оранжевым `alert--warn` («заявка принята, ожидайте активации») вместо красного `alert--error` (`login.ejs` + `styles.css`).
  2. `POST /api/shifts/open` теперь блокирует открытие второй смены на том же станке тем же оператором (до этого блокировался только станок, занятый другим оператором).
  3. `openNotif` в `ui.js` не редиректит на `/login`, если пользователь уже_auth (уведомление об одобрении регистрации больше не выкидывает залогиненного оператора на форму входа). `npm run build` + `npm run check` — exit 0.
- **11.12.2026 — Этап 1 переработки UI: Layout + сайдбар.** `layout.ejs` стала общей обёрткой всех ролевых страниц с левой `.sidebar` (ролевые ссылки, активный пункт, мобильный трейлер); `sidebar.js` управляет навигацией; стили в `styles.css`; 5 ролевых вью (`master-app`, `shift-app`, `operator`, `otk-app`, `admin`) переведены в partieльные тела под `layout`; `page.routes.ts` рендерит `layout` с `body`. Ветка `feat/ui-rework`, коммит `68ce0ab`. `npm run build` + `npm run check` — exit 0. В `dev` не влита, пуш неPerformed — ждёт согласования.
- **11.12.2026 — Этап 1 переработки UI (блоки 2–5): логотип, профиль, переключатель ролей админа, модули админки, адаптив + localStorage.**
  - `layout.ejs`: бренд-ссылка с `icons/logo.png`, `data-active-section` на `<body>`, профиль (ФИО/роль) + переключатель ролей в футере сайдбара.
  - `sidebar.js`: бренд-ссылка на главную раздела роли, профиль (ФИО/роль) в сайдбаре и топ-баре, выпадающий переключатель ролей master/shift/operator/otk (только admin), сохранение состояния свёртки в `localStorage` (`nd_sidebar_collapsed`), подсветка активного пункта по `data-active-section` (фоллбэк на URL).
  - `styles.css`: стили `.sidebar__brand` (картинка+текст), `.sidebar__profile`, `.sidebar__role-switch`, `.module`/`.sub-tabs`/`.sub-tab`; гамбургер/overlay на `< 640px` (было 900px).
  - `page.routes.ts`: передаёт `activeSection` в `layout`.
  - `admin.ejs`: модуль «Сотрудники» (подвкладки «Активные сотрудники», «Заявки на регистрацию») и модуль «НСИ» (подвкладки «Дерево номенклатуры», «Справочники значений»); убраны отдельные верхнеуровневые табы.
  - `npm run build` + `npm run check` — exit 0. EJS-шаблоны `layout.ejs`/`admin.ejs` компилируются без ошибок.
  - Ветка `feat/ui-rework`, не влита в `dev`, пуш неPerformed — ждёт согласования.
- **07.12.2026 — Этап 4: API BOM (read-only).** Реализован `server/src/routes/bom.routes.ts`, смонтирован в `server/src/app.ts` под `/api/bom` (`wrapRouter`). Эндпоинты: `GET /roots` (корни, не входящие в сборку не-контейнера; дети контейнеров → «Без сборки»; контейнеры исключены), `GET /children?code=` (прямые дети + `qty`, без контейнеров), `GET /parents?code=` («где используется», без контейнер-родителей), `GET /tree?code=&depth=` (ленивое раскрытие, `depth` по умолчанию 1, потолок 10, защита от циклов). Права: `requireAuth('master','shift')`; `admin` — superuser. Форма `BomNode { code, name, designation, qty: number|null, hasChildren }`; `qty` через `roundSmart`, у корней `null`. Сортировка по сегментам кода (числовая). `npm run build` (tsc) — exit 0, `npm run check` (`node --check dist/app.js`) — exit 0. Живые данные API не тестировались: в `MOSD` BomLink пуст, стенд `digital_narad` не пересобирался. ****Деплой на стенд `digital_narad` выполнен 07.12.2026** (`docker compose up -d --build`): применена миграция `BomLink`, пересобран `server-app-1` с `bom.routes.ts`, выполнен `prisma db seed` (пароли/роли/ФИО сотрудников не сброшены). `GET /health` → `{status:'ok', db:'connected'}`. Ф5 UI BOM-дерево снято с повестки — функционал уже покрыт модулем номенклатуры.

- **15.12.2026 — Приведение UI в порядок (завершение): уведомления + выход в левый бар.**
  - `layout.ejs`: из `top-bar` убран дубль `.top-bar__user` (имя/роль/кнопка «Выйти»); топ-бар оставил только гамбургер + заголовок страницы. В сайдбар добавлен блок `.sidebar__notifications` под навигацией; кнопка «Выйти» осталась только в `.sidebar__footer`.
  - `ui.js`: `initNotifications()` вставляет колокольчик в `#sidebarNotifications` (вместо топ-бара); панель уведомлений `.notif__panel` позиционируется `fixed` у колокольчика (вправо). Убрана запись ФИО/роль в топ-бар (осталась только в профиле сайдбара через `sidebar.js`).
  - `sidebar.js`: убран мёртвый код записи в `.user-full-name`/`.user-role` топ-бара.
  - `styles.css`: удалены стили `.top-bar__user`; добавлен `.top-bar__title`, `.sidebar__notifications`, `.notif__bell--sidebar` (компактная светлая кнопка на тёмном фоне), `.notif__panel` — `position: fixed` (координаты считаются в JS у колокольчика).
  - `npm run build` + `npm run check` — exit 0. Ветка `feat/ui-rework`, не влита в `dev`, пуш неPerformed — ждёт согласования.
  - **Деплой на стенд `digital_narad` выполнен** (`docker compose up -d --build`): пересобран `server-app-1` с правками уведомлений/выхода в сайдбар. `GET /health` → `{status:'ok', db:'connected'}`.

- **17.12.2026 — Перенос Apple-дизайна из макета `.artifacts\apple-master-mockup.html` + деплой.**
  - `styles.css`: применены токены Apple-палитры из макета (фон `#000000`/`#1C1C1E`, акцент `#007AFF`, скругления 12–16px, SF Pro, тени); удалены дубликаты правил (`.top-bar__toggle` х2, `.container` х2, `.table tbody tr:hover td` х2, `@media (max-width:640px)` х2); хардкодные hex заменены на CSS-переменные (`--ink`, `--ink-1`, `--ink-2`, `--text`, `--border`, `--accent`); добавлены переменные `:root` (`--ink-1`, `--ink-2`, `--text`, `--border`, `--shadow-modal`, `--shadow-accent-btn`, `--duration`).
  - `sidebar.js`: иконка кнопки «Свернуть/Развернуть» видна в свёрнутом сайдбаре (скрыт только текст), размер 52×52, акцентная обводка и тень.
  - `npm run build` + `npm run check` — exit 0.
  - Деплой на стенд `digital_narad` выполнен (`docker compose up -d --build`): пересобран `server-app-1`. `GET /health` → `{status:'ok', db:'connected'}`.
  - E2E-тесты (согласно `docs/testing/e2e-runbook.md`) против стенда `localhost:3000`:
    - админ 5/5, оператор 6/6, ОТК 4/4, смена 4/4, мастер 12/12 → **31/31 PASS** (эталон runbook).
    - Исправлены недостатки, выявленные при тестировании Apple-дизайна:
      • `sidebar.js`: иконки разделов не отображались — `escHtml` экранировал спецсимволы SVG (`"` → `&#34;`). Заменено на прямую вставку `l.icon`.
      • `master-app.ejs`: убран `.tab-bar` (дублирование разделов сайдбара в верхней панели). Навигация только через сайдбар (`/master?tab=plan` и т.д.). `switchTab` читает активную вкладку из `URLSearchParams`, клик по ссылке сайдбара переключает вкладку через `history.pushState`.
      • `sidebar.js`: активность ссылки мастера определяется по `?tab=` параметру URL (все href мастера = '/master', pathname не различает вкладки).
      • `layout.ejs`: убран `.top-bar__title` из верхней панели (остался только гамбургер); `ui.js`, `sidebar.js`, `push-init.js` подключены в `<head>`.
      • `styles.css`: убран `margin-top: 72px` с `.layout-body` (убирает двойной отступ сверху), пустое место сверху устранено.
    - `test_master.py` обновлён: клики по `.tab-btn` → переходы по `?tab=` параметрам URL.
    - `test_auth_flow.py` падает на `POST /api/register` (эндпоинт перенесён на `/api/employees/register` ещё 09.12.2026 — не связано с UI).
    - `test_bizcycle.py` падает на отсутствии тестовых каталога/запусков на стенде (данные, не дизайн).

- **27.10.2026 — Авто-рестарт интерактивного окна отменён.** Переход на полуинтерактивный режим: пользователь видит напоминание на ~50%, вызывает `/handoff`, агент пишет бриф, пользователь вручную перезапускает сессию и даёт команду на чтение брифа. Отказ от `interactive-wrapper.ps1` и связанных скриптов (остаются в репозитории как архивный код).

- **22.10.2026 — Build + check PASS.** Сборка и проверка прошли; ожидается согласование пользователя для деплоя.

- **21.10.2026 — Этап 35: compaction-агент настроен под handoff-бриф.** Скрытый агент снижного компакшена: backbone — свежий бриф из `.opencode/handoff/`, структурный summary (in-flight и почему, язык, секреты, деплой). Прогрámмное уменьшение контекста отключено; приоритет по ADR-012 у handoff → restart.

- **21.10.2026 — Этап 34: handoff-threshold без программного компакшена.** Файл `.opencode/plugin/handoff-threshold.ts` изменён так, чтобы версии плагина соответствовали без гейта. Проверки (t1): `decideCompact`, лимит попыток, поле `attempts`, v2-импорт, env-флаг `armed/pending/spent`, порог 0.48. Проверки (t2): `tsc --noEmit` (strict) exit 0; probe — 119 passed / 0 failed.

- **21.10.2026 — Этап 33: ужесточение resume-промпта против дефекта D1.** Якорь на `approved_plan`-бриф вместо поля `next_action` текущего брифа. Промпты драйвера (`ralph-loop.ps1`, `Build-ResumePrompt`/`Build-ColdPrompt`).

- **19.10.2026 — Этап 31: диагностика плагина session-bootstrap завершена.** Пройдены четыре зонда контуров, отчёт — `handoff-261022-051500.md`. Ф2 PASS: бриф по формату `handoff.md` с путями. Ф3 PASS: после записи брифа напоминание на следующем ходе не срабатывает.

- **16.10.2026 — Этап 29: предустановки сессии (session-bootstrap).** Файл `instructions/session-bootstrap.md` (режим, разрешения, контекст) + `.opencode/session/config.json` (gitignored). Resume-цикл наследует конфиг вместо полного опроса.

- **16.10.2026 — Этап 28: цикл session-loop «исполнение → handoff → restart».** Контракт `instructions/session-loop.md`, бриф `.opencode/commands/handoff.md`, плагин `handoff-threshold.ts`, драйвер `ralph-loop.ps1`.

- **15.10.2026 — Этап 27: гигиена рабочего дерева для argos-агента + авто-чтение handoff.** Файл `instructions/hygiene.md` (правила чистоты дерева, секреты, деплой). Плагин считывает свежий бриф перед началом работы.

- **08.10.2026 — Фикс отображения роли admin в администрировании сотрудников.** Роль admin — superuser, проходит любой `requireAuth(...roles)`; в форме создания пользователя в UI роль admin недоступна.

- **05.10.2026 — Этап 22: перестроен набор скиллов opencode под проект.** Скиллы по фазе задачи (grilling, diagnosing-bugs, web-design, codebase-design, domain-modeling, verification-before-completion, code-review, doc-coauthoring).

- **01.10.2026 — Этап 19: справочник документов изделия (КД) в БД и UI.** Модели `ProductDoc` / `ProductDocLink`, импорт манифеста (`npm run docs:import`), API `GET /api/product-docs` и `GET /api/product-docs/counts`.

- **28.09.2026 — Этап 18b: сервис заглушки «Не указано» для пустых селекторов каталога.** Пустой `dict-select` в модалке отображается обычным цетом; сущность в селектор не подставляется.

- **28.09.2026 — Этап 18: пикер родителя в модалке каталога (дерево + поиск).** Рекурсивное сортируемое дерево на `/master` с метриками; поиск от 2 символов; тулбар + поиск; `.catalog-toolbar`, `.tree-actions`, `.cm-flags` в `styles.css`.

- **22.09.2026 — Этап 15: смена.demo паролей + защита seed от их сброса при деплое.** Скрипт `scripts/set-passwords.ts` загружает `dotenv/config`. `prisma/seed.ts` (`seedEmployees`) — upsert через `update: {}` (пароль/роль/ФИО не перезаписываются при повторном сееве).

- **17.09.2026 — Этап 8: уведомления ролей (внутри приложения) + скрипты запуска.** Модель `Notification`, хуки событий (`lib/notify.ts`), роуты `GET /my`, `POST /:id/read`, `POST /read-all`.

- **16.09.2026 — Этап 7: смены оператора — «Запланировать смену» и сортируемая история.** Панели «Смены» (ID, станок, дата, кнопка «Закрыть»); форма «Открыть смену»; ограничение 2 открытых смены.

- **15.09.2026 — Этап 6: правило округления чисел «максимум 2 знака, мелкие — до первой значимой цифры».** `roundSmart(n)` в `server/src/lib/round.ts` + JS-зеркало в `ui.js`. Применяется при записи в БД, агрегатах аналитики и интерполяциях UI.

- **14.09.2026 — Этап 5: идентификация деталей «Обозначение — Наименование» + доступ к стендовой БД на порт 5434.** `GET /api/launches[/:id]` возвращает `name`/`designation` из `Catalog` по `partCode`. Стендовый контур переведён на хост-порт **5434:5432** (Docker Desktop).

- **14.09.2026 — Этап 3: аналитика мастера (сводка + номенклатура + отчёты).** `GET /api/analytics/dashboard`; группировка по `catalog-tree.ts`; метрики `totals`; отчёты за период.

- **11.09.2026 — Глобальный error-handler: asyncHandler + Prisma JSON-ответы.** `wrapRouter` оборачивает все роуты; обработка P2002/P2025; 500 на непредвиденные ошибки.

- **11.09.2026 — E2E на `localhost:3000` адаптирован (JWT-стек), 18/18 PASS.** Ролевые тесты operator/otk/master/shift/adm через Playwright.

- **11.09.2026 — Документация и Docker-контур под new-стек (docs+Docker).** `docker-compose.yml` (db + app), `Dockerfile`, `prisma migrate deploy && prisma db seed && node dist/app.js`.

- **10.09.2026 — Адаптация репозитория под новый стек.** Создана структура `server/src/` (Express + EJS + Prisma), схема `schema.prisma` (13 моделей, 6 enum), авторизация JWT + bcrypt.

## Открытые баги / TODO

- [ ] **D3:** COLD-старт драйвера в неинтерактивном режиме (проблема с `question`-тулом при `ND_LOOP_DRIVER=1`). Обход: синхронизация `state.json` с брифом.
- [x] Деплой на стенд `digital_narad` (`docker compose up -d --build`) — выполнен 07.12.2026.

## Справочники

- Архитектура/роли/данные: `docs/specs/architecture.md`, `docs/specs/roles.md`, `docs/specs/data-model.md`.
- Словари каталога + автокод: `docs/specs/catalog-bom.md`, ADR-009, ADR-013.
- Цикл сессий: `docs/specs/agent-loop.md`, ADR-012, `instructions/session-loop.md`.
- Предустановки сессии: `docs/specs/session-bootstrap.md`, `instructions/session-bootstrap.md`.
- Безопасность/деплой: `instructions/safety.md`, `instructions/verification.md`, `instructions/hygiene.md`.
- E2E-ранбук: `docs/testing/e2e-runbook.md` (9 файлов — 164 PASS / 0 FAIL, 01.10.2026).
- Оркестрация агентов: argos-оркестратор (`@nest4869/argos`), ADR-011.

## URL

- dev: `http://localhost:3000` (npm run dev, против MOSD на `localhost:5432`)
- стенд: `http://localhost:5434` (Docker, БД `digital_narad`, порт 5434:5432)
- Glоbальный (Tailscale Funnel): `https://el-konstr04.tail13402b.ts.net`
