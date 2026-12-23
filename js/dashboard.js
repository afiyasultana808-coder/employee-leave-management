(function () {
  function statusBadge(status) {
    return '<span class="status-badge status-' + status.toLowerCase() + '">' + App.escape(status) + '</span>';
  }
  function localToday() {
    const now = new Date();
    return new Date(now.getTime() - now.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
  }
  function departmentBars(employees, requests) {
    const departments = App.departments();
    const statuses = ['Pending', 'Approved', 'Rejected', 'Cancelled'];
    const counts = departments.map(function (department) {
      const byStatus = {};
      statuses.forEach(function (status) {
        byStatus[status] = requests.filter(function (request) {
          return request.department === department && request.status === status;
        }).length;
      });
      return {
        name: department,
        employees: employees.filter(function (employee) { return employee.department === department; }).length,
        byStatus: byStatus,
        total: statuses.reduce(function (sum, status) { return sum + byStatus[status]; }, 0)
      };
    });
    const max = Math.max(1, ...counts.map(function (item) { return item.total; }));
    return counts.map(function (item) {
      const segments = statuses.map(function (status) {
        const count = item.byStatus[status];
        const width = item.total ? count / max * 100 : 0;
        return count ? '<span class="department-leave-segment ' + status.toLowerCase() + '" style="width:' + width + '%"></span>' : '';
      }).join('');
      return '<div class="department-summary-item"><div class="bar-row-top"><span>' + App.escape(item.name) + ' · ' + item.employees + ' employees</span><span>' + item.total + ' leave requests</span></div>' +
        '<div class="department-leave-track" role="img" aria-label="' + App.escape(item.name) + ': ' + item.byStatus.Pending + ' pending, ' + item.byStatus.Approved + ' approved, ' + item.byStatus.Rejected + ' rejected, ' + item.byStatus.Cancelled + ' cancelled">' + segments + '</div>' +
        '<div class="department-leave-legend"><span>Pending ' + item.byStatus.Pending + '</span><span>Approved ' + item.byStatus.Approved + '</span><span>Rejected ' + item.byStatus.Rejected + '</span><span>Cancelled ' + item.byStatus.Cancelled + '</span></div></div>';
    }).join('');
  }
  // Include required-but-empty shift groups so understaffing is visible in dashboard totals.
  function todayCoverage(today, employees, requests, assignments, shifts, departments) {
    const approvedLeaves = requests.filter(function (item) {
      return item.status === 'Approved' && item.startDate <= today && item.endDate >= today;
    });
    const groups = [];
    departments.forEach(function (department) {
      shifts.forEach(function (shift) {
        const matching = assignments.filter(function (assignment) {
          const employee = employees.find(function (item) { return item.id === assignment.employeeId; });
          return assignment.date === today && assignment.shiftId === shift.id &&
            employee && employee.department === department;
        });
        const unique = {};
        matching.forEach(function (item) { unique[item.employeeId] = item; });
        const assigned = Object.keys(unique).map(function (id) { return unique[id]; });
        const available = assigned.filter(function (assignment) {
          return !approvedLeaves.some(function (leave) { return leave.employeeId === assignment.employeeId; });
        }).length;
        const required = Number(shift.requirements && shift.requirements[department] || 0);
        if (assigned.length || required) {
          groups.push({ department: department, shift: shift.name, assigned: assigned.length, available: available, required: required });
        }
      });
    });
    return groups;
  }
  function coverageRows(groups) {
    return groups.slice(0, 6).map(function (item) {
      const short = item.available < item.required;
      return '<div class="coverage-row"><span class="coverage-mark">' + (item.shift.indexOf('Morning') === 0 ? '☼' : item.shift.indexOf('Night') === 0 ? '☾' : '◷') +
        '</span><div class="coverage-copy"><strong>' + App.escape(item.department) + ' · ' + App.escape(item.shift.replace(' Shift', '')) + '</strong>' +
        '<small>' + item.available + ' available · ' + item.required + ' required (' + item.assigned + ' assigned)</small></div><span class="coverage-pill ' + (short ? 'shortage' : '') + '">' + (short ? 'Understaffed' : 'Covered') + '</span></div>';
    }).join('') || '<div class="empty-state">No shift coverage configured yet.</div>';
  }
  function upcomingShiftRows(today, assignments, employees, shifts, requests) {
    const lastDate = new Date(today + 'T00:00:00');
    lastDate.setDate(lastDate.getDate() + 7);
    const throughDate = new Date(lastDate.getTime() - lastDate.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
    const upcoming = assignments.filter(function (assignment) {
      return assignment.date >= today && assignment.date <= throughDate;
    }).sort(function (a, b) {
      return a.date.localeCompare(b.date) ||
        App.fullName(a.employeeId).localeCompare(App.fullName(b.employeeId));
    }).slice(0, 8);
    return upcoming.map(function (assignment) {
      const employee = employees.find(function (item) { return item.id === assignment.employeeId; });
      const shift = shifts.find(function (item) { return item.id === assignment.shiftId; });
      const onLeave = requests.some(function (leave) {
        return leave.employeeId === assignment.employeeId && leave.status === 'Approved' &&
          leave.startDate <= assignment.date && leave.endDate >= assignment.date;
      });
      return '<tr><td>' + App.dateLabel(assignment.date, { weekday: 'short', month: 'short', day: 'numeric' }) + '</td>' +
        '<td><div class="employee-cell"><span class="mini-avatar">' + App.initials(employee ? employee.name : 'Former') + '</span><span><strong>' +
        App.escape(employee ? employee.name : 'Former employee') + '</strong><small>' + App.escape(employee ? employee.department : assignment.employeeId) + '</small></span></div></td>' +
        '<td>' + App.escape(shift ? shift.name : 'Removed shift') + '<br><span class="form-hint">' + (shift ? App.escape(App.timeRange(shift.start, shift.end)) : '—') + '</span></td>' +
        '<td><span class="shift-state ' + (onLeave ? 'on-leave' : 'scheduled') + '">' + (onLeave ? 'On leave' : 'Scheduled') + '</span></td></tr>';
    }).join('') || '<tr><td colspan="4"><div class="empty-state">No upcoming shift assignments in the next 7 days.</div></td></tr>';
  }
  function recentRequests() {
    const requests = App.get('leaveRequests').slice().sort(function (a, b) {
      return String(b.updatedAt || b.createdAt || '').localeCompare(String(a.updatedAt || a.createdAt || ''));
    }).slice(0, 5);
    return requests.map(function (request) {
      return '<tr><td><div class="employee-cell"><span class="mini-avatar">' + App.initials(request.employeeName) + '</span><span><strong>' +
        App.escape(request.employeeName) + '</strong><small>' + App.escape(request.department) + '</small></span></div></td><td>' +
        App.escape(request.type) + '</td><td>' + App.dateLabel(request.startDate, { month: 'short', day: 'numeric' }) + '</td><td>' +
        statusBadge(request.status) + '</td></tr>';
    }).join('') || '<tr><td colspan="4" class="empty-state">No leave requests have been submitted.</td></tr>';
  }
  function renderManager(container) {
    const employees = App.get('employees');
    const requests = App.get('leaveRequests');
    const assignments = App.get('shiftAssignments');
    const counts = { pending: requests.filter(function (item) { return item.status === 'Pending'; }).length, approved: requests.filter(function (item) { return item.status === 'Approved'; }).length, rejected: requests.filter(function (item) { return item.status === 'Rejected'; }).length };
    const today = localToday();
    const coverage = todayCoverage(today, employees, requests, assignments, App.get('shifts'), App.departments());
    const understaffed = coverage.filter(function (group) { return group.available < group.required; }).length;
    const onLeaveToday = requests.filter(function (item) { return item.status === 'Approved' && item.startDate <= today && item.endDate >= today; }).map(function (item) { return item.employeeId; });
    const availableToday = employees.filter(function (employee) { return !onLeaveToday.includes(employee.id); }).length;
    const balances = App.get('leaveBalances');
    const balanceTotals = ['Casual Leave', 'Sick Leave', 'Earned Leave'].map(function (type) {
      return employees.reduce(function (sum, employee) { return sum + Number((balances[employee.id] || {})[type] || 0); }, 0);
    });
    container.innerHTML =
      '<div class="page-heading"><div><span class="eyebrow">PEOPLE OPERATIONS</span><h1>Good ' + (new Date().getHours() < 12 ? 'morning' : new Date().getHours() < 18 ? 'afternoon' : 'evening') + ', ' + App.escape(App.currentUser().name.split(' ')[0]) + '</h1><p>Here is what is happening across your team today.</p></div><div class="quick-actions"><button class="button button-secondary" data-dashboard-action="shifts">View roster</button><button class="button button-primary" data-dashboard-action="add-employee"><span class="button-icon">＋</span> Add employee</button></div></div>' +
      '<div class="stats-grid">' +
      '<article class="stat-card"><div class="stat-card-top">Total employees<span class="stat-icon">♙</span></div><div class="stat-value">' + employees.length + '</div><div class="stat-note">Across ' + App.departments().length + ' departments</div></article>' +
      '<article class="stat-card"><div class="stat-card-top">Total shifts<span class="stat-icon purple">◷</span></div><div class="stat-value">' + assignments.length + '</div><div class="stat-note">Scheduled assignment records</div></article>' +
      '<article class="stat-card"><div class="stat-card-top">Pending leave requests<span class="stat-icon amber">◷</span></div><div class="stat-value">' + counts.pending + '</div><div class="stat-note">Awaiting manager review</div></article>' +
      '<article class="stat-card"><div class="stat-card-top">Approved leave requests<span class="stat-icon green">✓</span></div><div class="stat-value">' + counts.approved + '</div><div class="stat-note">Approved leave applications</div></article>' +
      '<article class="stat-card"><div class="stat-card-top">Rejected leave requests<span class="stat-icon amber">×</span></div><div class="stat-value">' + counts.rejected + '</div><div class="stat-note">Requests not approved</div></article>' +
      '<article class="stat-card"><div class="stat-card-top">Understaffed shifts<span class="stat-icon amber">!</span></div><div class="stat-value">' + understaffed + '</div><div class="stat-note">Required shift groups below minimum today</div></article>' +
      '<article class="stat-card"><div class="stat-card-top">Employees available today<span class="stat-icon">♙</span></div><div class="stat-value">' + availableToday + '</div><div class="stat-note">Not on approved leave today</div></article></div>' +
      '<div class="dashboard-grid"><section class="panel"><div class="panel-heading"><div><h2>Department staffing &amp; leave</h2><p>Employee counts and request status by department</p></div><span class="section-kicker">SUMMARY</span></div><div class="department-summary-list">' + departmentBars(employees, requests) + '</div></section>' +
      '<section class="panel"><div class="panel-heading"><div><h2>Shift coverage today</h2><p>Available employees vs minimum staffing</p></div><button class="panel-link" data-dashboard-action="shifts">View roster →</button></div><div class="coverage-list">' + coverageRows(coverage) + '</div></section></div>' +
      '<div class="dashboard-grid"><section class="panel"><div class="panel-heading"><div><h2>Upcoming shift schedules</h2><p>Assigned shifts over the next 7 days</p></div><button class="panel-link" data-dashboard-action="shifts">View roster →</button></div><div class="table-scroll"><table class="mini-table"><thead><tr><th>WORK DATE</th><th>EMPLOYEE</th><th>SHIFT &amp; HOURS</th><th>STATUS</th></tr></thead><tbody>' + upcomingShiftRows(today, assignments, employees, App.get('shifts'), requests) + '</tbody></table></div></section>' +
      '<section class="panel"><div class="panel-heading"><div><h2>Remaining leave balances</h2><p>Total available days across active employees</p></div><button class="panel-link" data-dashboard-action="employees">View employees →</button></div><div class="leave-balance-grid">' +
      ['Casual Leave', 'Sick Leave', 'Earned Leave'].map(function (type, index) { return '<div class="balance-card"><span>' + type + '</span><strong>' + balanceTotals[index] + ' days</strong></div>'; }).join('') +
      '</div></section></div>' +
      '<section class="panel recent-panel"><div class="panel-heading"><div><h2>Recent leave requests</h2><p>Latest activity from your employees</p></div><button class="panel-link" data-dashboard-action="leave">See all requests →</button></div>' +
      '<div class="table-scroll"><table class="mini-table"><thead><tr><th>EMPLOYEE</th><th>LEAVE TYPE</th><th>START DATE</th><th>STATUS</th></tr></thead><tbody>' + recentRequests() + '</tbody></table></div></section>';
    container.querySelectorAll('[data-dashboard-action]').forEach(function (button) {
      button.addEventListener('click', function () {
        if (button.dataset.dashboardAction === 'add-employee') window.WorkforceEmployees.openForm();
        else App.go(button.dataset.dashboardAction);
      });
    });
  }
  function renderProfile(container) {
    const user = App.currentUser();
    const employee = App.employee(user.employeeId);
    if (!employee) {
      container.innerHTML = '<div class="page-heading"><div><span class="eyebrow">PERSONAL SPACE</span><h1>My profile</h1><p>Your demo account is not linked to an employee record.</p></div></div>';
      return;
    }
    const balances = App.get('leaveBalances')[employee.id] || {};
    const requests = App.get('leaveRequests').filter(function (item) { return item.employeeId === employee.id; });
    container.innerHTML =
      '<div class="page-heading"><div><span class="eyebrow">PERSONAL SPACE</span><h1>My profile</h1><p>View your employee details and manage permitted contact information.</p></div><button class="button button-primary" id="edit-my-profile">Edit contact details</button></div>' +
      '<div class="profile-layout"><section class="panel profile-card"><div class="profile-large-avatar">' + App.initials(employee.name) + '</div><h2>' + App.escape(employee.name) + '</h2><p>' + App.escape(employee.designation) + '</p><span class="dept-tag">' + App.escape(employee.department) + '</span>' +
      '<div style="margin-top:19px"><div class="profile-detail"><span>Employee ID</span><strong>' + App.escape(employee.id) + '</strong></div><div class="profile-detail"><span>Department</span><strong>' + App.escape(employee.department) + '</strong></div><div class="profile-detail"><span>Joined</span><strong>' + App.dateLabel(employee.joiningDate) + '</strong></div></div></section>' +
      '<div><section class="panel"><div class="panel-heading"><div><h2>Contact information</h2><p>Your personal contact details</p></div></div><div class="profile-detail"><span>Email</span><strong>' + App.escape(employee.email) + '</strong></div><div class="profile-detail"><span>Phone</span><strong>' + App.escape(employee.phone || '—') + '</strong></div></section>' +
      '<section class="panel" style="margin-top:15px"><div class="panel-heading"><div><h2>Leave balance</h2><p>Available days by leave type</p></div><button class="panel-link" id="go-my-leave">View leave history →</button></div><div class="leave-balance-grid">' +
      ['Casual Leave', 'Sick Leave', 'Earned Leave'].map(function (type) { return '<div class="balance-card"><span>' + App.escape(type) + '</span><strong>' + Number(balances[type] || 0) + ' days</strong></div>'; }).join('') +
      '</div><p class="form-hint">You have ' + requests.filter(function (item) { return item.status === 'Pending'; }).length + ' pending request(s).</p></section></div></div>';
    container.querySelector('#edit-my-profile').addEventListener('click', function () { openProfileForm(employee); });
    container.querySelector('#go-my-leave').addEventListener('click', function () { App.go('leave'); });
  }
  function openProfileForm(employee) {
    const modal = document.createElement('div');
    modal.className = 'modal-backdrop';
    modal.innerHTML = '<section class="modal" role="dialog" aria-modal="true" aria-labelledby="profile-modal-title"><div class="modal-header"><div><h2 id="profile-modal-title">Edit contact details</h2><p>Only your email and phone number can be changed here.</p></div><button class="modal-close" type="button" aria-label="Close">×</button></div><form id="profile-form"><div class="modal-body"><div class="form-grid"><div class="form-field full"><label for="profile-email">Email address</label><input id="profile-email" name="email" type="email" required value="' + App.escape(employee.email) + '"></div><div class="form-field full"><label for="profile-phone">Phone number</label><input id="profile-phone" name="phone" type="tel" required value="' + App.escape(employee.phone || '') + '"></div></div></div><div class="modal-footer"><button class="button button-secondary" type="button" data-close>Cancel</button><button class="button button-primary" type="submit">Save changes</button></div></form></section>';
    document.body.appendChild(modal);
    const close = function () { modal.remove(); };
    modal.querySelector('.modal-close').addEventListener('click', close);
    modal.querySelector('[data-close]').addEventListener('click', close);
    modal.addEventListener('click', function (event) { if (event.target === modal) close(); });
    modal.querySelector('form').addEventListener('submit', function (event) {
      event.preventDefault();
      const email = modal.querySelector('[name="email"]').value.trim();
      const phone = modal.querySelector('[name="phone"]').value.trim();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { App.toast('Enter a valid email address.', 'error'); return; }
      if (!phone) { App.toast('Phone number is required.', 'error'); return; }
      const records = App.get('employees');
      if (records.some(function (item) { return item.id !== employee.id && item.email.toLowerCase() === email.toLowerCase(); })) { App.toast('Another employee already uses that email.', 'error'); return; }
      employee.email = email;
      employee.phone = phone;
      App.set('employees', records);
      const users = App.get('users');
      users.forEach(function (item) { if (item.employeeId === employee.id) item.email = email; });
      App.set('users', users);
      close();
      App.toast('Your contact details were updated.');
      App.refresh();
    });
  }
  window.WorkforceDashboard = {
    render: function (container) {
      if (App.currentUser().role === 'manager') renderManager(container);
      else if (sessionStorage.getItem('workforcePage') === 'profile') renderProfile(container);
      else renderEmployeeHome(container);
    }
  };
  function renderEmployeeHome(container) {
    const employee = App.employee(App.currentUser().employeeId);
    const requests = App.get('leaveRequests').filter(function (request) { return request.employeeId === App.currentUser().employeeId; });
    const assignments = App.get('shiftAssignments').filter(function (item) { return item.employeeId === App.currentUser().employeeId && item.date >= localToday(); }).sort(function (a, b) { return a.date.localeCompare(b.date); });
    const balances = employee ? App.get('leaveBalances')[employee.id] || {} : {};
    container.innerHTML = '<div class="page-heading"><div><span class="eyebrow">EMPLOYEE WORKSPACE</span><h1>Welcome, ' + App.escape(employee ? employee.name.split(' ')[0] : App.currentUser().name) + '</h1><p>Your leave, upcoming shifts and personal details at a glance.</p></div><button class="button button-primary" id="employee-apply-leave">＋ Apply for leave</button></div>' +
      '<div class="stats-grid"><article class="stat-card"><div class="stat-card-top">Pending requests<span class="stat-icon amber">◷</span></div><div class="stat-value">' + requests.filter(function (item) { return item.status === 'Pending'; }).length + '</div><div class="stat-note">Awaiting manager review</div></article>' +
      '<article class="stat-card"><div class="stat-card-top">Approved requests<span class="stat-icon green">✓</span></div><div class="stat-value">' + requests.filter(function (item) { return item.status === 'Approved'; }).length + '</div><div class="stat-note">Approved leave applications</div></article>' +
      '<article class="stat-card"><div class="stat-card-top">Upcoming shifts<span class="stat-icon">◷</span></div><div class="stat-value">' + assignments.length + '</div><div class="stat-note">Scheduled assignments ahead</div></article>' +
      '<article class="stat-card"><div class="stat-card-top">Department<span class="stat-icon purple">♙</span></div><div class="stat-value" style="font-size:17px;margin-top:13px">' + App.escape(employee ? employee.department : '—') + '</div><div class="stat-note">' + App.escape(employee ? employee.designation : '') + '</div></article></div>' +
      '<div class="dashboard-grid"><section class="panel"><div class="panel-heading"><div><h2>My leave balance</h2><p>Remaining days by leave type</p></div><button class="panel-link" data-employee-link="leave">Manage leave →</button></div><div class="leave-balance-grid">' +
      ['Casual Leave', 'Sick Leave', 'Earned Leave'].map(function (type) { return '<div class="balance-card"><span>' + type + '</span><strong>' + Number(balances[type] || 0) + ' days</strong></div>'; }).join('') +
      '</div></section><section class="panel"><div class="panel-heading"><div><h2>Upcoming shifts</h2><p>Your next scheduled assignments</p></div><button class="panel-link" data-employee-link="shifts">View roster →</button></div>' +
      (assignments.length ? assignments.slice(0, 4).map(function (assignment) {
        const shift = App.get('shifts').find(function (item) { return item.id === assignment.shiftId; });
        return '<div class="coverage-row"><span class="coverage-mark">◷</span><div class="coverage-copy"><strong>' + App.escape(shift ? shift.name : 'Shift') + '</strong><small>' + App.dateLabel(assignment.date) + (shift ? ' · ' + App.escape(App.timeRange(shift.start, shift.end)) : '') + '</small></div></div>';
      }).join('') : '<div class="empty-state">No upcoming shifts assigned.</div>') + '</section></div>' +
      '<section class="panel"><div class="panel-heading"><div><h2>Recent leave activity</h2><p>Your latest requests and their status</p></div><button class="panel-link" data-employee-link="leave">View history →</button></div>' +
      '<div class="table-scroll"><table class="mini-table"><thead><tr><th>LEAVE TYPE</th><th>DATES</th><th>DAYS</th><th>STATUS</th></tr></thead><tbody>' +
      requests.slice().sort(function (a, b) { return b.createdAt.localeCompare(a.createdAt); }).slice(0, 4).map(function (request) { return '<tr><td>' + App.escape(request.type) + '</td><td>' + App.dateLabel(request.startDate) + ' – ' + App.dateLabel(request.endDate) + '</td><td>' + App.dayCount(request.startDate, request.endDate) + '</td><td>' + statusBadge(request.status) + '</td></tr>'; }).join('') +
      '</tbody></table></div></section>';
    container.querySelector('#employee-apply-leave').addEventListener('click', function () { App.go('leave'); setTimeout(function () { const button = document.querySelector('#apply-leave'); if (button) button.click(); }, 0); });
    container.querySelectorAll('[data-employee-link]').forEach(function (button) { button.addEventListener('click', function () { App.go(button.dataset.employeeLink); }); });
  }
}());
