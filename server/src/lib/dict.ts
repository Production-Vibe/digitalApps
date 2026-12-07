import { DictionaryValue } from '@prisma/client';
import { prisma } from './prisma';

export const DICT_TYPES = ['blankType', 'material', 'materialGrade', 'blankSize', 'priority'] as const;
export type DictType = (typeof DICT_TYPES)[number];

export const DICT_LABELS: Record<DictType, string> = {
  blankType: 'вид заготовки',
  material: 'материал',
  materialGrade: 'марка материала',
  blankSize: 'размер заготовки',
  priority: 'приоритет',
};

export function isDictField(f: string): f is DictType {
  return (DICT_TYPES as readonly string[]).includes(f);
}

export function normalizeDictValue(v: unknown): string {
  return String(v ?? '').trim().replace(/\s+/g, ' ');
}

const getValues = (type: DictType) => prisma.dictionaryValue.findMany({ where: { type } });

export async function listActive(type: DictType): Promise<DictionaryValue[]> {
  const rows = await getValues(type);
  return rows
    .filter((r) => r.isActive)
    .sort((a, b) => (a.sort - b.sort) || a.value.localeCompare(b.value, 'ru'));
}

function matchValue(rows: DictionaryValue[], norm: string): string | null {
  for (const r of rows) {
    if (!r.isActive) continue;
    if (normalizeDictValue(r.value) === norm) return r.value;
    if (r.synonyms.some((s) => normalizeDictValue(s) === norm)) return r.value;
  }
  return null;
}

export async function toCanonical(type: DictType, raw: unknown): Promise<string | null> {
  const norm = normalizeDictValue(raw).replace(/\s*\/\s*/g, '/');
  if (!norm) return '';
  const rows = await getValues(type);
  const whole = matchValue(rows, norm);
  if (whole !== null) return whole;
  for (const r of rows) {
    if (r.isActive) continue;
    if (normalizeDictValue(r.value) === norm) return null;
    if (r.synonyms.some((s) => normalizeDictValue(s) === norm)) return null;
  }
  if (!norm.includes('/')) return null;
  const parts = norm.split('/').map((p) => normalizeDictValue(p));
  if (parts.every((p) => p === '')) return null;
  for (const p of parts) {
    if (p === '') continue;
    if (matchValue(rows, p) === null) return null;
  }
  return parts.join('/');
}

export async function resolveOrCreate(type: DictType, raw: unknown): Promise<{ value: string; created: boolean }> {
  const norm = normalizeDictValue(raw);
  if (!norm) return { value: '', created: false };
  const rows = await getValues(type);
  const whole = matchValue(rows, norm);
  if (whole !== null) return { value: whole, created: false };
  const created = await prisma.dictionaryValue.upsert({
    where: { type_value: { type, value: norm } },
    update: { isActive: true },
    create: { type, value: norm, synonyms: [] },
  });
  return { value: created.value, created: true };
}
