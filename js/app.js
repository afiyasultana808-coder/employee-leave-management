(function () {
  const KEYS = ['users', 'employees', 'departments', 'shifts', 'shiftAssignments', 'leaveRequests', 'leaveBalances'];
  const today = new Date();
  const isoDate = function (date) {
    return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
  };
  const plusDays = function (days) { const date = new Date(); date.setDate(date.getDate() + days); return isoDate(date); };
  const sampleEmployees = [
    { id: 'EMP-1001', name: 'Priya Sharma', email: 'priya.sharma@demo.com', phone: '+1 555 0101', department: 'Operations', designation: 'Operations Lead', joiningDate: '2022-03-14' },
    { id: 'EMP-1002', name: 'Alex Morgan', email: 'employee@demo.com', phone: '+1 555 0102', department: 'Operations', designation: 'Coordinator', joiningDate: '2023-06-05' },
    { id: 'EMP-1003', name: 'Noah Williams', email: 'noah.williams@demo.com', phone: '+1 555 0103', department: 'Customer Support', designation: 'Support Specialist', joiningDate: '2021-11-22' },
    { id: 'EMP-1004', name: 'Maya Patel', email: 'maya.patel@demo.com', phone: '+1 555 0104', department: 'Customer Support', designation: 'Support Lead', joiningDate: '2020-08-17' },
    { id: 'EMP-1005', name: 'Ethan Chen', email: 'ethan.chen@demo.com', phone: '+1 555 0105', department: 'Technology', designation: 'Systems Analyst', joiningDate: '2022-01-10' },
    { id: 'EMP-1006', name: 'Sofia Garcia', email: 'sofia.garcia@demo.com', phone: '+1 555 0106', department: 'Technology', designation: 'Developer', joiningDate: '2023-02-20' },
    { id: 'EMP-1007', name: 'Liam Johnson', email: 'liam.johnson@demo.com', phone: '+1 555 0107', department: 'Finance', designation: 'Finance Associate', joiningDate: '2021-05-03' }
  ];
  const defaults = {
    users: window.WorkforceAuth.DEMO_USERS,
    employees: sampleEmployees,
    departments: ['Operations', 'Customer Support', 'Technology', 'Finance'],
    shifts: [
      { id: 'SHIFT-MORNING', name: 'Morning Shift', start: '06:00', end: '14:00', requirements: { Operations: 1, 'Customer Support': 1, Technology: 1, Finance: 1 } },
      { id: 'SHIFT-EVENING', name: 'Evening Shift', start: '14:00', end: '22:00', requirements: { Operations: 1, 'Customer Support': 1, Technology: 1, Finance: 1 } },
      { id: 'SHIFT-NIGHT', name: 'Night Shift', start: '22:00', end: '06:00', requirements: { Operations: 1, 'Customer Support': 1, Technology: 1, Finance: 1 } }
    ],
    shiftAssignments: [
      { id: 'ASG-001', employeeId: 'EMP-1001', shiftId: 'SHIFT-MORNING', date: plusDays(0) },
      { id: 'ASG-002', employeeId: 'EMP-1002', shiftId: 'SHIFT-MORNING', date: plusDays(0) },
      { id: 'ASG-003', employeeId: 'EMP-1003', shiftId: 'SHIFT-EVENING', date: plusDays(0) },
      { id: 'ASG-004', employeeId: 'EMP-1004', shiftId: 'SHIFT-EVENING', date: plusDays(0) },
      { id: 'ASG-005', employeeId: 'EMP-1005', shiftId: 'SHIFT-NIGHT', date: plusDays(0) },
      { id: 'ASG-006', employeeId: 'EMP-1006', shiftId: 'SHIFT-MORNING', date: plusDays(1) },
      { id: 'ASG-007', employeeId: 'EMP-1007', shiftId: 'SHIFT-EVENING', date: plusDays(1) },
      { id: 'ASG-008', employeeId: 'EMP-1002', shiftId: 'SHIFT-EVENING', date: plusDays(2) }
    ],
    leaveRequests: [
      { id: 'LV-2401', employeeId: 'EMP-1003', employeeName: 'Noah Williams', department: 'Customer Support', type: 'Casual Leave', startDate: plusDays(2), endDate: plusDays(3), reason: 'Family commitment', status: 'Pending', remarks: '', createdAt: new Date().toISOString() },
      { id: 'LV-2402', employeeId: 'EMP-1004', employeeName: 'Maya Patel', department: 'Customer Support', type: 'Sick Leave', startDate: plusDays(-4), endDate: plusDays(-3), reason: 'Recovery time', status: 'Approved', remarks: '', createdAt: new Date().toISOString() },
      { id: 'LV-2403', employeeId: 'EMP-1006', employeeName: 'Sofia Garcia', department: 'Technology', type: 'Earned Leave', startDate: plusDays(-10), endDate: plusDays(-8), reason: 'Personal travel', status: 'Rejected', remarks: 'Release freeze coverage required.', createdAt: new Date().toISOString() }
    ],
    leaveBalances: {
      'EMP-1001': { 'Casual Leave': 8, 'Sick Leave': 8, 'Earned Leave': 15 },
      'EMP-1002': { 'Casual Leave': 6, 'Sick Leave': 8, 'Earned Leave': 14 },
      'EMP-1003': { 'Casual Leave': 7, 'Sick Leave': 8, 'Earned Leave': 12 },
      'EMP-1004': { 'Casual Leave': 8, 'Sick Leave': 6, 'Earned Leave': 15 },
      'EMP-1005': { 'Casual Leave': 8, 'Sick Leave': 8, 'Earned Leave': 10 },
      'EMP-1006': { 'Casual Leave': 6, 'Sick Leave': 8, 'Earned Leave': 13 },
      'EMP-1007': { 'Casual Leave': 8, 'Sick Leave': 8, 'Earned Leave': 15 }
    }
  };

  // Seed only missing keys so existing browser data survives refreshes.
  function seedData() {
    try {
      KEYS.forEach(function (key) {
        if (localStorage.getItem(key) === null) localStorage.setItem(key, JSON.stringify(defaults[key]));
      });
    } catch (error) {
      console.error('Could not initialize workforce browser data:', error);
      toast('Workforce data could not be initialized in browser storage.', 'error');
      throw error;
    }
  }
  function get(key) {
    try {
      const value = JSON.parse(localStorage.getItem(key) || 'null');
      if (value === null) return defaults[key];
      const validShape = key === 'leaveBalances'
        ? typeof value === 'object' && !Array.isArray(value)
        : !Object.prototype.hasOwnProperty.call(defaults, key) || Array.isArray(value);
      if (!validShape) {
        console.error('Invalid data shape for localStorage key "' + key + '". Using demo defaults.');
        return defaults[key];
      }
      return value;
    } catch (error) {
      console.error('Could not read localStorage key "' + key + '":', error);
      return defaults[key];
    }
  }
  function set(key, value) {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch (error) {
      console.error('Could not save localStorage key "' + key + '":', error);
      toast('Changes could not be saved in this browser. Check available storage and try again.', 'error');
      throw error;
    }
  }
  function escape(value) {
    return String(value == null ? '' : value).replace(/[&<>"']/g, function (char) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char];
    });
  }
  function dateLabel(value, options) {
    if (!value) return '—';
    const date = new Date(value + 'T00:00:00');
    if (Number.isNaN(date.getTime())) return '—';
    return date.toLocaleDateString(undefined, options || { month: 'short', day: 'numeric', year: 'numeric' });
  }
  function formatTime(value) {
    const parts = String(value || '').match(/^([01]\d|2[0-3]):([0-5]\d)$/);
    if (!parts) return value || '';
    const hour = Number(parts[1]);
    return (hour % 12 || 12) + ':' + parts[2] + ' ' + (hour < 12 ? 'AM' : 'PM');
  }
  function timeRange(start, end) {
    return formatTime(start) + ' – ' + formatTime(end);
  }
  function dayCount(start, end) {
    const first = new Date(start + 'T00:00:00');
    const last = new Date(end + 'T00:00:00');
    return Math.floor((last - first) / 86400000) + 1;
  }
  function toast(message, type) {
    const region = document.getElementById('toast-region');
    if (!region) return;
    const item = document.createElement('div');
    item.className = 'toast ' + (type || 'success');
    item.textContent = message;
    region.appendChild(item);
    window.setTimeout(function () { item.remove(); }, 3600);
  }
  function fullName(employeeId) {
    const employee = get('employees').find(function (item) { return item.id === employeeId; });
    return employee ? employee.name : 'Former employee';
  }
  function employee(employeeId) {
    return get('employees').find(function (item) { return item.id === employeeId; });
  }
  function initials(name) {
    return String(name || '?').split(/\s+/).slice(0, 2).map(function (part) { return part.charAt(0); }).join('').toUpperCase();
  }
  function makeId(prefix) {
    return prefix + '-' + Date.now().toString(36).toUpperCase() + Math.random().toString(36).slice(2, 5).toUpperCase();
  }
  function currentUser() { return window.WorkforceAuth.getSession(); }
  function isManager() { return currentUser() && currentUser().role === 'manager'; }
  function navItems() {
    const manager = isManager();
    const items = [
      { id: 'dashboard', label: 'Overview', icon: '▦' },
      ...(manager ? [{ id: 'employees', label: 'Employees', icon: '♙' }] : [{ id: 'profile', label: 'My profile', icon: '♙' }]),
      { id: 'shifts', label: 'Shift roster', icon: '◷' },
      { id: 'leave', label: manager ? 'Leave requests' : 'My leave', icon: '▣' },
      ...(manager ? [{ id: 'reports', label: 'Reports', icon: '▤' }] : [])
    ];
    return items;
  }
  function renderNav(active) {
    const requests = get('leaveRequests');
    const nav = document.getElementById('side-nav');
    nav.innerHTML = navItems().map(function (item) {
      const pending = item.id === 'leave' && isManager() ? requests.filter(function (request) { return request.status === 'Pending'; }).length : 0;
      return '<button class="nav-item ' + (active === item.id ? 'active' : '') + '" data-page="' + item.id + '"' + (active === item.id ? ' aria-current="page"' : '') + '>' +
        '<span class="nav-icon">' + item.icon + '</span><span>' + item.label + '</span>' +
        (pending ? '<span class="nav-count">' + pending + '</span>' : '') + '</button>';
    }).join('');
  }
  function closeMobileNav() {
    const sidebar = document.getElementById('sidebar');
    const mobileMenu = document.getElementById('mobile-menu');
    const backdrop = document.getElementById('sidebar-backdrop');
    sidebar.classList.remove('open');
    mobileMenu.setAttribute('aria-expanded', 'false');
    mobileMenu.setAttribute('aria-label', 'Open navigation');
    backdrop.hidden = true;
    document.body.classList.remove('menu-open');
  }
  // Notifications are derived from persisted leave records, so they stay in sync across modules.
  function notificationRecords() {
    const user = currentUser();
    const requests = get('leaveRequests');
    if (user.role === 'manager') {
      return requests.filter(function (request) { return request.status === 'Pending'; })
        .sort(function (a, b) { return String(b.createdAt || '').localeCompare(String(a.createdAt || '')); })
        .map(function (request) {
          return {
            title: 'Leave request awaiting review',
            detail: (request.employeeName || fullName(request.employeeId)) + ' · ' + dateLabel(request.startDate),
            status: 'pending'
          };
        });
    }
    return requests.filter(function (request) {
      return request.employeeId === user.employeeId && ['Approved', 'Rejected'].includes(request.status);
    }).sort(function (a, b) {
      return String(b.updatedAt || b.createdAt || '').localeCompare(String(a.updatedAt || a.createdAt || ''));
    }).slice(0, 8).map(function (request) {
      return {
        title: 'Leave request ' + request.status.toLowerCase(),
        detail: dateLabel(request.startDate) + ' – ' + dateLabel(request.endDate),
        status: request.status.toLowerCase(),
        remarks: request.status === 'Rejected' ? request.remarks || '' : ''
      };
    });
  }
  function notificationMarkup() {
    const records = notificationRecords();
    const items = records.map(function (item) {
      return '<button class="notification-item" type="button" data-notification-page="leave">' +
        '<span class="notification-item-mark ' + item.status + '"></span><span class="notification-item-copy"><strong>' + escape(item.title) + '</strong>' +
        '<small>' + escape(item.detail || item.date) + '</small>' + (item.remarks ? '<small class="notification-remarks">' + escape(item.remarks) + '</small>' : '') +
        '</span></button>';
    }).join('');
    return '<div class="notification-panel-header"><strong>Notifications</strong><span>' + records.length + '</span></div>' +
      (items || '<div class="notification-empty">You’re all caught up.</div>');
  }
  function refreshNotificationButton() {
    const button = document.getElementById('notification-button');
    const badge = document.getElementById('notification-count');
    const panel = document.getElementById('notification-panel');
    if (!button || !badge || !panel) return;
    const count = notificationRecords().length;
    badge.textContent = count > 99 ? '99+' : String(count);
    badge.hidden = count === 0;
    button.setAttribute('aria-label', count ? 'Notifications (' + count + ')' : 'Notifications');
    if (!panel.hidden) panel.innerHTML = notificationMarkup();
  }
  function titleFor(page) {
    const titles = { dashboard: 'Overview', employees: 'Employees', profile: 'My profile', shifts: 'Shift roster', leave: isManager() ? 'Leave requests' : 'My leave', reports: 'Reports' };
    return titles[page] || 'Overview';
  }
  function renderPage(page) {
    if (!navItems().some(function (item) { return item.id === page; })) {
      page = 'dashboard';
      sessionStorage.setItem('workforcePage', page);
    }
    const modules = { dashboard: window.WorkforceDashboard, employees: window.WorkforceEmployees, profile: window.WorkforceDashboard, shifts: window.WorkforceShifts, leave: window.WorkforceLeave, reports: window.WorkforceReports };
    const target = document.getElementById('app-view');
    const title = titleFor(page);
    document.getElementById('page-title').textContent = title;
    document.title = title + ' | Workforce';
    refreshNotificationButton();
    renderNav(page);
    const module = modules[page];
    if (!module || typeof module.render !== 'function') {
      target.innerHTML = '<div class="empty-state">This module is unavailable. Please try another section.</div>';
      toast(title + ' could not be opened.', 'error');
    } else {
      module.render(target);
    }
    target.focus({ preventScroll: true });
    closeMobileNav();
  }
  function start() {
    seedData();
    const session = currentUser();
    if (!session) { window.location.href = 'login.html'; return; }
    const currentEmployee = session.employeeId ? employee(session.employeeId) : null;
    const displayName = currentEmployee ? currentEmployee.name : session.name;
    document.getElementById('top-name').textContent = displayName;
    document.getElementById('top-role').textContent = session.role === 'manager' ? 'Manager' : 'Employee';
    document.getElementById('top-avatar').textContent = initials(displayName);
    let active = sessionStorage.getItem('workforcePage') || 'dashboard';
    if (!navItems().some(function (item) { return item.id === active; })) active = 'dashboard';
    renderPage(active);
    document.getElementById('side-nav').addEventListener('click', function (event) {
      const button = event.target.closest('[data-page]');
      if (!button) return;
      sessionStorage.setItem('workforcePage', button.dataset.page);
      renderPage(button.dataset.page);
    });
    document.getElementById('logout-button').addEventListener('click', function () {
      if (confirm('Sign out of the workforce dashboard?')) window.WorkforceAuth.signOut();
    });
    const notificationButton = document.getElementById('notification-button');
    const notificationPanel = document.getElementById('notification-panel');
    notificationButton.addEventListener('click', function (event) {
      event.stopPropagation();
      notificationPanel.hidden = !notificationPanel.hidden;
      notificationButton.setAttribute('aria-expanded', String(!notificationPanel.hidden));
      if (!notificationPanel.hidden) notificationPanel.innerHTML = notificationMarkup();
    });
    notificationPanel.addEventListener('click', function (event) {
      if (!event.target.closest('[data-notification-page]')) return;
      notificationPanel.hidden = true;
      notificationButton.setAttribute('aria-expanded', 'false');
      App.go('leave');
    });
    document.getElementById('mobile-menu').addEventListener('click', function () {
      const sidebar = document.getElementById('sidebar');
      const isOpen = !sidebar.classList.contains('open');
      sidebar.classList.toggle('open', isOpen);
      document.getElementById('mobile-menu').setAttribute('aria-expanded', String(isOpen));
      document.getElementById('mobile-menu').setAttribute('aria-label', isOpen ? 'Close navigation' : 'Open navigation');
      document.getElementById('sidebar-backdrop').hidden = !isOpen;
      document.body.classList.toggle('menu-open', isOpen);
    });
    document.getElementById('sidebar-backdrop').addEventListener('click', closeMobileNav);
    document.addEventListener('click', function (event) {
      if (!notificationPanel.contains(event.target) && !notificationButton.contains(event.target)) {
        notificationPanel.hidden = true;
        notificationButton.setAttribute('aria-expanded', 'false');
      }
      const navButton = event.target.closest('[data-page]');
      if (!navButton) {
        const sidebar = document.getElementById('sidebar');
        if (sidebar.classList.contains('open') && !sidebar.contains(event.target) && !event.target.closest('#mobile-menu')) closeMobileNav();
      }
    });
    document.addEventListener('keydown', function (event) {
      if (event.key === 'Escape') {
        closeMobileNav();
        notificationPanel.hidden = true;
        notificationButton.setAttribute('aria-expanded', 'false');
      }
    });
    window.addEventListener('resize', function () {
      if (window.innerWidth > 780) closeMobileNav();
      notificationPanel.hidden = true;
      notificationButton.setAttribute('aria-expanded', 'false');
    });
  }
  window.App = {
    get, set, escape, dateLabel, formatTime, timeRange, dayCount, toast, fullName, employee, initials, makeId,
    currentUser, isManager, departments: function () { return get('departments'); },
    refresh: function () { renderPage(sessionStorage.getItem('workforcePage') || 'dashboard'); },
    go: function (page) {
      if (!navItems().some(function (item) { return item.id === page; })) {
        toast('That section is not available.', 'error');
        return;
      }
      sessionStorage.setItem('workforcePage', page);
      renderPage(page);
    }
  };
  document.addEventListener('DOMContentLoaded', start);
}());
