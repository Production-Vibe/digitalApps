import { Router, type Response } from 'express';

const router = Router();

function renderPage(res: Response, view: string, title: string, activeSection?: string, locals?: Record<string, any>) {
  res.render(view, locals || {}, (err, html) => {
    if (err) {
      res.status(500).send('Ошибка рендеринга страницы');
      return;
    }
    res.render('layout', { body: html, title, activeSection: activeSection || '' }, (err2, html2) => {
      if (err2) {
        res.status(500).send('Ошибка рендеринга layout');
        return;
      }
      res.send(html2);
    });
  });
}

router.get('/login', (_req, res) => {
  renderPage(res, 'login', 'Вход', 'login', { error: null });
});

router.get('/master', (_req, res) => renderPage(res, 'master-app', 'Мастер', 'master'));
router.get('/shift', (_req, res) => renderPage(res, 'shift-app', 'Выдача нарядов', 'shift'));
router.get('/operator', (_req, res) => renderPage(res, 'operator', 'Оператор', 'operator'));
router.get('/otk', (_req, res) => renderPage(res, 'otk-app', 'ОТК', 'otk'));
router.get('/admin', (_req, res) => renderPage(res, 'admin', 'Администрирование', 'admin'));

export default router;
