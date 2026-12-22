# DESIGN.md — Визуальная спецификация «ЦифровойНаряд» (Apple-дизайн)

**Статус:** черновик на согласование  
**Источник:** `server/src/public/styles.css` (ветка `feat/ui-rework`), `STATUS.md` (16.12.2026)  
**Связанная спецификация:** `docs/specs/ui-design.md` — аудит текущего состояния UI и приоритетный план исправлений (top-bar, статусы через переменные, уход от инлайн-стилей, модалки вместо `prompt`, пустые состояния с CTA, мобильная адаптация).

---

## 1. Visual Theme & Atmosphere

**Дизайн-философия:** тёмный интерфейс в духе Apple (dark mode first). Мрачный, но не гнетущий фон, акцентный синий, мягкие скругления, SF Pro типографика, деликатные тени. Интерфейс производственной системы — информация на первом месте, минимальная декоративность, высокая читаемость.

**Одно предложение, задающее тон:** «Тёмный, сдержанный, производственный интерфейс на токенах Apple».

**Ключевые слова:** тёмный, минимализм, скругление 12–16px, акцент #007AFF, SF Pro, мягкие тени, нулевое количество хардкод hex.

---

## 2. Color Palette & Roles

Все цвета через CSS-переменные в `:root`. Жёстких hex-значений в коде компонентов нет.

```css
:root {
  --bg: #000000;               /* основной фон страницы */
  --bg-secondary: #1C1C1E;     /* фон инпутов, модальных окон, secondary поверхностей */
  --surface: #2C2C2E;          /* поверхность карточек/панелей */
  --surface-elevated: #3A3A3C; /* поднятая поверхность (ховер, актив) */
  --ink: #FFFFFF;              /* основной текст */
  --ink-1: #FFFFFF;            /* альтернативное имя для основного текста */
  --ink-2: #EBEBF5;            /* вторичный текст (листья, подсказки) */
  --muted: #8E8E93;            /* приглушённый текст, подсказки */
  --accent: #007AFF;           /* основной акцент (синий Apple) */
  --accent-hover: #0A84FF;     /* акцент при наведении */
  --ok: #30D158;               /* успех / зелёный */
  --ok-bg: rgba(48,209,88,0.15);
  --warn: #FF9F0A;             /* предупреждение / оранжевый */
  --warn-bg: rgba(255,159,10,0.15);
  --error: #FF453A;            /* ошибка / красный */
  --error-bg: rgba(255,69,58,0.15);
  --info: #1d4ed8;             /* информация */
  --info-bg: #dbeafe;
  --line: #38383A;             /* разделительные линии, бордюры */
  --border: var(--line);       /* границы компонентов */
  --radius: 16px;              /* базовый скругление */
  --radius-sm: 12px;           /* мелкий скругление */
  --shadow: 0 10px 30px rgba(0,0,0,0.30);
  --shadow-modal: 0 10px 40px rgba(10,14,25,.25);
  --shadow-accent-btn: 0 4px 12px rgba(0,122,255,0.4);
  --font: -apple-system, BlinkMacSystemFont, 'SF Pro Text', 'SF Pro Display', 'Segoe UI', Roboto, sans-serif;
  --mono: ui-monospace, SFMono-Regular, 'Cascadia Mono', Consolas, 'Courier New', monospace;
  --duration: 0.15s;           /* базовая длительность переходов */
  --text: #FFFFFF;             /* синоним --ink для текста в компонентах каталога */
}
```

---

## 3. Typography Rules

| Элемент | Размер | Насыщенность | Наследие |
|---------|--------|--------------|----------|
| `body` | 17px | 400 (обычный) | `--font`, line-height 1.5 |
| `.page-header h1` | 1.5rem | 700 | letter-spacing -0.02em |
| `.top-bar__title` | 1.1rem | 600 | letter-spacing -0.01em |
| `.panel h3` | 1rem | 650 | — |
| `.panel h4` | 0.95rem | 650 | — |
| `.stat-card__value` | 1.7rem | 700 | tabular-nums, line-height 1.15 |
| `.stat-card__label` | 0.8rem | 550 | `--muted` |
| `.input`, `.form-group input` | 0.95rem | inherit | `--font` |
| `.form-group label` | 0.83rem | 600 | `--muted` |
| `.btn` | 0.95rem | 600 | inherit |
| `.tab-btn` | 0.9rem | 600 | inherit |
| `.sidebar__link` | 0.95rem | 400 → 600 (active) | — |
| `.sidebar__brand-text` | 1.05rem | 700 | — |
| `.auth-card__title` | 1.45rem | 700 | — |
| `.auth-card__subtitle` | — | — | `--muted` |
| `.auth-tab` | 0.9rem | 600 | inherit |
| `.notif__title` | 0.86rem | 600 | — |
| `.notif__msg` | 0.82rem | — | `--muted` |
| `.badge` | 0.75rem | 600 | — |

**Мобилка (≤640px):** `body` → 16px, `.page-header h1` → 1.25rem.

**Запрещено:** только английские шрифты без кириллического фоллбэка для русскоязычного интерфейса.

---

## 4. Component Stylings

### Кнопки (`.btn`)
- **default:** фон `var(--accent)`, текст `var(--ink)`, скругление `var(--radius-sm)`, padding 0.55rem 1.1rem
- **hover:** `var(--accent-hover)`
- **active:** `transform: scale(0.98)`
- **focus-visible:** outline 2px `var(--accent)`, offset 2px
- **disabled:** opacity 0.55, cursor not-allowed
- **Варианты:** `.btn--primary`, `.btn--danger`, `.btn--sm`, `.btn--full`, `.btn--ghost` (прозрачный, бордюр `var(--line)`)

### Табы навигации (`.tab-bar` / `.tab-btn`)
- Контейнер: фон `var(--surface)`, бордюр `1px solid var(--line)`, скругление `var(--radius)`, padding 0.3rem
- Кнопка: прозрачный фон, цвет `var(--muted)`, при ховере фон `var(--surface-elevated)` + цвет `var(--ink)`
- Активный: фон `var(--surface-elevated)`, цвет `var(--ink-1)`, бордюр `1px solid var(--accent)`

### Подвкладки (`.sub-tabs` / `.sub-tab`)
- Граница снизу `1px solid var(--line)`, активный — бордюр-bottom `2px solid var(--accent)`

### Карточки/панели (`.panel`)
- Фон `var(--surface)`, бордюр `1px solid var(--line)`, скругление `var(--radius)`, тень `var(--shadow)`, padding 1rem 1.1rem

### Статистика (`.stat-grid` / `.stat-card`)
- Grid `repeat(auto-fit, minmax(150px, 1fr))`, карточка с акцентной верхней borders (`3px solid var(--accent)`), значение `var(--accent)` 1.7rem, ховер — подъём и усиленная тень `0 20px 40px rgba(0,0,0,0.35)`

### Таблицы (`.table`)
- Фон `var(--surface)`, бордюр `1px solid var(--line)`, заголовки `var(--surface-elevated)` с `text-transform: uppercase`, размер шрифта 0.75rem, цвет `var(--muted)`, ховер строки — фон `rgba(0,122,255,0.04)`

### Инпуты (`.input`)
- Фон `var(--bg-secondary)`, бордюр `1px solid var(--line)`, скругление `var(--radius-sm)`, текст `var(--ink)`, фокус — бордюр `var(--accent)` + тень `rgba(0,122,255,0.12)`

### Бейджи (`.badge`)
- Скругление `999px`, размер 0.75rem, насыщенность 600, варианты: `--info`, `--warn`, `--ok`, `--muted`, `--error`

### Модальные окна (`.modal` / `.modal-content`)
- Overlay `rgba(10,14,25,0.5)`, контент `var(--surface)`, скругление `var(--radius)`, тень `var(--shadow-modal)`, max-width 440px (wide — 820px), max-height 88vh

### Сообщения (`.alert`)
- `.alert--error`, `.alert--warn` с соответствующими `--error-bg` / `--warn-bg`, бордюр `1px solid` с цветом variants через alpha

### Тосты (`.toast`)
- Фиксированные правый-нижний угол, фон `rgba(10,14,25,0.9)`, backdrop-filter blur, варианты `--ok` / `--error` с_alpha

### Пустое состояние (`.empty-block`)
- Пунктирная рамка, иконка через CSS-градиент, текст по центру, фон `rgba(255,255,255,0.03)`

### Каталог / дерево (`.catalog-item`, `.tree`, `.tree-node`, `.tree-leaf`)
- Элемент дерева: padding, курсор pointer, скругление `var(--radius-sm)`, ховер — `--info-bg`
- Маркер разворачивания через `::before` с поворотом при `[open]`, transition `var(--duration)`

### Sidebar (`.sidebar`)
- Фон градиент `var(--bg)` → `var(--surface)`, ширина 260px, скручивается до 72px, граница справа `1px solid var(--line)`, z-index 60, плавный переход ширины `0.22s`
- Бренд, навигация, профиль, переключатель ролей, футер с выходом
- Текст ссылок: `var(--muted)`, ховер: `rgba(255,255,255,0.05)`, актив: фон `rgba(0,122,255,0.12)`, текст `var(--ink)`, бордюр слева `var(--accent)`
- **Кнопка «Свернуть/Развернуть» (`.sidebar-collapse-btn`):** в свёрнутом состоянии (`.sidebar--collapsed`) — круг 52×52, фон `var(--accent)`, рамка `1px solid rgba(255,255,255,0.3)`, тень `0 4px 12px rgba(0,122,255,0.4)`, ховер — фон `var(--accent-hover)` + `scale(1.05)`. Внутри — svg-значок стрелки 28×28: при свёрнутом сайдбаре стрелка направлена **вправо** («Развернуть»), при развёрнутом — **влево** (`<line>`). Текст метки скрыт, только иконка.

---

## 5. Layout Principles

- **Глобальный контейнер:** `.layout-body` (flex column, `margin-top: 72px` под фиксированный топ-бар) → `.layout-inner` (flex row, `flex: 1`) → `.container` (`flex: 1`, забирает всё освобождённое место)
- **Топ-бар:** `position: fixed`, `top: 0`, высота ~72px, backdrop-filter blur 20px, z-index 50, градиент `var(--bg)` → `#111111`
- **Сайдбар:** фиксированная ширина 260px (десктоп), фиксирован/transform (мобилка <640px), коллапс до 72px, состояние в `localStorage` (`nd_sidebar_collapsed`)
- **Контейнер контента:** без жёстких `margin-left`, забирает оставшееся место через `flex: 1`
- **Максимальная ширина:** не ограничена (`max-width: none`), отступы по бокам 1.5rem
- **Медиазапросы:** breakpoint 640px (было 900px), ниже — сайдбар фиксирован с transform, overlay, гамбургер в топ-баре

---

## 6. Depth & Elevation

- **Тень базовая:** `0 10px 30px rgba(0,0,0,0.30)` (`.panel`, `.stat-card`, `.modal`)
- **Тень усиленная (ховер):** `0 20px 40px rgba(0,0,0,0.35)` (`.stat-card:hover`)
- **Тень модала:** `0 10px 40px rgba(10,14,25,.25)`
- **Тень акцентной кнопки (свернутый сайдбар):** `0 4px 12px rgba(0,122,255,0.4)`
- **Тосты:** `var(--shadow)`
- **Все элементы с тенью имеют скругление `var(--radius)`**

---

## 7. Animation & Interaction

**Архив:** L1 (элегантный статик: мягкий ховер, плавный вход).

- **fadeIn:** `@keyframes fadeIn` — opacity 0→1, translateY 2px→0, длительность 0.18s (используется в `.auth-pane`)
- **Переходы:** `transition: background .15s, color .15s`, `transition: width 0.22s ease` (сайдбар), `transition: transform var(--duration, 0.15s) ease` (дерево)
- **prefers-reduced-motion:** полное отключение transition/animation (`transition: none !important; animation: none !important`)
- **focus-visible:** outline 2px `var(--accent)`, offset 2px, скругление `var(--radius-sm)` — на всех интерактивных элементах
- **Активные состояния:** ховер на ссылках сайдбара (`rgba(255,255,255,0.05)`), ховер на строках таблицы (`rgba(0,122,255,0.04)`)

---

## 8. Do's and Don'ts

**Do's:**
1. Все цвета через CSS-переменные из `:root` — нулевое количество хардкод hex в компонентах
2. Шрифт `--font` для всего интерфейса, `--mono` для моноширинных данных
3. Каждый интерактивный элемент: hover + focus-visible состояние
4. Скругление 12–16px (`--radius-sm` / `--radius`)
5. Мягкие тени, не резкие границы, там где нужна глубина
6. Плавные переходы 0.15–0.22s
7. Поддержка `prefers-reduced-motion`
8. Сохранение состояния свёртки сайдбара в `localStorage`

**Don'ts:**
1. Жёсткие hex-цвета в классах компонентов (только переменные)
2. Границы без скругления на карточках/панелях
3. fix-положение контента, конфликтующее с фиксированным топ-баром
4. Отсутствие focus-visible на интерактивных элементах
5. Громоздкие тени более 40px размытия
6. Использование неопределённых переменных без déclaration в `:root`
7. Горизонтальный скролл на мобилке ≤600px
8. Топ-бар без учёта z-index сайдбара (конфликт слоёв)

---

## 9. Responsive Behavior

| Breakpoint | Поведение |
|------------|-----------|
| ≥641px | Сайдбар flex, фиксированная ширина 260px, коллапс по ширине, нет overlay/гамбургера |
| ≤640px | Сайдбар `position: fixed` + `transform: translateX(-100%)`, overlay, гамбургер в топ-баре, `.layout-inner` → `flex-direction: column`, `.container` без боковых отступов, шрифт body 16px |
| Touch | Цель касания ≥ 44×44px, кнопки сайдбара в свёрнутом виде 48×40px |

---

## План внедрения (Phase C) — правки в `styles.css`

### А. Объявить отсутствующие переменные в `:root`
Добавить: `--ink-1`, `--ink-2`, `--text`, `--border`, `--shadow-modal`, `--shadow-accent-btn`, `--duration`.

### Б. Заменить все хардкодные hex на переменные
Полный список хардкода в `styles.css`:

| Селектор | Свойство | Жёсткий hex | Замена |
|----------|----------|-------------|--------|
| `.top-bar` | background gradient | `#000000`, `#111111` | `var(--bg)`, `--bg-secondary` |
| `.top-bar__title` | color | `#fff` | `var(--ink)` |
| `.top-bar__toggle` | background | `var(--surface)` (уже ок) | — |
| `.top-bar__toggle:hover` | background | `var(--surface-elevated)` (уже ок) | — |
| `.tab-btn:hover` | color | `#fff` | `var(--ink)` |
| `.tab-btn.active` | background | `#F2F2F7` | `var(--surface-elevated)` |
| `.tab-btn.active` | color | `#000` | `var(--ink-1)` |
| `.input:focus` / `.form-group input:focus` | box-shadow | `rgba(0,122,255,0.12)` | `var(--accent)` с alpha |
| `.btn--ghost:hover` | background | `rgba(255,255,255,0.06)` | `--ink` с alpha |
| `.stat-card:hover` | box-shadow | `rgba(0,0,0,0.35)` | -- |
| `.table tbody tr:hover td` | background (строка 439) | `rgba(0,122,255,0.04)` | -- |
| `.table tbody tr:hover td` | background (строка 442) | `#f8fafd` | `rgba(0,122,255,0.04)` |
| `.sidebar` | color | `#d1d1d6` | `var(--muted)` |
| `.sidebar` | background gradient | `#000000`, `#161618` | `var(--bg)`, `var(--surface)` |
| `.sidebar__brand` | color | `#fff` | `var(--ink)` |
| `.sidebar__link` | color | `#9ca3af` | `var(--muted)` |
| `.sidebar__link:hover` | background | `rgba(255,255,255,0.05)` | -- |
| `.sidebar__link:hover` | color | `#fff` | `var(--ink)` |
| `.sidebar__link--active` | background | `rgba(0,122,255,0.12)` | -- |
| `.sidebar__link--active` | color | `#fff` | `var(--ink)` |
| `.sidebar__link--active` | border-left-color | `#007AFF` | `var(--accent)` |
| `.sidebar--collapsed .sidebar__link:hover` | background | `rgba(255,255,255,0.08)` | -- |
| `.sidebar--collapsed .sidebar__link--active` | background | `rgba(0,122,255,0.16)` | -- |
| `.sidebar--collapsed .sidebar__link--active` | border-left-color | `#007AFF` | `var(--accent)` |
| `.sidebar--collapsed .sidebar__link--active` | color | `#fff` | `var(--ink)` |
| `.sidebar--collapsed .sidebar-collapse-btn` | background | `var(--accent)` (уже ок) | — |
| `.sidebar--collapsed .sidebar-collapse-btn` | box-shadow | `rgba(0,122,255,0.4)` | -- |
| `.sidebar__profile-name` | color | `#fff` | `var(--ink)` |
| `.sidebar__profile-role` | color | `#9ca3af` | `var(--muted)` |
| `.sidebar__role-label` | color | `#9ca3af` | `var(--muted)` |
| `.auth-card__title` | color | `var(--ink-2)` (не declared) | `var(--ink-2)` после объявления |
| `.tree-label` | color | `var(--ink)` (уже ок) | — |
| `.tree-leaf .tree-label` | color | `var(--ink-secondary)` | -- |
| `.cm-parent-value` | color | `var(--ink-1)` (не declared) | `var(--ink-1)` после объявления |
| `.cm-doc-file` | color | `var(--text)` (не declared) | `var(--text)` после объявления |
| `.cm-doc-path` | color | `var(--muted)` (уже ок) | — |
| `.alert--error` | border | `#fecaca` | `var(--error)` с alpha |
| `.alert--warn` | border | `#fcd34d` | `var(--warn)` с alpha |
| `.empty-block` | background | `rgba(255,255,255,0.03)` | -- |
| `.modal` | background | `rgba(10,14,25,.5)` | -- |
| `.modal-content` | box-shadow | `rgba(10,14,25,.25)` | `var(--shadow-modal)` |
| `.toast` | background | `rgba(10,14,25,0.9)` | -- |
| `.notif__item--new` | background | `rgba(59,130,246,.06)` | -- |
| `.notif__item:hover` | background | `rgba(0,0,0,.03)` | -- |

### В. Убрать дубликаты правил
- `.top-bar__toggle` — определено 2 раза (строки ~80 и ~1002) → оставить одно
- `.container` — определено 2 раза (строки ~186 и ~853) → оставить одно (в блоке flex layout)
- `.table tbody tr:hover td` — 2 раза (строки ~439 и ~442) → оставить одно

### Г. Исправить медиа-запросы
- Два `@media (max-width: 640px)` (строки ~794 и ~1022) → объединить в один, второй не должен перекрывать первый

### Д. Проверить все 5 ролей + login
master-app, shift-app, operator, otk-app, admin, login.ejs — сверка с DESIGN.md (цвета через переменные, focus-visible, скругления, тени).

### Ж. Исправить кнопку «Свернуть/Развернуть» в свёрнутом сайдбаре
В `styles.css` убрать `display:none` для svg иконки `.sidebar-collapse-btn` в состоянии `.sidebar--collapsed` — сейчас иконка скрывается, и кнопка выглядит как пустой цветной квадрат без иконки. Скрывать только текст `.sidebar__label`. Иконка «развернуть» (`<polyline points="9 18 15 12 9 6"/><path d="M21 12H3"/>`) устанавливается JS и должна быть видима.
- `npm run build` (tsc) — exit 0
- `npm run check` (`node --check dist/app.js`) — exit 0

---

## Связанные документы

- **`docs/specs/ui-design.md`** — аудит текущего состояния UI и приоритетный план исправлений.
- **`AGENTS.md`** — контракт работы над проектом.
- **`instructions/verification.md`** — обязательные проверки перед завершением этапа.

## Готовность к Phase C

Дизайн сформулирован и план внедрения зафиксирован выше.

**Подтверждаешь этот макет (DESIGN.md) как базу для внедрения?** Если да — приступаю к кодовой фазе (Phase C): правки в `styles.css`, проверка всех ролей, `npm run build` + `npm run check`. Если есть правки — скажи, какие разделы скорректировать.
