var SIDEBAR_LINKS = {
  admin: [
    { href: '/master', label: 'Планирование' },
    { href: '/shift', label: 'Выдача нарядов' },
    { href: '/operator', label: 'Оператор' },
    { href: '/otk', label: 'ОТК' },
    { href: '/admin', label: 'Администрирование' }
  ],
  master: [{ href: '/master', label: 'Планирование' }],
  shift: [{ href: '/shift', label: 'Выдача нарядов' }],
  operator: [{ href: '/operator', label: 'Оператор' }],
  otk: [{ href: '/otk', label: 'ОТК' }]
};

function initSidebar() {
  var toggle = document.getElementById('sidebarToggle');
  var sidebar = document.getElementById('sidebar');
  var overlay = document.getElementById('sidebarOverlay');
  var nav = document.getElementById('sidebarNav');

  var user = getCurrentUser();
  var links = user ? (SIDEBAR_LINKS[user.role] || []) : [];

  nav.innerHTML = links.map(function(l) {
    var active = location.pathname === l.href ? ' sidebar__link--active' : '';
    return '<a href="' + escHtml(l.href) + '" class="sidebar__link' + active + '">' +
      '<span class="sidebar__link-label">' + escHtml(l.label) + '</span>' +
      '</a>';
  }).join('');

  function open() {
    sidebar.classList.add('sidebar--open');
    overlay.classList.add('overlay--open');
    document.body.style.overflow = 'hidden';
  }
  function close() {
    sidebar.classList.remove('sidebar--open');
    overlay.classList.remove('overlay--open');
    document.body.style.overflow = '';
  }

  if (toggle) {
    toggle.addEventListener('click', function(e) {
      e.stopPropagation();
      open();
    });
  }
  if (overlay) {
    overlay.addEventListener('click', close);
  }
  if (nav) {
    nav.addEventListener('click', function(e) {
      var a = e.target.closest ? e.target.closest('.sidebar__link') : null;
      if (a) close();
    });
  }
  document.addEventListener('keydown', function(e) {
    if (e.key === 'Escape') close();
  });
}
