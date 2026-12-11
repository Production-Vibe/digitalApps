import { Router, Request, Response, json as expressJson } from 'express';
import { requireAuth, AuthRequest } from '../middleware/auth';
import {
  createApplication,
  createEmployee,
  updateEmployee,
  listApplications,
  approveApplication,
  rejectApplication,
  listActiveEmployees,
  setEmployeeActive,
  validateLoginUnique,
  type EmployeeInput,
} from '../lib/employees';
import { authLimiter } from '../lib/login-throttle';
import { param } from '../lib/request';

const router = Router();

router.use(expressJson());

router.get('/active', requireAuth('master', 'shift'), async (req, res) => {
  const role = req.query.role as string | undefined;
  const employees = await listActiveEmployees(role);
  res.json(employees);
});

// --- Создание активного сотрудника админом (прямое создание, без заявки) ---

const createEmployeeHandler = async (req: Request, res: Response) => {
  if (req.method !== 'POST') {
    res.status(405).json({ error: 'Метод не поддерживается' });
    return;
  }
  const { fullName, login, role, password } = req.body || {};
  const loginTrim = typeof login === 'string' ? login.trim() : '';
  const fullNameTrim = typeof fullName === 'string' ? fullName.trim() : '';

  if (!loginTrim || loginTrim.length > 40) {
    res.status(400).json({ error: 'Логин обязателен (до 40 символов)' });
    return;
  }
  if (!fullNameTrim || fullNameTrim.split(/\s+/).length < 2 || fullNameTrim.length > 100) {
    res.status(400).json({ error: 'Укажите фамилию и инициалы' });
    return;
  }
  const validRoles = ['operator', 'master', 'shift', 'otk'];
  if (!validRoles.includes(role)) {
    res.status(400).json({ error: 'Недопустимая роль' });
    return;
  }
  if (typeof password !== 'string' || password.length < 6) {
    res.status(400).json({ error: 'Пароль должен быть не короче 6 символов' });
    return;
  }

  try {
    const input: EmployeeInput = { login: loginTrim, fullName: fullNameTrim, role, password };
    const employee = await createEmployee(input);
    res.status(201).json({
      ok: true,
      message: 'Сотрудник создан и активирован.',
      employee,
    });
  } catch (e: any) {
    res.status(400).json({ error: e.message || 'Ошибка создания сотрудника' });
  }
};

router.post('', requireAuth('admin'), createEmployeeHandler);
router.post('/', requireAuth('admin'), createEmployeeHandler);

// --- Саморегистрация оператора (публично, с лимитом запросов) ---

router.post('/register', authLimiter, async (req, res) => {
  const { fullName, login, password, confirmPassword } = req.body || {};
  const loginTrim = typeof login === 'string' ? login.trim() : '';
  const fullNameTrim = typeof fullName === 'string' ? fullName.trim() : '';

  if (!loginTrim || loginTrim.length > 40) {
    res.status(400).json({ error: 'Логин обязателен (до 40 символов)' });
    return;
  }
  if (!fullNameTrim || fullNameTrim.split(/\s+/).length < 2 || fullNameTrim.length > 100) {
    res.status(400).json({ error: 'Укажите фамилию и инициалы' });
    return;
  }
  if (typeof password !== 'string' || password.length < 6) {
    res.status(400).json({ error: 'Пароль должен быть не короче 6 символов' });
    return;
  }
  if (password !== confirmPassword) {
    res.status(400).json({ error: 'Пароли не совпадают' });
    return;
  }

  try {
    const input: EmployeeInput = { login: loginTrim, fullName: fullNameTrim, role: 'operator', password };
    const application = await createApplication(input, true);
    res.status(201).json({
      ok: true,
      message: 'Регистрация отправлена. Ожидайте активации администратором.',
      applicationId: application.id,
    });
  } catch (e: any) {
    res.status(400).json({ error: e.message || 'Ошибка регистрации' });
  }
});

// --- Заявки на регистрацию (только admin) ---

router.get('/employee-applications', requireAuth('admin'), async (_req, res) => {
  const applications = await listApplications();
  res.json(applications);
});

router.post('/employee-applications', requireAuth('admin'), async (req, res) => {
  const { fullName, login, role, password } = req.body || {};
  const loginTrim = typeof login === 'string' ? login.trim() : '';
  const fullNameTrim = typeof fullName === 'string' ? fullName.trim() : '';

  if (!loginTrim || loginTrim.length > 40) {
    res.status(400).json({ error: 'Логин обязателен (до 40 символов)' });
    return;
  }
  if (!fullNameTrim || fullNameTrim.split(/\s+/).length < 2 || fullNameTrim.length > 100) {
    res.status(400).json({ error: 'Укажите фамилию и инициалы' });
    return;
  }
  const validRoles = ['operator', 'master', 'shift', 'otk'];
  if (!validRoles.includes(role)) {
    res.status(400).json({ error: 'Недопустимая роль' });
    return;
  }

  try {
    const input: EmployeeInput = { login: loginTrim, fullName: fullNameTrim, role, password };
    const application = await createApplication(input, false);
    res.status(201).json({
      ok: true,
      message: 'Заявка создана. Ожидает утверждения.',
      applicationId: application.id,
    });
  } catch (e: any) {
    res.status(400).json({ error: e.message || 'Ошибка создания заявки' });
  }
});

router.patch('/employee-applications/:id/approve', requireAuth('admin'), async (req: AuthRequest, res) => {
  const id = param(req, 'id');
  const { password } = req.body || {};
  const processedBy = req.user?.login;
  if (!processedBy) {
    res.status(401).json({ error: 'Не авторизован' });
    return;
  }

  try {
    const employee = await approveApplication(id, processedBy, password);
    res.json({
      ok: true,
      message: 'Сотрудник активирован.',
      employee,
    });
  } catch (e: any) {
    res.status(400).json({ error: e.message || 'Ошибка утверждения заявки' });
  }
});

router.patch('/employee-applications/:id/reject', requireAuth('admin'), async (req: AuthRequest, res) => {
  const id = param(req, 'id');
  const { rejectionReason } = req.body || {};
  const processedBy = req.user?.login;
  if (!processedBy) {
    res.status(401).json({ error: 'Не авторизован' });
    return;
  }

  if (typeof rejectionReason !== 'string' || !rejectionReason.trim()) {
    res.status(400).json({ error: 'Укажите причину отклонения' });
    return;
  }

  try {
    await rejectApplication(id, processedBy, rejectionReason.trim());
    res.json({ ok: true, message: 'Заявка отклонена.' });
  } catch (e: any) {
    res.status(400).json({ error: e.message || 'Ошибка отклонения заявки' });
  }
});

router.put('/:login', requireAuth('admin'), async (req: AuthRequest, res) => {
  const login = param(req, 'login');
  const { role, password } = req.body || {};
  const processedBy = req.user?.login;
  if (!processedBy) {
    res.status(401).json({ error: 'Не авторизован' });
    return;
  }

  try {
    const employee = await updateEmployee(login, { role, password }, processedBy);
    res.json({
      ok: true,
      message: 'Сотрудник обновлён.',
      employee,
    });
  } catch (e: any) {
    res.status(400).json({ error: e.message || 'Ошибка обновления сотрудника' });
  }
});

router.patch('/:login/active', requireAuth('admin'), async (req: AuthRequest, res) => {
  const login = param(req, 'login');
  const { isActive } = req.body || {};
  const processedBy = req.user?.login;
  if (!processedBy) {
    res.status(401).json({ error: 'Не авторизован' });
    return;
  }
  if (typeof isActive !== 'boolean') {
    res.status(400).json({ error: 'Поле isActive обязательно' });
    return;
  }

  try {
    const employee = await setEmployeeActive(login, isActive, processedBy);
    res.json({
      ok: true,
      message: isActive ? 'Учётная запись включена' : 'Учётная запись отключена',
      employee,
    });
  } catch (e: any) {
    res.status(400).json({ error: e.message || 'Ошибка изменения статуса' });
  }
});

export default router;
