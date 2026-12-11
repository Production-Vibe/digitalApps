import { Router, type Response } from 'express';

const router = Router();

function renderPage(res: Response, view: string, title: string) {
  res.render(view, {}, (err, html) => {
    if (err) {
      res.status(500).send('Ошибка рендеринга страницы');
      return;
    }
    res.render('layout', { body: html, title });
  });
}

router.get('/login', (_req, res) => {
  res.render('login', { error: null });
});

router.get('/master', (_req, res) => renderPage(res, 'master-app', 'Мастер'));
router.get('/shift', (_req, res) => renderPage(res, 'shift-app', 'Выдача нарядов'));
router.get('/operator', (_req, res) => renderPage(res, 'operator', 'Оператор'));
router.get('/otk', (_req, res) => renderPage(res, 'otk-app', 'ОТК'));
router.get('/admin', (_req, res) => renderPage(res, 'admin', 'Администрирование'));

export default router;
