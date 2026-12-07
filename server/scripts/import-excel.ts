import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';
import { DICT_TYPES, normalizeDictValue, resolveOrCreate, type DictType } from '../src/lib/dict';
import { prisma } from '../src/lib/prisma';
import { roundSmart } from '../src/lib/round';
import {
  colLetter,
  listSheets,
  mergedTopLeft,
  parseSharedStrings,
  parseSheetXml,
  readZipEntries,
  sheetXmlPath,
  type SheetData,
} from './xlsx-lite';

const APPLY = process.argv.includes('--apply');
const args = process.argv.slice(2).filter((a) => !a.startsWith('--') || a.startsWith('--file='));
const fileArg = args.find((a) => a.startsWith('--file='));
const positional = args.filter((a) => !a.startsWith('--'));
const DEFAULT_FILE = path.resolve(__dirname, '..', '..', 'Номенклатура продукции.xlsm');
const FILE = fileArg ? path.resolve(fileArg.slice('--file='.length)) : positional[0] ? path.resolve(positional[0]) : DEFAULT_FILE;
const ARTIFACTS = path.resolve(__dirname, '..', '..', '.artifacts');
const TEMP_CODE = '__ND_IMPORT_TMP__';
const IMPORT_DICT_TYPES = DICT_TYPES.filter((t): t is DictType => t !== 'priority');

type Field =
  | 'code'
  | 'name'
  | 'designation'
  | 'designation2'
  | 'parentQty'
  | 'blankType'
  | 'material'
  | 'materialGrade'
  | 'blankSize'
  | 'wallThickness'
  | 'cutLength'
  | 'partWeight'
  | 'blankWeight'
  | 'heatTreatment'
  | 'coating';

const FIELD_ALIASES: Record<Field, string[]> = {
  code: ['№ п/п', 'код'],
  name: ['наименование'],
  designation: ['обозначение'],
  designation2: ['обозначение (предыдущее)'],
  parentQty: ['дет из 1 шт'],
  blankType: ['тип'],
  material: ['материал'],
  materialGrade: ['марка'],
  blankSize: ['ф/s'],
  wallThickness: ['стенка'],
  cutLength: ['длина мм'],
  partWeight: ['масса на 1 дет кг'],
  blankWeight: ['масса кг'],
  heatTreatment: ['т/о'],
  coating: ['покрытие'],
};

interface SourceRow {
  row: number;
  code: string;
  name: string;
  designation: string;
  designation2: string;
  parentQty: number;
  blankType: string;
  material: string;
  materialGrade: string;
  blankSize: string;
  wallThickness: number;
  cutLength: number;
  partWeight: number;
  blankWeight: number;
  heatTreatment: boolean;
  coating: boolean;
  norm: string[];
  canonicalCode: string | null;
  kept: boolean;
  trash: boolean;
}

interface RefRow {
  table: 'launches' | 'workOrders' | 'printQueue' | 'queue';
  id: string | number | Date;
  code: string;
  to: string | null;
}

type DictMap = Map<DictType, Map<string, string>>;
type CatalogRow = {
  code: string;
  name: string;
  designation: string;
  designation2: string;
  parentQty: number;
  blankType: string;
  material: string;
  materialGrade: string;
  blankSize: string;
  wallThickness: number;
  cutLength: number;
  ppb: string;
  blankWeight: number;
  partWeight: number;
  cutting: boolean;
  heatTreatment: boolean;
  plasma: boolean;
  turning: boolean;
  milling: boolean;
  drilling: boolean;
  fitting: boolean;
  bending: boolean;
  coating: boolean;
  priority: string;
};

const warnings = new Map<string, number>();
const conflicts: string[] = [];

function warn(message: string): void {
  warnings.set(message, (warnings.get(message) ?? 0) + 1);
}

function normText(v: unknown): string {
  return normalizeDictValue(v);
}

function headerKey(v: string): string {
  return normText(v).toLowerCase().replace(/[.,]/g, '').replace(/\s+/g, ' ').trim();
}

function splitCode(code: string): string[] {
  return code.split(/[./]/).map((s) => s.trim()).filter(Boolean);
}

function cellText(sheet: SheetData, row: number, col: number | undefined): string {
  if (col === undefined) return '';
  return normText(mergedTopLeft(sheet, row, col));
}

function readNumber(sheet: SheetData, row: number, col: number | undefined, field: Field): number {
  const raw = cellText(sheet, row, col);
  if (!raw) return 0;
  const n = Number(raw.replace(/\s+/g, '').replace(',', '.'));
  if (!Number.isFinite(n)) {
    warn(`нечисловое значение ${field}: ${JSON.stringify(raw)} (строка ${row})`);
    return 0;
  }
  return roundSmart(n);
}

function readBool(sheet: SheetData, row: number, col: number | undefined): boolean {
  const raw = cellText(sheet, row, col).toUpperCase();
  return raw === '+' || raw === 'Д' || raw === 'ДА' || raw === '1';
}

function buildHeaderMap(sheet: SheetData): Record<Field, number | undefined> {
  const columns = new Map<string, number>();
  for (let col = 0; col <= 40; col++) {
    const parts = [
      ...new Set(
        [6, 7]
          .map((r) => headerKey(normText(mergedTopLeft(sheet, r, col))))
          .filter((v) => v && !/^\d+$/.test(v)),
      ),
    ];
    if (!parts.length) continue;
    columns.set(parts.join(' '), col);
  }
  if (!columns.size) throw new Error('не найдена строка заголовков (ожидались строки 6–7 листа «Продукция»)');
  const result = {} as Record<Field, number | undefined>;
  for (const field of Object.keys(FIELD_ALIASES) as Field[]) {
    result[field] = FIELD_ALIASES[field].map(headerKey).map((k) => columns.get(k)).find((v) => v !== undefined);
    if (result[field] === undefined && field !== 'code') {
      warn(`отсутствует столбец ${field} — используется значение по умолчанию`);
    }
  }
  return result;
}

function hasChildren(row: SourceRow, all: SourceRow[]): boolean {
  if (!row.norm.length) return false;
  return all.some(
    (other) =>
      other !== row &&
      other.norm.length > row.norm.length &&
      row.norm.every((part, i) => other.norm[i] === part),
  );
}

function fillScore(row: SourceRow): number {
  let score = 0;
  for (const value of [row.name, row.designation2, row.blankType, row.material, row.materialGrade, row.blankSize]) {
    if (value) score++;
  }
  for (const value of [row.parentQty, row.wallThickness, row.cutLength, row.partWeight, row.blankWeight]) {
    if (value !== 0) score++;
  }
  if (row.heatTreatment) score++;
  if (row.coating) score++;
  return score;
}

const DRIFT_FIELDS = [
  'designation2',
  'parentQty',
  'blankType',
  'material',
  'materialGrade',
  'blankSize',
  'wallThickness',
  'cutLength',
  'partWeight',
  'blankWeight',
  'heatTreatment',
  'coating',
] as const;

function driftValue(row: SourceRow, field: (typeof DRIFT_FIELDS)[number]): string {
  const value = row[field];
  return typeof value === 'string' ? normText(value) : String(value);
}

async function loadDictMaps(): Promise<DictMap> {
  const rows = await prisma.dictionaryValue.findMany({ where: { type: { in: [...IMPORT_DICT_TYPES] } } });
  const maps = new Map<DictType, Map<string, string>>() as DictMap;
  for (const type of IMPORT_DICT_TYPES) maps.set(type, new Map());
  for (const row of rows) {
    const type = row.type as DictType;
    const map = maps.get(type);
    if (!map) continue;
    map.set(headerKey(row.value), row.value);
    for (const synonym of row.synonyms) map.set(headerKey(synonym), row.value);
  }
  return maps;
}

function resolveDictValue(type: DictType, raw: string, maps: DictMap, unknown: Set<string>): string {
  const norm = normText(raw).replace(/\s*\/\s*/g, '/');
  if (!norm) return '';
  const map = maps.get(type)!;
  const whole = map.get(headerKey(norm));
  if (whole) return whole;
  if (norm.includes('/')) {
    const parts = norm.split('/').map((p) => p.trim()).filter(Boolean);
    const resolved = parts.map((p) => {
      const hit = map.get(headerKey(p));
      if (hit) return hit;
      unknown.add(`${type}\u0000${p}`);
      return p;
    });
    return resolved.join('/');
  }
  unknown.add(`${type}\u0000${norm}`);
  return norm;
}

function toCatalogRow(row: SourceRow, maps: DictMap, unknown: Set<string>): CatalogRow {
  return {
    code: row.code,
    name: row.name,
    designation: row.designation,
    designation2: row.designation2,
    parentQty: row.parentQty,
    blankType: resolveDictValue('blankType', row.blankType, maps, unknown),
    material: resolveDictValue('material', row.material, maps, unknown),
    materialGrade: resolveDictValue('materialGrade', row.materialGrade, maps, unknown),
    blankSize: resolveDictValue('blankSize', row.blankSize, maps, unknown),
    wallThickness: row.wallThickness,
    cutLength: row.cutLength,
    ppb: '',
    blankWeight: row.blankWeight,
    partWeight: row.partWeight,
    cutting: false,
    heatTreatment: row.heatTreatment,
    plasma: false,
    turning: false,
    milling: false,
    drilling: false,
    fitting: false,
    bending: false,
    coating: row.coating,
    priority: '',
  };
}

async function applyImport(catalogRows: CatalogRow[], edges: Array<{ parentCode: string; childCode: string; qty: number }>, refs: RefRow[]): Promise<void> {
  await prisma.$transaction(
    async (tx) => {
      await tx.productDocLink.deleteMany({});
      await tx.bomLink.deleteMany({});
      await tx.catalog.create({
        data: {
          ...catalogRows[0],
          code: TEMP_CODE,
          name: 'Временная строка импорта',
          designation: '',
          designation2: '',
        },
      });
      for (const ref of refs) {
        const data = { partCode: TEMP_CODE };
        if (ref.table === 'launches') await tx.launches.update({ where: { id: String(ref.id) }, data });
        if (ref.table === 'workOrders') await tx.workOrders.update({ where: { number: String(ref.id) }, data });
        if (ref.table === 'printQueue') await tx.printQueue.update({ where: { id: ref.id as Date }, data });
        if (ref.table === 'queue') await tx.queue.update({ where: { id: Number(ref.id) }, data: { code: TEMP_CODE } });
      }
      await tx.catalog.deleteMany({ where: { code: { not: TEMP_CODE } } });
      for (let i = 0; i < catalogRows.length; i += 500) {
        await tx.catalog.createMany({ data: catalogRows.slice(i, i + 500) });
      }
      for (const ref of refs) {
        if (!ref.to) continue;
        const data = { partCode: ref.to };
        if (ref.table === 'launches') await tx.launches.update({ where: { id: String(ref.id) }, data });
        if (ref.table === 'workOrders') await tx.workOrders.update({ where: { number: String(ref.id) }, data });
        if (ref.table === 'printQueue') await tx.printQueue.update({ where: { id: ref.id as Date }, data });
        if (ref.table === 'queue') await tx.queue.update({ where: { id: Number(ref.id) }, data: { code: ref.to } });
      }
      await tx.catalog.delete({ where: { code: TEMP_CODE } });
      for (let i = 0; i < edges.length; i += 500) {
        await tx.bomLink.createMany({ data: edges.slice(i, i + 500) });
      }
    },
    { timeout: 300000 },
  );
}

async function main(): Promise<void> {
  if (!fs.existsSync(FILE)) throw new Error(`файл не найден: ${FILE}`);
  console.log(`Режим: ${APPLY ? 'APPLY (запись в БД)' : 'DRY (без записи)'}`);
  console.log(`Файл: ${FILE}`);

  const entries = readZipEntries(FILE);
  const sheetRef = listSheets(entries).find((s) => s.name.startsWith('Продукц'));
  if (!sheetRef) throw new Error('нет листа «Продукция»');
  const shared = parseSharedStrings(entries.get('xl/sharedStrings.xml')?.toString('utf8') ?? '');
  const sheet = parseSheetXml(entries.get(sheetXmlPath(entries, sheetRef.rid))!.toString('utf8'), shared);
  const header = buildHeaderMap(sheet);
  if (header.code === undefined) throw new Error('не найден обязательный столбец «Код» (№ п/п)');
  console.log(`Лист: ${sheetRef.name}, строк: ${sheet.maxRow}, колонка кода: ${colLetter(header.code)}`);

  const rows: SourceRow[] = [];
  for (const rn of [...sheet.rows.keys()].sort((a, b) => a - b)) {
    if (rn < 8) continue;
    const code = cellText(sheet, rn, header.code);
    const codeKey = headerKey(code);
    if (!code || codeKey === 'п/п' || codeKey === '№ п/п') continue;
    rows.push({
      row: rn,
      code,
      name: cellText(sheet, rn, header.name),
      designation: cellText(sheet, rn, header.designation),
      designation2: cellText(sheet, rn, header.designation2),
      parentQty: readNumber(sheet, rn, header.parentQty, 'parentQty'),
      blankType: cellText(sheet, rn, header.blankType),
      material: cellText(sheet, rn, header.material),
      materialGrade: cellText(sheet, rn, header.materialGrade),
      blankSize: cellText(sheet, rn, header.blankSize),
      wallThickness: readNumber(sheet, rn, header.wallThickness, 'wallThickness'),
      cutLength: readNumber(sheet, rn, header.cutLength, 'cutLength'),
      partWeight: readNumber(sheet, rn, header.partWeight, 'partWeight'),
      blankWeight: readNumber(sheet, rn, header.blankWeight, 'blankWeight'),
      heatTreatment: readBool(sheet, rn, header.heatTreatment),
      coating: readBool(sheet, rn, header.coating),
      norm: splitCode(code),
      canonicalCode: null,
      kept: true,
      trash: false,
    });
  }
  console.log(`Строк данных с кодом: ${rows.length}`);

  const sourceByNorm = new Map<string, SourceRow>();
  for (const row of rows) {
    const key = row.norm.join('/');
    if (!sourceByNorm.has(key)) sourceByNorm.set(key, row);
  }
  for (const row of rows) {
    if (row.designation === '-' || (!row.designation && !hasChildren(row, rows))) {
      row.kept = false;
      row.trash = true;
    }
  }

  const merged: string[] = [];
  const groupDrift: string[] = [];
  const groups = new Map<string, SourceRow[]>();
  for (const row of rows) {
    const d = normText(row.designation);
    const key = d && d !== '-' ? `${d}\u0000${normText(row.name)}` : `@${row.code}`;
    const list = groups.get(key) ?? [];
    list.push(row);
    groups.set(key, list);
  }
  for (const [key, group] of groups) {
    if (key.startsWith('@')) {
      group[0].canonicalCode = group[0].kept ? group[0].code : null;
      continue;
    }
    const winner = [...group].filter((r) => r.kept).sort((a, b) => fillScore(b) - fillScore(a) || a.row - b.row)[0];
    if (!winner) {
      for (const row of group) row.canonicalCode = null;
      continue;
    }
    for (const row of group) {
      if (row === winner) {
        row.canonicalCode = row.code;
      } else {
        row.kept = false;
        row.canonicalCode = winner.code;
        merged.push(`${row.code} (строка ${row.row}) → ${winner.code} (строка ${winner.row})`);
        const diff = DRIFT_FIELDS.filter((f) => driftValue(row, f) !== driftValue(winner, f));
        if (diff.length) {
          groupDrift.push(
            `группа «${winner.designation}»: победитель ${winner.code} (строка ${winner.row}), ` +
              `дубль ${row.code} (строка ${row.row}) — различаются поля: ${diff.join(', ')}`,
          );
        }
      }
    }
  }

  const seenCodes = new Set<string>();
  let dupCodes = 0;
  for (const row of rows) {
    if (!row.kept) continue;
    if (seenCodes.has(row.code)) {
      row.kept = false;
      row.canonicalCode = null;
      dupCodes++;
      conflicts.push(`дублирующийся код канонической строки: ${row.code} (строка ${row.row})`);
    } else {
      seenCodes.add(row.code);
    }
  }
  const keptRows = rows.filter((r) => r.kept);
  for (const row of rows) {
    if (row.kept) continue;
    if (row.canonicalCode) continue;
    for (let n = row.norm.length - 1; n > 0; n--) {
      const ancestor = sourceByNorm.get(row.norm.slice(0, n).join('/'));
      if (ancestor?.canonicalCode) {
        row.canonicalCode = ancestor.canonicalCode;
        break;
      }
    }
  }
  const removed = rows.filter((r) => r.trash);

  const edges = new Map<string, { parentCode: string; childCode: string; qty: number }>();
  let zeroQty = 0;
  for (const row of rows.filter((r) => r.kept)) {
    if (row.norm.length < 2) continue;
    const parent = sourceByNorm.get(row.norm.slice(0, -1).join('/'));
    if (!parent || parent.trash) continue;
    const parentCode = parent.canonicalCode;
    if (!parentCode || !row.canonicalCode) continue;
    if (parentCode === row.canonicalCode) continue;
    const key = `${parentCode}\u0000${row.canonicalCode}`;
    const qty = row.parentQty;
    if (qty === 0) zeroQty++;
    if (edges.has(key)) {
      const previous = edges.get(key)!;
      if (previous.qty !== qty) warn(`разное qty для ${parentCode} → ${row.canonicalCode}: ${previous.qty} и ${qty}`);
      continue;
    }
    edges.set(key, { parentCode, childCode: row.canonicalCode, qty });
  }
  if (zeroQty) warn(`рёбер с qty=0 (пустой или нулевой parentQty строки-ребёнка): ${zeroQty}`);
  const bomEdges = [...edges.values()];

  const existingCodes = await prisma.catalog.findMany({ select: { code: true } });
  const [launches, workOrders, printQueue, queue] = await Promise.all([
    prisma.launches.findMany({ select: { id: true, partCode: true } }),
    prisma.workOrders.findMany({ select: { number: true, partCode: true } }),
    prisma.printQueue.findMany({ select: { id: true, partCode: true } }),
    prisma.queue.findMany({ select: { id: true, code: true } }),
  ]);
  const refs: RefRow[] = [
    ...launches.map((r) => ({ table: 'launches' as const, id: r.id, code: r.partCode, to: null as string | null })),
    ...workOrders.map((r) => ({ table: 'workOrders' as const, id: r.number, code: r.partCode, to: null as string | null })),
    ...printQueue.map((r) => ({ table: 'printQueue' as const, id: r.id, code: r.partCode, to: null as string | null })),
    ...queue.map((r) => ({ table: 'queue' as const, id: r.id, code: r.code, to: null as string | null })),
  ];
  const remaps: string[] = [];
  for (const ref of refs) {
    if (seenCodes.has(ref.code)) {
      ref.to = ref.code;
      continue;
    }
    const source = rows.find((r) => r.code === ref.code);
    const target = source?.canonicalCode ?? null;
    if (target && seenCodes.has(target)) {
      ref.to = target;
      remaps.push(`${ref.table}:${ref.id} ${ref.code} → ${target}`);
    } else {
      conflicts.push(`бизнес-ссылка ${ref.table}:${ref.id} на код ${ref.code} без канонического аналога`);
    }
  }
  if (seenCodes.has(TEMP_CODE)) conflicts.push(`в импорте есть код ${TEMP_CODE}, зарезервированный для временной строки`);

  let maps = await loadDictMaps();
  const unknown = new Set<string>();
  const catalogRows = keptRows.map((r) => toCatalogRow(r, maps, unknown));
  if (APPLY && unknown.size) {
    for (const entry of unknown) {
      const [type, value] = entry.split('\u0000') as [DictType, string];
      const result = await resolveOrCreate(type, value);
      if (result.created) warn(`создано значение словаря ${type}: ${result.value}`);
    }
    maps = await loadDictMaps();
    unknown.clear();
    for (let i = 0; i < keptRows.length; i++) {
      catalogRows[i] = toCatalogRow(keptRows[i], maps, unknown);
    }
  } else if (unknown.size) {
    for (const entry of unknown) {
      const [type, value] = entry.split('\u0000') as [DictType, string];
      warn(`словарь ${type}: значение "${value}" не найдено (при --apply будет создано активным)`);
    }
  }

  const bomExistsRows = await prisma.$queryRaw<Array<{ exists: boolean }>>`
    SELECT EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'BomLink') AS exists
  `;
  const bomTableExists = Boolean(bomExistsRows[0]?.exists);
  if (!bomTableExists) conflicts.push('таблица BomLink отсутствует в БД — перед --apply применить миграцию prisma migrate deploy');
  const docLinksBefore = await prisma.productDocLink.count();
  const counts = {
    sourceRows: rows.length,
    created: catalogRows.length,
    merged: merged.length,
    removed: removed.length,
    dupCodes,
    groupDrift: groupDrift.length,
    containers: rows.filter((r) => r.kept && !r.designation && hasChildren(r, rows)).length,
    bomEdges: bomEdges.length,
    remaps: remaps.length,
    docLinksBefore,
    catalogBefore: existingCodes.length,
    launches: launches.length,
    workOrders: workOrders.length,
    printQueue: printQueue.length,
    queue: queue.length,
  };

  if (APPLY && conflicts.length) throw new Error(`применение заблокировано конфликтами (${conflicts.length}) — см. отчёт`);
  if (APPLY) await applyImport(catalogRows, bomEdges, refs);

  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const reportPath = path.join(ARTIFACTS, `catalog-bom-f3-${stamp}.md`);
  fs.mkdirSync(ARTIFACTS, { recursive: true });
  const lines: string[] = [
    '# F3 — импорт номенклатуры Catalog + BOM',
    '',
    `- режим: ${APPLY ? 'apply' : 'dry'}`,
    `- файл: ${FILE}`,
    `- лист: ${sheetRef.name}`,
    `- строк данных с кодом: ${counts.sourceRows}`,
    `- создано Catalog: ${counts.created}`,
    `- слито строк (дубли по designation + name): ${counts.merged}`,
    `- удалено строк (мусор): ${counts.removed}`,
    `- контейнеров сохранено: ${counts.containers}`,
    `- рёбер BOM: ${counts.bomEdges}`,
    `- ремапов бизнес-ссылок: ${counts.remaps}`,
    `- конфликтов (блокируют --apply): ${conflicts.length}`,
    `- расхождений в группах дедупа (не блокируют): ${counts.groupDrift}`,
    `- предупреждений (типов/событий): ${warnings.size}/${[...warnings.values()].reduce((a, b) => a + b, 0)}`,
    `- Catalog до: ${counts.catalogBefore}`,
    `- ProductDocLink до: ${counts.docLinksBefore} (снимается в транзакции, восстанавливается npm run docs:import)`,
    `- Launches/WorkOrders/PrintQueue/Queue: ${counts.launches}/${counts.workOrders}/${counts.printQueue}/${counts.queue}`,
    `- BomLink в БД: ${bomTableExists ? 'есть' : 'нет'}`,
    '',
    '## Сверка строк',
    '',
    `${counts.created} + ${counts.merged} + ${counts.removed} + ${counts.dupCodes} = ${counts.created + counts.merged + counts.removed + counts.dupCodes} (ожидается ${counts.sourceRows})`,
    '',
    '## Слитые дубли',
    '',
    ...(merged.length ? merged.map((s) => `- ${s}`) : ['- нет']),
    '',
    '## Удалённый мусор',
    '',
    ...(removed.length ? removed.map((r) => `- ${r.code} — ${r.designation || '(пусто)'}, строка ${r.row}, ремап → ${r.canonicalCode ?? 'нет'}`) : ['- нет']),
    '',
    '## Конфликты',
    '',
    ...(conflicts.length ? conflicts.map((s) => `- ${s}`) : ['- нет']),
    '',
    '## Расхождения внутри групп дедупа (не блокируют --apply)',
    '',
    ...(groupDrift.length ? groupDrift.map((s) => `- ${s}`) : ['- нет']),
    '',
    '## Предупреждения',
    '',
    ...([...warnings.entries()].length ? [...warnings.entries()].map(([s, n]) => `- ×${n}: ${s}`) : ['- нет']),
    '',
    '## Ремапы бизнес-ссылок',
    '',
    ...(remaps.length ? remaps.map((s) => `- ${s}`) : ['- нет']),
    '',
    '## Рёбра BOM (первые 50)',
    '',
    ...bomEdges.slice(0, 50).map((e) => `- ${e.parentCode} → ${e.childCode}: ${e.qty}`),
    '',
    '## Порядок применения',
    '',
    '1. снять ProductDocLink;',
    '2. перевести бизнес-ссылки на временную строку и заменить Catalog/BomLink в одной транзакции;',
    '3. вернуть бизнес-ссылки на канонические коды и удалить временную строку;',
    '4. восстановить КД: npm run docs:import.',
  ];
  fs.writeFileSync(reportPath, lines.join('\n') + '\n', 'utf8');
  console.log(`Создано: ${counts.created}, слито: ${counts.merged}, удалено: ${counts.removed}, BOM: ${counts.bomEdges}`);
  console.log(`Конфликты: ${conflicts.length}, предупреждения: ${warnings.size}`);
  console.log(`Отчёт: ${reportPath}`);
  if (conflicts.length) console.log('ВНИМАНИЕ: конфликты блокируют --apply');
}

main()
  .catch((e) => {
    console.error('Импорт не удался:', (e as Error).message);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
