import { Router } from 'express';
import { prisma } from '../lib/prisma';
import { requireAuth } from '../middleware/auth';
import { queryStr } from '../lib/request';
import { roundSmart } from '../lib/round';

const router = Router();

export interface BomNode {
  code: string;
  name: string;
  designation: string;
  qty: number | null;
  hasChildren: boolean;
}

type CatalogPick = { code: string; name: string; designation: string | null };

function toNode(part: CatalogPick, qty: number | null, hasChildren: boolean): BomNode {
  return {
    code: part.code,
    name: part.name || '',
    designation: part.designation || '',
    qty: qty == null ? null : roundSmart(Number(qty)),
    hasChildren,
  };
}

async function codesWithChildren(codes: string[]): Promise<Set<string>> {
  if (codes.length === 0) return new Set();
  const rows = await prisma.bomLink.findMany({
    where: { parentCode: { in: codes } },
    select: { parentCode: true },
    distinct: ['parentCode'],
  });
  return new Set(rows.map((r) => r.parentCode));
}

async function findPartOr404(code: string, res: { status: (n: number) => { json: (b: unknown) => void } }): Promise<CatalogPick | null> {
  const part = await prisma.catalog.findUnique({
    where: { code },
    select: { code: true, name: true, designation: true },
  });
  if (!part) {
    res.status(404).json({ error: 'Позиция не найдена' });
    return null;
  }
  return part;
}

router.get('/roots', requireAuth('master', 'shift'), async (_req, res) => {
  const roots = await prisma.catalog.findMany({
    where: { bomChildren: { none: {} } },
    select: { code: true, name: true, designation: true },
    orderBy: [{ designation: 'asc' }, { name: 'asc' }, { code: 'asc' }],
  });
  const withChildren = await codesWithChildren(roots.map((r) => r.code));
  res.json(roots.map((r) => toNode(r, null, withChildren.has(r.code))));
});

router.get('/children', requireAuth('master', 'shift'), async (req, res) => {
  const code = queryStr(req, 'code');
  if (!code) {
    res.status(400).json({ error: 'Не указан code' });
    return;
  }
  const part = await findPartOr404(code, res);
  if (!part) return;

  const links = await prisma.bomLink.findMany({
    where: { parentCode: code },
    include: { child: { select: { code: true, name: true, designation: true } } },
    orderBy: [{ child: { designation: 'asc' } }, { child: { name: 'asc' } }, { childCode: 'asc' }],
  });
  const withChildren = await codesWithChildren(links.map((l) => l.childCode));
  res.json(links.map((l) => toNode(l.child, l.qty, withChildren.has(l.childCode))));
});

router.get('/parents', requireAuth('master', 'shift'), async (req, res) => {
  const code = queryStr(req, 'code');
  if (!code) {
    res.status(400).json({ error: 'Не указан code' });
    return;
  }
  const part = await findPartOr404(code, res);
  if (!part) return;

  const links = await prisma.bomLink.findMany({
    where: { childCode: code },
    include: { parent: { select: { code: true, name: true, designation: true } } },
    orderBy: [{ parent: { designation: 'asc' } }, { parent: { name: 'asc' } }, { parentCode: 'asc' }],
  });
  const withChildren = await codesWithChildren(links.map((l) => l.parentCode));
  res.json(links.map((l) => toNode(l.parent, l.qty, withChildren.has(l.parentCode))));
});

interface BomTreeNode extends BomNode {
  children: BomTreeNode[];
}

async function buildTree(code: string, linkQty: number | null, depth: number, path: Set<string>): Promise<BomTreeNode | null> {
  const part = await prisma.catalog.findUnique({
    where: { code },
    select: { code: true, name: true, designation: true },
  });
  if (!part) return null;

  const childLinks = await prisma.bomLink.findMany({
    where: { parentCode: code },
    include: { child: { select: { code: true, name: true, designation: true } } },
    orderBy: [{ child: { designation: 'asc' } }, { child: { name: 'asc' } }, { childCode: 'asc' }],
  });
  const hasChildren = childLinks.length > 0;
  const node: BomTreeNode = { ...toNode(part, linkQty, hasChildren), children: [] };

  if (depth <= 0 || !hasChildren) return node;
  if (path.has(code)) return node; // цикл: не углубляем

  const nextPath = new Set(path);
  nextPath.add(code);
  for (const link of childLinks) {
    if (nextPath.has(link.childCode)) {
      node.children.push({ ...toNode(link.child, link.qty, false), children: [] });
      continue;
    }
    const child = await buildTree(link.childCode, link.qty, depth - 1, nextPath);
    if (child) node.children.push(child);
  }
  return node;
}

router.get('/tree', requireAuth('master', 'shift'), async (req, res) => {
  const code = queryStr(req, 'code');
  if (!code) {
    res.status(400).json({ error: 'Не указан code' });
    return;
  }
  const part = await findPartOr404(code, res);
  if (!part) return;

  const rawDepth = queryStr(req, 'depth');
  const parsed = rawDepth == null || rawDepth === '' ? 1 : Number(rawDepth);
  const depth = Number.isFinite(parsed) ? Math.min(10, Math.max(1, Math.floor(parsed))) : 1;

  const tree = await buildTree(code, null, depth, new Set());
  res.json(tree);
});

export default router;
