import express from 'express';
import path from 'path';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import { config } from './config';
import { prisma } from './lib/prisma';
import { wrapRouter } from './lib/async-wrap';
import authRoutes from './routes/auth.routes';
import pageRoutes from './routes/page.routes';
import catalogRoutes from './routes/catalog.routes';
import productDocsRoutes from './routes/product-docs.routes';
import dictionariesRoutes from './routes/dictionaries.routes';
import equipmentRoutes from './routes/equipment.routes';
import launchesRoutes from './routes/launches.routes';
import workordersRoutes from './routes/workorders.routes';
import shiftsRoutes from './routes/shifts.routes';
import transitionsRoutes from './routes/transitions.routes';
import otkRoutes from './routes/otk.routes';
import employeesRoutes from './routes/employees.routes';
import adminRoutes from './routes/admin.routes';
import analyticsRoutes from './routes/analytics.routes';
import vbaRoutes from './routes/vba.routes';
import notificationsRoutes from './routes/notifications.routes';
import pushRoutes from './routes/push.routes';
import bomRoutes from './routes/bom.routes';

const app = express();

app.set('trust proxy', config.trustProxy ? 1 : false);
app.disable('x-powered-by');
app.use(helmet({ contentSecurityPolicy: false }));
app.use(cookieParser());

app.use(express.json());
app.use(express.urlencoded({ extended: true }));

app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, 'views'));

app.use(express.static(path.join(__dirname, 'public')));

app.get('/', (_req, res) => {
  res.redirect('/login');
});

app.get('/health', async (_req, res) => {
  try {
    await prisma.$queryRaw`SELECT 1`;
    res.json({ status: 'ok', db: 'connected' });
  } catch {
    res.status(503).json({ status: 'error', db: 'disconnected' });
  }
});

interface PrismaError {
  code?: string;
}

app.use('/api', wrapRouter(authRoutes));
app.use('/api/catalog', wrapRouter(catalogRoutes));
app.use('/api/product-docs', wrapRouter(productDocsRoutes));
app.use('/api/bom', wrapRouter(bomRoutes));
app.use('/api/dictionaries', wrapRouter(dictionariesRoutes));
app.use('/api/equipment', wrapRouter(equipmentRoutes));
app.use('/api/launches', wrapRouter(launchesRoutes));
app.use('/api/work-orders', wrapRouter(workordersRoutes));
app.use('/api/shifts', wrapRouter(shiftsRoutes));
app.use('/api/transitions', wrapRouter(transitionsRoutes));
app.use('/api/otk', wrapRouter(otkRoutes));
app.use('/api/employees', wrapRouter(employeesRoutes));
app.use('/api/admin', wrapRouter(adminRoutes));
app.use('/api/analytics', wrapRouter(analyticsRoutes));
app.use('/api/vba', wrapRouter(vbaRoutes));
app.use('/api/notifications', wrapRouter(notificationsRoutes));
app.use('/api/push', wrapRouter(pushRoutes));
app.use('/', wrapRouter(pageRoutes));

// eslint-disable-next-line @typescript-eslint/no-unused-vars
app.use((err: PrismaError, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  if (err && err.code === 'P2003') {
    res.status(400).json({ error: '╨б╤Б╤Л╨╗╨║╨░ ╨╜╨░ ╨╜╨╡╤Б╤Г╤Й╨╡╤Б╤В╨▓╤Г╤О╤Й╤Г╤О ╨╖╨░╨┐╨╕╤Б╤М (╨╜╨░╤А╤Г╤И╨╡╨╜╨╕╨╡ ╨▓╨╜╨╡╤И╨╜╨╡╨│╨╛ ╨║╨╗╤О╤З╨░)' });
    return;
  }
  if (err && err.code === 'P2025') {
    res.status(404).json({ error: '╨Ч╨░╨┐╨╕╤Б╤М ╨╜╨╡ ╨╜╨░╨╣╨┤╨╡╨╜╨░' });
    return;
  }
  const msg = err instanceof Error ? err.message : String(err);
  console.error('[server] unhandled error:', msg);
  res.status(500).json({ error: '╨Т╨╜╤Г╤В╤А╨╡╨╜╨╜╤П╤П ╨╛╤И╨╕╨▒╨║╨░ ╤Б╨╡╤А╨▓╨╡╤А╨░' });
});

app.listen(config.port, () => {
  console.log(`[server] listening on http://localhost:${config.port}`);
});

