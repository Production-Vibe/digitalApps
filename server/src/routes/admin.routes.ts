import { Router } from 'express';
import { requireAuth } from '../middleware/auth';

const router = Router();

// Админские маршруты управления сотрудниками перенесены в /api/employees (employees.routes.ts).
// Этот роутер оставлен для будущей админ-специфики.

router.get('/_placeholder', requireAuth('admin'), (_req, res) => {
  res.json({ ok: true });
});

export default router;
