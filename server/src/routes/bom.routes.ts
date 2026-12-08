import { Router } from 'express';
import { prisma } from '../lib/prisma';
import { requireAuth } from '../middleware/auth';
import { queryStr } from '../lib/request';
import { roundSmart } from '../lib/round';
import { splitCode } from '../lib/catalog-tree';

const router = Router();

export interface BomNode {
  code: string;
  name: string;
  designation: string;
  qty: number | null;
  hasChildren: boolean;
}

interface BomTreeNode extends BomNode {
  children: BomTreeNode[];
}

function compareSegments(a: string, b: string): number {
  const na = Number(a);
  const nb = Number(b);
  if (!Number.isNaN(na) && !Number.isNaN(nb)) return na - nb;
  return a.localeCompare(b, 'ru', { numeric: true });
}

function sortByCode(nodes: { code: string }[]): void {
  nodes.sort((a, b) => {
    const segsA = splitCode(a.code);
    const segsB = splitCode(b.code);
    return compareSegments(segsA[segsA.length - 1] || '', segsB[segsB.length - 1] || '');
  });
}

async function fetchNonContainerParentCodes(): Promise<Set<string>> {
  const parents = await prisma.catalog.findMany({
    where: { designation: { not: '' } },
    select: { code: true },
  });
  return new Set(parents.map((c) => c.code));
}

async function computeHasChildren(codes: string[]): Promise<Set<string>> {
  if (codes.length === 0) return new Set();
  const links = await prisma.bomLink.findMany({
    where: { parentCode: { in: codes } },
    include: {
      child: { select: { designation: true } },
    },
  });
  const has = new Set<string>();
  for (const l of links) {
    if (l.child.designation !== '') {
      has.add(l.parentCode);
    }
  }
  return has;
}

async function getBomChildren(parentCode: string): Promise<BomNode[]> {
  const links = await prisma.bomLink.findMany({
    where: { parentCode },
    include: {
      child: { select: { code: true, name: true, designation: true } },
    },
  });
  const children = links
    .filter((l) => l.child.designation !== '')
    .map((l) => ({
      code: l.child.code,
      name: l.child.name,
      designation: l.child.designation,
      qty: roundSmart(l.qty),
      hasChildren: false,
    }));
  sortByCode(children);
  const has = await computeHasChildren(children.map((c) => c.code));
  return children.map((c) => ({ ...c, hasChildren: has.has(c.code) }));
}

async function fetchCatalogItem(code: string): Promise<{ code: string; name: string; designation: string } | null> {
  return prisma.catalog.findUnique({
    where: { code },
    select: { code: true, name: true, designation: true },
  });
}

router.get('/roots', requireAuth('master', 'shift'), async (_req, res) => {
  const parentCodes = await fetchNonContainerParentCodes();
  const childLinks = await prisma.bomLink.findMany({
    where: { parentCode: { in: [...parentCodes] } },
    select: { childCode: true },
  });
  const realChildCodes = new Set(childLinks.map((l) => l.childCode));

  const all = await prisma.catalog.findMany({
    where: { designation: { not: '' } },
    select: { code: true, name: true, designation: true },
  });

  const roots = all
    .filter((c) => !realChildCodes.has(c.code))
    .map((c) => ({
      code: c.code,
      name: c.name,
      designation: c.designation,
      qty: null,
      hasChildren: false,
    }));
  sortByCode(roots);
  const has = await computeHasChildren(roots.map((c) => c.code));
  res.json(roots.map((c) => ({ ...c, hasChildren: has.has(c.code) })));
});

router.get('/children', requireAuth('master', 'shift'), async (req, res) => {
  const code = queryStr(req, 'code');
  if (!code) {
    res.status(400).json({ error: 'Не указан code' });
    return;
  }

  const item = await fetchCatalogItem(code);
  if (!item || item.designation === '') {
    res.status(404).json({ error: 'Позиция не найдена' });
    return;
  }

  res.json(await getBomChildren(code));
});

router.get('/parents', requireAuth('master', 'shift'), async (req, res) => {
  const code = queryStr(req, 'code');
  if (!code) {
    res.status(400).json({ error: 'Не указан code' });
    return;
  }

  const item = await fetchCatalogItem(code);
  if (!item || item.designation === '') {
    res.status(404).json({ error: 'Позиция не найдена' });
    return;
  }

  const links = await prisma.bomLink.findMany({
    where: { childCode: code },
    include: {
      parent: { select: { code: true, name: true, designation: true } },
    },
  });
  const parents = links
    .filter((l) => l.parent.designation !== '')
    .map((l) => ({
      code: l.parent.code,
      name: l.parent.name,
      designation: l.parent.designation,
      qty: roundSmart(l.qty),
      hasChildren: false,
    }));
  sortByCode(parents);
  const has = await computeHasChildren(parents.map((c) => c.code));
  res.json(parents.map((c) => ({ ...c, hasChildren: has.has(c.code) })));
});

router.get('/tree', requireAuth('master', 'shift'), async (req, res) => {
  const code = queryStr(req, 'code');
  if (!code) {
    res.status(400).json({ error: 'Не указан code' });
    return;
  }

  const rawDepth = queryStr(req, 'depth');
  let depth = rawDepth ? Number(rawDepth) : 1;
  if (!Number.isFinite(depth) || depth < 1) depth = 1;
  if (depth > 10) depth = 10;

  const rootItem = await fetchCatalogItem(code);
  if (!rootItem || rootItem.designation === '') {
    res.status(404).json({ error: 'Позиция не найдена' });
    return;
  }

  async function buildNode(itemCode: string, remainingDepth: number, visited: Set<string>): Promise<BomTreeNode> {
    const item = await fetchCatalogItem(itemCode);
    const directChildren = (item && item.designation !== '') ? await getBomChildren(itemCode) : [];

    const node: BomTreeNode = {
      code: item?.code ?? itemCode,
      name: item?.name ?? '',
      designation: item?.designation ?? '',
      qty: null,
      hasChildren: directChildren.length > 0,
      children: [],
    };

    if (remainingDepth > 1 && item && item.designation !== '') {
      const nextVisited = new Set(visited);
      nextVisited.add(itemCode);
      for (const child of directChildren) {
        if (nextVisited.has(child.code)) {
          node.children.push({ ...child, hasChildren: false, children: [] });
        } else {
          node.children.push(await buildNode(child.code, remainingDepth - 1, nextVisited));
        }
      }
      sortByCode(node.children);
    }

    return node;
  }

  res.json(await buildNode(code, depth, new Set()));
});

export default router;
