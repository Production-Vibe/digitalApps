/* Компонент «BOM-дерево» — только просмотр (Ф5, catalog-bom.md).
   Зависит от api/escHtml/showToast/fmtNum/emptyBlock. */
(function () {
  var treeEl, ctxEl, ctxTitle, ctxChildren, ctxParents;
  var rendered = new Set();
  var loaded = new Set();

  function nodeMain(n) {
    return (n.designation ? n.designation + ' — ' + n.name : n.name) || n.code;
  }

  function qtyText(n) {
    return n.qty == null ? '' : ' × ' + fmtNum(n.qty);
  }

  function clearContext() {
    if (!ctxEl) return;
    ctxEl.style.display = 'none';
    ctxChildren.innerHTML = '';
    ctxParents.innerHTML = '';
  }

  function tableHead(cols) {
    return '<thead><tr>' + cols.map(function (c) { return '<th>' + c + '</th>'; }).join('') + '</tr></thead>';
  }

  function renderChildren(list) {
    if (!list || list.length === 0) {
      ctxChildren.innerHTML = emptyBlock('Состав пуст');
      return;
    }
    var rows = list.map(function (n) {
      var hasKids = n.hasChildren ? ' <span class="badge badge--info bom-badge-sm">есть состав</span>' : '';
      return '<tr><td class="bom-ctx-code mono">' + escHtml(n.code) + '</td>' +
        '<td>' + escHtml(nodeMain(n)) + '</td>' +
        '<td class="bom-ctx-qty num">' + (n.qty == null ? '—' : fmtNum(n.qty)) + '</td>' +
        '<td>' + escHtml(hasKids) + '</td></tr>';
    }).join('');
    ctxChildren.innerHTML = '<div class="tablewrap"><table class="table">' +
      tableHead(['Код', 'Обозначение — Наименование', 'Кол-во', '']) +
      '<tbody>' + rows + '</tbody></table></div>';
  }

  function renderParents(list) {
    if (!list || list.length === 0) {
      ctxParents.innerHTML = emptyBlock('Не входит ни в одну сборку');
      return;
    }
    var rows = list.map(function (n) {
      return '<tr><td class="bom-ctx-code mono">' + escHtml(n.code) + '</td>' +
        '<td>' + escHtml(nodeMain(n)) + '</td></tr>';
    }).join('');
    ctxParents.innerHTML = '<div class="tablewrap"><table class="table">' +
      tableHead(['Код', 'Сборка, в которую входит']) +
      '<tbody>' + rows + '</tbody></table></div>';
  }

  async function selectNode(code, el) {
    if (selectedCode === code && ctxEl.style.display !== 'none') return;
    selectedCode = code;
    ctxEl.style.display = '';
    ctxTitle.textContent = code;
    ctxChildren.innerHTML = '<p class="muted">Загрузка…</p>';
    ctxParents.innerHTML = '<p class="muted">Загрузка…</p>';
    try {
      var children = await api('/api/bom/children?code=' + encodeURIComponent(code));
      renderChildren(children || []);
    } catch (e) {
      ctxChildren.innerHTML = emptyBlock(e.message);
    }
    try {
      var parents = await api('/api/bom/parents?code=' + encodeURIComponent(code));
      renderParents(parents || []);
    } catch (e) {
      ctxParents.innerHTML = emptyBlock(e.message);
    }
    highlightRow(el);
  }

  function highlightRow(code) {
    treeEl.querySelectorAll('.bom-row').forEach(function (r) {
      r.classList.toggle('bom-selected', r.getAttribute('data-code') === code);
    });
  }

  function renderNode(n, path) {
    var code = n.code;
    var isCycle = path.has(code);
    var isRepeat = rendered.has(code);
    var hasKids = !!n.hasChildren && !isCycle;
    var cls = 'bom-node' + (isCycle ? ' bom-cycle' : '') + (isRepeat ? ' bom-repeat' : '');
    var row = '<div class="bom-row" data-code="' + escHtml(code) + '" data-has-kids="' + hasKids + '" data-cycle="' + isCycle + '">' +
      '<span class="bom-expander">' + (hasKids ? '▶' : '') + '</span>' +
      '<span class="bom-label">' + escHtml(nodeMain(n)) + '</span>' +
      '<span class="bom-code mono">' + escHtml(code) + '</span>' +
      '<span class="bom-qty muted">' + escHtml(qtyText(n)) + '</span>' +
      (isCycle ? '<span class="badge badge--muted bom-badge-sm">цикл</span>' : '') +
      (isRepeat ? '<span class="badge badge--muted bom-badge-sm">повтор</span>' : '') +
      '</div>';
    var kids = '';
    if (hasKids && loaded.has(code)) {
      kids = '<div class="bom-children">' + renderNodes(n.children || [], path) + '</div>';
    }
    return '<div class="' + cls + '">' + row + kids + '</div>';
  }

  function renderNodes(list, path) {
    return (list || []).map(function (n) {
      var html = renderNode(n, path);
      rendered.add(n.code);
      return html;
    }).join('');
  }

  async function expand(nodeEl, code) {
    if (loaded.has(code)) {
      var kids = nodeEl.querySelector('.bom-children');
      if (kids) kids.style.display = kids.style.display === 'none' ? '' : 'none';
      nodeEl.querySelector('.bom-expander').textContent = kids && kids.style.display === 'none' ? '▶' : '▼';
      return;
    }
    loaded.add(code);
    var expander = nodeEl.querySelector('.bom-expander');
    expander.textContent = '…';
    try {
      var children = await api('/api/bom/children?code=' + encodeURIComponent(code));
      var subPath = new Set([code]);
      var html = renderNodes(children || [], subPath);
      var kids = document.createElement('div');
      kids.className = 'bom-children';
      kids.innerHTML = '<div class="tree">' + html + '</div>';
      nodeEl.appendChild(kids);
      expander.textContent = '▼';
      bindClicks(kids);
    } catch (e) {
      expander.textContent = '▶';
      showToast(e.message, true);
    }
  }

  function bindClicks(root) {
    (root || treeEl).addEventListener('click', function (e) {
      var row = e.target.closest('.bom-row');
      if (!row) return;
      var code = row.getAttribute('data-code');
      if (!code) return;
      if (e.target.closest('.bom-expander')) {
        e.preventDefault();
        var nodeEl = row.closest('.bom-node');
        expand(nodeEl, code);
        return;
      }
      selectNode(code, row);
    }, true);
  }

  async function loadRoots() {
    treeEl.innerHTML = '<p class="muted">Загрузка…</p>';
    clearContext();
    rendered = new Set();
    loaded = new Set();
    try {
      var roots = await api('/api/bom/roots');
      var html = renderNodes(roots || [], new Set());
      treeEl.innerHTML = '<div class="tree">' + html + '</div>';
      bindClicks();
    } catch (e) {
      treeEl.innerHTML = emptyBlock(e.message);
    }
  }

  function mount(container) {
    container.innerHTML =
      '<div class="panel">' +
      '<div class="page-header"><h3>BOM-дерево</h3><button id="bomRefresh" class="btn btn--sm">Обновить</button></div>' +
      '<div class="bom-wrap">' +
      '<div class="bom-tree" id="bomTree"></div>' +
      '<div class="bom-context" id="bomContext" style="display:none">' +
      '<h4 id="ctxTitle"></h4>' +
      '<div class="ctx-panel"><h5>Состав</h5><div id="ctxChildren"></div></div>' +
      '<div class="ctx-panel"><h5>Где используется</h5><div id="ctxParents"></div></div>' +
      '</div></div></div>';
    treeEl = document.getElementById('bomTree');
    ctxEl = document.getElementById('bomContext');
    ctxTitle = document.getElementById('ctxTitle');
    ctxChildren = document.getElementById('ctxChildren');
    ctxParents = document.getElementById('ctxParents');
    document.getElementById('bomRefresh').addEventListener('click', loadRoots);
    loadRoots();
  }

  window.BomManager = { mount: mount };
})();
