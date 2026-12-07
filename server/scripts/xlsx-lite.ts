import fs from 'node:fs';
import zlib from 'node:zlib';

export class XlsxError extends Error {}

export interface RawCell {
  col: number;
  val: string;
}

export interface MergeRange {
  r1: number;
  c1: number;
  r2: number;
  c2: number;
}

export interface SheetData {
  rows: Map<number, RawCell[]>;
  merges: MergeRange[];
  maxRow: number;
}

export interface SheetRef {
  name: string;
  rid: string;
}

function decodeXml(s: string): string {
  return s
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&#x([0-9a-fA-F]+);/g, (_, h: string) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, d: string) => String.fromCodePoint(Number(d)))
    .replace(/&amp;/g, '&');
}

export function colIndex(ref: string): number {
  let n = 0;
  for (let i = 0; i < ref.length; i++) {
    const ch = ref.charCodeAt(i);
    if (ch < 65 || ch > 90) break;
    n = n * 26 + (ch - 64);
  }
  return n - 1;
}

export function colLetter(idx: number): string {
  let s = '';
  let n = idx + 1;
  while (n > 0) {
    const m = (n - 1) % 26;
    s = String.fromCharCode(65 + m) + s;
    n = Math.floor((n - 1) / 26);
  }
  return s;
}

export function readZipEntries(filePath: string): Map<string, Buffer> {
  let data: Buffer;
  try {
    data = fs.readFileSync(filePath);
  } catch (e) {
    throw new XlsxError(`не удалось прочитать файл: ${filePath} (${(e as Error).message})`);
  }
  let eocd = -1;
  for (let i = data.length - 22; i >= 0; i--) {
    if (data.readUInt32LE(i) === 0x06054b50) {
      eocd = i;
      break;
    }
  }
  if (eocd < 0) throw new XlsxError('не найдена EOCD-запись ZIP — файл не является xlsx/xlsm');
  const cdOffset = data.readUInt32LE(eocd + 16);
  const cdSize = data.readUInt32LE(eocd + 12);
  const entries = new Map<string, Buffer>();
  let p = cdOffset;
  const end = cdOffset + cdSize;
  while (p + 46 <= end) {
    if (data.readUInt32LE(p) !== 0x02014b50) break;
    const method = data.readUInt16LE(p + 10);
    const compSize = data.readUInt32LE(p + 20);
    const nameLen = data.readUInt16LE(p + 28);
    const extraLen = data.readUInt16LE(p + 30);
    const commentLen = data.readUInt16LE(p + 32);
    const localOffset = data.readUInt32LE(p + 42);
    const name = data.subarray(p + 46, p + 46 + nameLen).toString('utf8');
    const lh = localOffset;
    if (lh + 30 > data.length) throw new XlsxError(`повреждённая ZIP-запись: ${name}`);
    const ln = data.readUInt16LE(lh + 26);
    const le = data.readUInt16LE(lh + 28);
    const dataStart = lh + 30 + ln + le;
    const comp = data.subarray(dataStart, dataStart + compSize);
    const raw = method === 8 ? zlib.inflateRawSync(comp) : method === 0 ? comp : Buffer.from('');
    entries.set(name, raw);
    p += 46 + nameLen + extraLen + commentLen;
  }
  if (!entries.has('xl/workbook.xml')) {
    throw new XlsxError('в архиве нет xl/workbook.xml — это не xlsx/xlsm');
  }
  return entries;
}

export function listSheets(entries: Map<string, Buffer>): SheetRef[] {
  const wb = entries.get('xl/workbook.xml')!.toString('utf8');
  return Array.from(wb.matchAll(/<sheet[^>]*name="([^"]+)"[^>]*r:id="([^"]+)"/g)).map((m) => ({
    name: decodeXml(m[1]),
    rid: m[2],
  }));
}

export function sheetXmlPath(entries: Map<string, Buffer>, rid: string): string {
  const relsPath = 'xl/_rels/workbook.xml.rels';
  const rels = entries.get(relsPath)?.toString('utf8');
  if (!rels) throw new XlsxError(`нет ${relsPath} — невозможно определить файл листа`);
  for (const tag of rels.matchAll(/<Relationship\b[^>]*\/?>/g)) {
    const id = /\bId="([^"]+)"/.exec(tag[0])?.[1];
    if (id !== rid) continue;
    const target = /\bTarget="([^"]+)"/.exec(tag[0])?.[1];
    if (!target) break;
    return target.startsWith('/') ? target.slice(1) : `xl/${target}`;
  }
  throw new XlsxError(`не найден Relationship для ${rid} в ${relsPath}`);
}

class ExcelSheetTargetError extends XlsxError {
  constructor(rid: string) {
    super(`не найден Relationship для ${rid} в workbook.xml.rels`);
  }
}

export function parseSharedStrings(xml: string): string[] {
  const list: string[] = [];
  const siRe = /<si>([\s\S]*?)<\/si>/g;
  let m: RegExpExecArray | null;
  while ((m = siRe.exec(xml))) {
    let s = '';
    const tRe = /<t[^>]*>([\s\S]*?)<\/t>/g;
    let tm: RegExpExecArray | null;
    while ((tm = tRe.exec(m[1]))) s += tm[1];
    list.push(decodeXml(s));
  }
  return list;
}

export function parseSheetXml(xml: string, shared: string[]): SheetData {
  const rows = new Map<number, RawCell[]>();
  const rowRe = /<row[^>]*r="(\d+)"[^>]*>([\s\S]*?)<\/row>/g;
  const cellRe = /<c[^>]*?r="([A-Z]+)\d+"([^>]*)>([\s\S]*?)<\/c>/g;
  let maxRow = 0;
  let rm: RegExpExecArray | null;
  while ((rm = rowRe.exec(xml))) {
    const rn = Number(rm[1]);
    if (rn > maxRow) maxRow = rn;
    const cells: RawCell[] = [];
    const body = rm[2];
    let cm: RegExpExecArray | null;
    cellRe.lastIndex = 0;
    while ((cm = cellRe.exec(body))) {
      const attrs = cm[2];
      const content = cm[3];
      let val = '';
      const v = /<v>([\s\S]*?)<\/v>/.exec(content);
      const isInline = /<is>([\s\S]*?)<\/is>/.exec(content);
      if (attrs.includes('t="s"') && v) {
        val = shared[Number(v[1])] ?? '';
      } else if (attrs.includes('t="inlineStr"') && isInline) {
        const t = /<t[^>]*>([\s\S]*?)<\/t>/.exec(isInline[1]);
        val = t ? decodeXml(t[1]) : '';
      } else if (v) {
        val = decodeXml(v[1]);
      }
      cells.push({ col: colIndex(cm[1]), val });
    }
    rows.set(rn, cells);
  }
  const merges: MergeRange[] = [];
  const mergeRe = /<mergeCell ref="([^"]+)"/g;
  let mm: RegExpExecArray | null;
  while ((mm = mergeRe.exec(xml))) {
    const g = /^([A-Z]+)(\d+):([A-Z]+)(\d+)$/.exec(mm[1]);
    if (g) {
      merges.push({ c1: colIndex(g[1]), r1: Number(g[2]), c2: colIndex(g[3]), r2: Number(g[4]) });
    }
  }
  return { rows, merges, maxRow };
}

export function ownCell(sheet: SheetData, row: number, col: number): string | undefined {
  const cells = sheet.rows.get(row);
  if (!cells) return undefined;
  const c = cells.find((x) => x.col === col);
  return c ? c.val : undefined;
}

export function mergedTopLeft(sheet: SheetData, row: number, col: number): string | undefined {
  const own = ownCell(sheet, row, col);
  if (own !== undefined) return own;
  for (const m of sheet.merges) {
    if (row >= m.r1 && row <= m.r2 && col >= m.c1 && col <= m.c2) {
      return ownCell(sheet, m.r1, m.c1);
    }
  }
  return undefined;
}
