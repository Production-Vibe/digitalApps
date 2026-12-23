import bcrypt from 'bcrypt';
import { prisma } from './prisma';
import type { EmployeeRole } from './naryad-status';

export interface EmployeeInput {
  login: string;
  fullName: string;
  role: EmployeeRole;
  password?: string;
}

/**
 * Санитизирует ФИО: удаляет HTML-теги и опасные символы,
 * обрезает пробелы по краям. Защита от хранимого XSS (C4).
 */
export function sanitizeFullName(value: string): string {
  return String(value || '')
    .replace(/<[^>]*>/g, '')
    .replace(/[&"'`]/g, '')
    .trim();
}

export interface EmployeeView {
  login: string;
  fullName: string;
  role: string;
  isActive: boolean;
}

export interface ApplicationView {
  id: string;
  login: string;
  fullName: string;
  role: string;
  status: string;
  createdAt: Date;
  processedAt: Date | null;
  processedBy: string | null;
  rejectionReason: string | null;
  hasPassword: boolean;
}

/**
 * Проверяет уникальности логина.
 * Занят считается только активный сотрудник (isActive=true) или pending-заявка.
 * Неактивные/удаленные сотрудники и обработанные заявки не блокируют логин.
 * Бросает ошибку, если логин уже занят.
 */
export async function validateLoginUnique(login: string): Promise<void> {
  const [employee, application] = await Promise.all([
    prisma.employees.findUnique({ where: { login }, select: { isActive: true } }),
    prisma.employeeApplication.findUnique({ where: { login }, select: { status: true } }),
  ]);
  if (employee?.isActive || application?.status === 'pending') {
    throw new Error('Логин уже занят');
  }
}

/**
 * Создаёт заявку на регистрацию сотрудника (саморегистрация оператора или админская заявка).
 * Возвращает данные созданной заявки.
 */
export async function createApplication(
  input: EmployeeInput,
  isSelfRegistration: boolean
): Promise<ApplicationView> {
  await validateLoginUnique(input.login);

  let passwordHash: string | undefined;
  if (input.password) {
    passwordHash = await bcrypt.hash(input.password, 10);
  }

  const application = await prisma.employeeApplication.create({
    data: {
      login: input.login,
      fullName: sanitizeFullName(input.fullName),
      role: input.role,
      passwordHash,
      status: 'pending',
    },
  });

  return mapApplication(application);
}

/**
 * Создаёт активного сотрудника напрямую (только админ).
 * Пропускает этап заявки — сотрудник сразу активен.
 */
export async function createEmployee(input: EmployeeInput): Promise<EmployeeView> {
  await validateLoginUnique(input.login);

  if (!input.password) {
    throw new Error('Пароль обязателен');
  }

  const passwordHash = await bcrypt.hash(input.password, 10);

  const employee = await prisma.employees.create({
    data: {
      login: input.login,
      fullName: sanitizeFullName(input.fullName),
      role: input.role,
      password: passwordHash,
      isActive: true,
    },
  });

  await prisma.notification.create({
    data: {
      type: 'employee_created',
      title: 'Сотрудник создан',
      message: 'Администратор создал вашу учётную запись. Вы можете войти в приложение.',
      link: '/login',
      targetLogin: input.login,
    },
  });

  return {
    login: employee.login,
    fullName: employee.fullName,
    role: employee.role,
    isActive: employee.isActive,
  };
}

/**
 * Возвращает все заявки на регистрацию (только для админа).
 */
export async function listApplications(): Promise<ApplicationView[]> {
  const applications = await prisma.employeeApplication.findMany({
    orderBy: { createdAt: 'desc' },
  });
  return applications.map(mapApplication);
}

/**
 * Утверждает заявку: создаёт полноценного активного сотрудника в Employees,
 * переводит заявку в статус approved и шлёт уведомление оператору.
 * Если у заявки нет пароля, его нужно передать при утверждении.
 */
export async function approveApplication(
  id: string,
  processedBy: string,
  password?: string
): Promise<EmployeeView> {
  const application = await prisma.employeeApplication.findUnique({ where: { id } });
  if (!application) {
    throw new Error('Заявка не найдена');
  }
  if (application.status !== 'pending') {
    throw new Error('Заявка уже обработана');
  }

  let finalPasswordHash = application.passwordHash;
  if (password) {
    finalPasswordHash = await bcrypt.hash(password, 10);
  }
  if (!finalPasswordHash) {
    throw new Error('Пароль не указан');
  }

  const existing = await prisma.employees.findUnique({ where: { login: application.login } });
  let employee;
  if (existing) {
    if (existing.isActive) {
      throw new Error('Сотрудник с таким логином уже существует');
    }
    // Реактивация ранее деактивированного сотрудника под тем же логином.
    employee = await prisma.employees.update({
      where: { login: application.login },
      data: {
        fullName: application.fullName,
        role: application.role,
        password: finalPasswordHash,
        isActive: true,
      },
    });
  } else {
    employee = await prisma.employees.create({
      data: {
        login: application.login,
        fullName: application.fullName,
        role: application.role,
        password: finalPasswordHash,
        isActive: true,
      },
    });
  }

  await prisma.employeeApplication.update({
    where: { id },
    data: {
      status: 'approved',
      processedAt: new Date(),
      processedBy,
    },
  });

  await prisma.notification.create({
    data: {
      type: 'application_approved',
      title: 'Заявка одобрена',
      message: 'Ваша заявка на регистрацию одобрена администратором. Вы можете войти в приложение.',
      link: '/login',
      targetLogin: application.login,
    },
  });

  return {
    login: employee.login,
    fullName: employee.fullName,
    role: employee.role,
    isActive: employee.isActive,
  };
}

/**
 * Отклоняет заявку с указанием причины.
 */
export async function rejectApplication(
  id: string,
  processedBy: string,
  rejectionReason: string
): Promise<void> {
  const application = await prisma.employeeApplication.findUnique({ where: { id } });
  if (!application) {
    throw new Error('Заявка не найдена');
  }
  if (application.status !== 'pending') {
    throw new Error('Заявка уже обработана');
  }

  await prisma.employeeApplication.update({
    where: { id },
    data: {
      status: 'rejected',
      processedAt: new Date(),
      processedBy,
      rejectionReason,
    },
  });
}

/**
 * Возвращает список активных сотрудников (isActive: true). Опциональная фильтрация по роли.
 * Используется master/shift для селекторов выдачи нарядов.
 */
export async function listActiveEmployees(role?: string): Promise<EmployeeView[]> {
  const where: Record<string, unknown> = { isActive: true };
  if (role) where.role = role;

  const employees = await prisma.employees.findMany({
    where,
    select: { login: true, fullName: true, role: true, isActive: true },
    orderBy: [{ role: 'asc' }, { fullName: 'asc' }],
  });

  return employees.map((e) => ({
    login: e.login,
    fullName: e.fullName,
    role: e.role,
    isActive: e.isActive,
  }));
}

/**
 * Изменяет флаг isActive существующего сотрудника (только админ).
 * Нельзя отключить самого себя.
 */
export async function setEmployeeActive(
  login: string,
  isActive: boolean,
  processedBy: string
): Promise<EmployeeView> {
  if (login === processedBy && !isActive) {
    throw new Error('Нельзя отключить собственную учётную запись');
  }

  const employee = await prisma.employees.update({
    where: { login },
    data: { isActive },
  });

  return {
    login: employee.login,
    fullName: employee.fullName,
    role: employee.role,
    isActive: employee.isActive,
  };
}

/**
 * Обновляет роль и/или пароль существующего сотрудника (только админ).
 */
export async function updateEmployee(
  login: string,
  data: { role?: EmployeeRole; password?: string },
  processedBy: string
): Promise<EmployeeView> {
  const employee = await prisma.employees.findUnique({ where: { login } });
  if (!employee) {
    throw new Error('Сотрудник не найден');
  }

  const updateData: Record<string, unknown> = {};

  if (data.role !== undefined) {
    const validRoles = ['operator', 'master', 'shift', 'otk'];
    if (!validRoles.includes(data.role)) {
      throw new Error('Недопустимая роль');
    }
    updateData.role = data.role;
  }

  if (data.password !== undefined) {
    if (typeof data.password !== 'string' || data.password.length < 6) {
      throw new Error('Пароль должен быть не короче 6 символов');
    }
    updateData.password = await bcrypt.hash(data.password, 10);
  }

  if (Object.keys(updateData).length === 0) {
    throw new Error('Нечего обновлять');
  }

  const updated = await prisma.employees.update({
    where: { login },
    data: updateData,
  });

  return {
    login: updated.login,
    fullName: updated.fullName,
    role: updated.role,
    isActive: updated.isActive,
  };
}

function mapApplication(a: {
  id: string;
  login: string;
  fullName: string;
  role: string;
  status: string;
  createdAt: Date;
  processedAt: Date | null;
  processedBy: string | null;
  rejectionReason: string | null;
  passwordHash: string | null;
}): ApplicationView {
  return {
    id: a.id,
    login: a.login,
    fullName: a.fullName,
    role: a.role,
    status: a.status,
    createdAt: a.createdAt,
    processedAt: a.processedAt,
    processedBy: a.processedBy,
    rejectionReason: a.rejectionReason,
    hasPassword: !!a.passwordHash,
  };
}
