import { Router } from 'express';
import { prisma } from '../lib/prisma';
import { requireAuth, AuthRequest } from '../middleware/auth';
import { generateNaryadId } from '../lib/id';
import { param, queryStr } from '../lib/request';
import { roundSmart } from '../lib/round';
import { notifyOperator } from '../lib/notify';

const router = Router();

router.get('/', requireAuth('master', 'shift', 'operator', 'otk'), async (req, res) => {
  const launchId = queryStr(req, 'launchId');
  const status = queryStr(req, 'status');
  const operator = queryStr(req, 'operator');
  const where: Record<string, unknown> = {};
  if (launchId) where.launchId = launchId;
  if (status) where.status = status;
  if (operator) where.operator = operator;
  const orders = await prisma.workOrders.findMany({ where, orderBy: { number: 'desc' }, take: 200 });
  res.json(orders);
});

router.get('/:number', requireAuth('master', 'shift', 'operator', 'otk'), async (req, res) => {
  const order = await prisma.workOrders.findUnique({ where: { number: param(req, 'number') } });
  if (!order) { res.status(404).json({ error: 'Не найдено' }); return; }
  res.json(order);
});

router.post('/issue', requireAuth('shift'), async (req, res) => {
  const { launchId, partCode, name, designation, assembly, operator, machine, qty } = req.body;
  if (!partCode || !operator || !machine || !qty) {
    res.status(400).json({ error: 'Обязательны: partCode, operator, machine, qty' });
    return;
  }

  let nameStr = name || '';
  let designationStr = designation || '';
  if (!nameStr || !designationStr) {
    const catalog = await prisma.catalog.findUnique({ where: { code: partCode } });
    if (catalog) {
      if (!nameStr) nameStr = catalog.name;
      if (!designationStr) designationStr = catalog.designation;
    }
  }

  const number = generateNaryadId();

  const order = await prisma.workOrders.create({
    data: {
      number,
      partCode,
      name: nameStr,
      designation: designationStr,
      assembly: assembly || '',
      operator,
      machine,
      qty: roundSmart(Number(qty)),
      status: 'created',
      launchId: launchId || null,
    },
  });

  await prisma.printQueue.create({
    data: {
      orderNumber: number,
      partCode,
      name: nameStr,
      designation: designationStr,
      assembly: assembly || '',
      operator,
      machine,
      qty: roundSmart(Number(qty)),
    },
  });

  if (launchId) {
    const launch = await prisma.launches.findUnique({ where: { id: launchId } });
    if (launch && launch.status === 'to_launch') {
      await prisma.launches.update({ where: { id: launchId }, data: { status: 'issued' } });
    }
  }

  await notifyOperator(operator, {
    type: 'naryad_issued',
    title: 'Новый наряд',
    message: number + ' · ' + (designationStr || nameStr) + ' · ' + qty,
    link: '/operator',
  });

  res.status(201).json(order);
});

router.get('/my/list', requireAuth('operator'), async (req: AuthRequest, res) => {
  const operatorLogin =
    req.user!.role === 'operator' ? req.user!.login : queryStr(req, 'operator');
  if (!operatorLogin) {
    res.status(400).json({ error: 'operator обязателен' });
    return;
  }
  const orders = await prisma.workOrders.findMany({
    where: { operator: operatorLogin, status: { in: ['created', 'in_progress', 'rework'] } },
    orderBy: { number: 'desc' },
  });
  res.json(orders);
});

router.get('/my/closed', requireAuth('operator'), async (req: AuthRequest, res) => {
  const operatorLogin =
    req.user!.role === 'operator' ? req.user!.login : queryStr(req, 'operator');
  if (!operatorLogin) {
    res.status(400).json({ error: 'operator обязателен' });
    return;
  }
  const orders = await prisma.workOrders.findMany({
    where: { operator: operatorLogin, status: 'closed' },
    orderBy: { number: 'desc' },
    take: 50,
  });
  res.json(orders);
});

router.put('/:number/status', requireAuth('operator'), async (req: AuthRequest, res) => {
  const { status } = req.body;
  if (!status) { res.status(400).json({ error: 'status обязателен' }); return; }

  const order = await prisma.workOrders.findUnique({
    where: { number: param(req, 'number') },
    include: { transitions: true },
  });
  if (!order) { res.status(404).json({ error: 'Наряд не найден' }); return; }

  if (order.operator !== req.user!.login && req.user!.role !== 'admin') {
    res.status(403).json({ error: 'Недостаточно прав' }); return;
  }

  const allowed = ['in_progress', 'waiting_otk'];
  if (!allowed.includes(status)) {
    res.status(400).json({ error: 'Оператор не может установить этот статус' }); return;
  }

  const nextMap: Record<string, string[]> = {
    created: ['in_progress'],
    in_progress: ['waiting_otk'],
  };
  if (!nextMap[order.status]?.includes(status)) {
    res.status(400).json({ error: `Недопустимый переход ${order.status} → ${status}` }); return;
  }

  if (status === 'waiting_otk') {
    const allDone = order.transitions.every((t) => t.status === 'completed');
    if (!allDone) {
      res.status(400).json({ error: 'Не все технологические переходы выполнены' }); return;
    }
  }

  const updated = await prisma.workOrders.update({
    where: { number: param(req, 'number') },
    data: { status },
  });
  res.json(updated);
});

export default router;
