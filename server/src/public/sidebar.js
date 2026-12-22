var STORAGE_KEY = 'nd_sidebar_collapsed';
var COLLAPSE_KEY = 'nd_sidebar_collapsed_width';

var ROLE_HOME = {
  admin: '/admin',
  master: '/master',
  shift: '/shift',
  operator: '/operator',
  otk: '/otk'
};

var ROLE_LABELS = {
  admin: 'Администратор',
  master: 'Начальник цеха',
  shift: 'Начальник смены',
  operator: 'Оператор',
  otk: 'ОТК'
};

var ROLE_ICONS = {
  admin: '<path d="M12 2L2 7l10 5 10-5-10-5zM2 17l10 5 10-5M2 12l10 5 10-5"/>',
  master: '<rect x="3" y="3" width="18" height="18" rx="2" ry="2"/><line x1="3" y1="9" x2="21" y2="9"/><line x1="9" y1="21" x2="9" y2="21"/>',
  shift: '<rect x="3" y="4" width="18" height="18" rx="2" ry="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/>',
  operator: '<path d="M21 14v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V9a2 2 0 0 1 2-2h7l2 3 2-3h7a2 2 0 0 1 2 2z"/><circle cx="10" cy="13" r="1"/><circle cx="18" cy="13" r="1"/>',
  otk: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/><polyline points="10 9 9 9 8 9"/>'
};

var SIDEBAR_LINKS = {
  admin: [
    { href: '/admin', label: 'Сотрудники', section: 'employees', icon: ROLE_ICONS.admin },
    { href: '/admin', label: 'НСИ', section: 'nsi', icon: ROLE_ICONS.admin }
  ],
  master: [{ href: '/master', label: 'Сводка', section: 'master', icon: ROLE_ICONS.master }, { href: '/master?tab=plan', label: 'Планирование', section: 'plan', icon: ROLE_ICONS.master }, { href: '/master?tab=nomenclatura', label: 'Номенклатура', section: 'nomenclatura', icon: ROLE_ICONS.master }, { href: '/master?tab=otchety', label: 'Отчёты', section: 'otchety', icon: ROLE_ICONS.master }],
  shift: [{ href: '/shift', label: 'Выдача нарядов', section: 'shift', icon: ROLE_ICONS.shift }],
  operator: [{ href: '/operator', label: 'Мои наряды', section: 'operator', icon: ROLE_ICONS.operator }],
  otk: [{ href: '/otk', label: 'Очередь приёмки', section: 'otk', icon: ROLE_ICONS.otk }]
};

var ROLE_SWITCH = ['master', 'shift', 'operator', 'otk'];

function renderRoleSwitchHtml() {
  return '<label class="sidebar__role-label" for="roleSwitchSelect">Переключить роль:</label>' +
    '<select class="input" id="roleSwitchSelect">' +
    ROLE_SWITCH.map(function(r) {
      return '<option value="' + escHtml(r) + '">' + escHtml(ROLE_LABELS[r] || r) + '</option>';
    }).join('') +
    '</select>' +
    '<button id="roleSwitchGo" class="btn btn--sm btn--primary">Перейти</button>';
}

function initRoleSwitchHandlers() {
  var go = document.getElementById('roleSwitchGo');
  if (go) {
    go.addEventListener('click', function() {
      var select = document.getElementById('roleSwitchSelect');
      var target = select && select.value;
      if (target && ROLE_HOME[target]) {
        location.href = ROLE_HOME[target];
      }
    });
  }
}

function initSidebar() {
  var toggle = document.getElementById('sidebarToggle');
  var sidebar = document.getElementById('sidebar');
  var overlay = document.getElementById('sidebarOverlay');
  var nav = document.getElementById('sidebarNav');
  var brand = document.getElementById('sidebarBrand');
  var profileName = document.getElementById('sidebarProfileName');
  var profileRole = document.getElementById('sidebarProfileRole');
  var roleSwitch = document.getElementById('sidebarRoleSwitch');
  var btnCollapse = document.getElementById('sidebarCollapse');

  var user = getCurrentUser();
  var role = user ? user.role : null;
  var links = role && SIDEBAR_LINKS[role] ? SIDEBAR_LINKS[role] : [];
  var activeSection = document.body && document.body.dataset ? (document.body.dataset.activeSection || '') : '';

  if (brand && role && ROLE_HOME[role]) {
    brand.href = ROLE_HOME[role];
  }

  if (user) {
    if (profileName) profileName.textContent = user.fullName || user.login;
    if (profileRole) profileRole.textContent = ROLE_LABELS[role] || role;
  }

  if (roleSwitch && role === 'admin') {
    roleSwitch.style.display = '';
    var html = renderRoleSwitchHtml();
    roleSwitch.innerHTML = html;
    initRoleSwitchHandlers();
  } else if (roleSwitch) {
    roleSwitch.style.display = 'none';
  }

  var topRoleSwitch = document.getElementById('topBarRoleSwitch');
  if (topRoleSwitch) {
    if (role === 'admin') {
      topRoleSwitch.style.display = '';
      topRoleSwitch.innerHTML = renderRoleSwitchHtml();
      initRoleSwitchHandlers();
    } else {
      topRoleSwitch.style.display = 'none';
    }
  }

  nav.innerHTML = links.map(function(l) {
    var searchParams = new URLSearchParams(location.search);
    var activeTab = searchParams.get('tab');
    var active = false;
    if (location.pathname === l.href && location.search === '') active = true;
    else if (activeSection && l.section && activeSection === l.section && !activeTab) active = true;
    else if (l.section && activeTab === l.section) active = true;
    active = active ? ' sidebar__link--active' : '';
    return '<a href="' + escHtml(l.href) + '" data-section="' + escHtml(l.section || '') + '" class="sidebar__link' + active + '" title="' + escHtml(l.label) + '">' +
      '<svg class="sidebar__icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' + l.icon + '</svg>' +
      '<span class="sidebar__label">' + escHtml(l.label) + '</span>' +
      '</a>';
  }).join('');

  var storedCollapsed = localStorage.getItem(COLLAPSE_KEY);
  var isCollapsed = storedCollapsed === null ? false : storedCollapsed === '1';

  function setCollapsed(collapsed) {
    var icon = btnCollapse && btnCollapse.querySelector('svg');
    if (collapsed) {
      sidebar.classList.add('sidebar--collapsed');
      if (icon) icon.innerHTML = '<path d="M6 12h12" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"/><path d="M14 6l4 6-4 6" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linejoin="round"/>';
      if (btnCollapse) { btnCollapse.title = 'Развернуть'; btnCollapse.setAttribute('aria-label', 'Развернуть'); }
      localStorage.setItem(COLLAPSE_KEY, '1');
    } else {
      sidebar.classList.remove('sidebar--collapsed');
      if (icon) icon.innerHTML = '<path d="M18 12H6" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"/><path d="M10 6l-4 6 4 6" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linejoin="round"/>';
      if (btnCollapse) { btnCollapse.title = 'Свернуть'; btnCollapse.setAttribute('aria-label', 'Свернуть'); }
      localStorage.setItem(COLLAPSE_KEY, '0');
    }
  }

  setCollapsed(isCollapsed);

  function setOpen(open) {
    if (open) {
      sidebar.classList.add('sidebar--open');
      overlay.classList.add('overlay--open');
      document.body.style.overflow = 'hidden';
      localStorage.setItem(STORAGE_KEY, '0');
    } else {
      sidebar.classList.remove('sidebar--open');
      overlay.classList.remove('overlay--open');
      document.body.style.overflow = '';
      localStorage.setItem(STORAGE_KEY, '1');
    }
  }

  if (toggle) {
    toggle.addEventListener('click', function(e) {
      e.stopPropagation();
      var isOpen = sidebar.classList.contains('sidebar--open');
      setOpen(!isOpen);
      sidebar.classList.remove('sidebar--collapsed');
      if (btnCollapse) {
        var icon = btnCollapse.querySelector('svg');
        if (icon) icon.innerHTML = '<path d="M18 12H6" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"/><path d="M10 6l-4 6 4 6" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linejoin="round"/>';
        btnCollapse.title = 'Свернуть';
        btnCollapse.setAttribute('aria-label', 'Свернуть');
      }
      localStorage.setItem(COLLAPSE_KEY, '0');
    });
  }
  if (overlay) {
    overlay.addEventListener('click', function() { setOpen(false); });
  }
  if (nav) {
    nav.addEventListener('click', function(e) {
      var a = e.target.closest ? e.target.closest('.sidebar__link') : null;
      if (a) {
        setOpen(false);
      }
    });
  }
  document.addEventListener('keydown', function(e) {
    if (e.key === 'Escape') setOpen(false);
  });
  if (btnCollapse) {
    btnCollapse.addEventListener('click', function() {
      var collapsed = !sidebar.classList.contains('sidebar--collapsed');
      setCollapsed(collapsed);
    });
  }
}
