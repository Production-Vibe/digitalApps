var STORAGE_KEY = 'nd_sidebar_collapsed';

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

var SIDEBAR_LINKS = {
  admin: [
    { href: '/admin', label: 'Сотрудники', section: 'employees' },
    { href: '/admin', label: 'НСИ', section: 'nsi' }
  ],
  master: [{ href: '/master', label: 'Планирование', section: 'master' }],
  shift: [{ href: '/shift', label: 'Выдача нарядов', section: 'shift' }],
  operator: [{ href: '/operator', label: 'Мои наряды', section: 'operator' }],
  otk: [{ href: '/otk', label: 'Очередь приёмки', section: 'otk' }]
};

var ROLE_SWITCH = ['master', 'shift', 'operator', 'otk'];

function initSidebar() {
  var toggle = document.getElementById('sidebarToggle');
  var sidebar = document.getElementById('sidebar');
  var overlay = document.getElementById('sidebarOverlay');
  var nav = document.getElementById('sidebarNav');
  var brand = document.getElementById('sidebarBrand');
  var profileName = document.getElementById('sidebarProfileName');
  var profileRole = document.getElementById('sidebarProfileRole');
  var roleSwitch = document.getElementById('sidebarRoleSwitch');

  var user = getCurrentUser();
  var role = user ? user.role : null;
  var links = role && SIDEBAR_LINKS[role] ? SIDEBAR_LINKS[role] : [];
  var activeSection = document.body && document.body.dataset ? (document.body.dataset.activeSection || '') : '';

  if (brand && role && ROLE_HOME[role]) {
    brand.href = ROLE_HOME[role];
  }

  if (user) {
    var topName = document.querySelector('.user-full-name');
    var topRole = document.querySelector('.user-role');
    if (topName) topName.textContent = user.fullName || user.login;
    if (topRole) topRole.textContent = '(' + (ROLE_LABELS[role] || role) + ')';
    if (profileName) profileName.textContent = user.fullName || user.login;
    if (profileRole) profileRole.textContent = ROLE_LABELS[role] || role;
  }

  if (roleSwitch && role === 'admin') {
    roleSwitch.style.display = '';
    var html = '<label class="sidebar__role-label" for="roleSwitchSelect">Переключить роль:</label>' +
      '<select class="input" id="roleSwitchSelect">' +
      ROLE_SWITCH.map(function(r) {
        return '<option value="' + escHtml(r) + '">' + escHtml(ROLE_LABELS[r] || r) + '</option>';
      }).join('') +
      '</select>' +
      '<button id="roleSwitchGo" class="btn btn--sm btn--primary">Перейти</button>';
    roleSwitch.innerHTML = html;
    var select = document.getElementById('roleSwitchSelect');
    var go = document.getElementById('roleSwitchGo');
    if (go) {
      go.addEventListener('click', function() {
        var target = select && select.value;
        if (target && ROLE_HOME[target]) {
          location.href = ROLE_HOME[target];
        }
      });
    }
  } else if (roleSwitch) {
    roleSwitch.style.display = 'none';
  }

  nav.innerHTML = links.map(function(l) {
    var active = location.pathname === l.href || (activeSection && l.section && activeSection === l.section) ? ' sidebar__link--active' : '';
    return '<a href="' + escHtml(l.href) + '" data-section="' + escHtml(l.section || '') + '" class="sidebar__link' + active + '">' +
      '<span class="sidebar__link-label">' + escHtml(l.label) + '</span>' +
      '</a>';
  }).join('');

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

  var stored = localStorage.getItem(STORAGE_KEY);
  var collapsed = stored === null ? true : stored === '1';
  setOpen(!collapsed);

  if (toggle) {
    toggle.addEventListener('click', function(e) {
      e.stopPropagation();
      var isOpen = sidebar.classList.contains('sidebar--open');
      setOpen(!isOpen);
    });
  }
  if (overlay) {
    overlay.addEventListener('click', function() { setOpen(false); });
  }
  if (nav) {
    nav.addEventListener('click', function(e) {
      var a = e.target.closest ? e.target.closest('.sidebar__link') : null;
      if (a) setOpen(false);
    });
  }
  document.addEventListener('keydown', function(e) {
    if (e.key === 'Escape') setOpen(false);
  });
}
