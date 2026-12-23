(function () {
  const TYPES = ['Casual Leave', 'Sick Leave', 'Earned Leave'];
  function badge(status) {
    return '<span class="status-badge status-' + status.toLowerCase() + '">' + App.escape(status) + '</span>';
  }
  function localDateString(date) {
    return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
  }
  function dateEpoch(value) {
    const parts = String(value || '').match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (!parts) return null;
    const epoch = Date.UTC(Number(parts[1]), Number(parts[2]) - 1, Number(parts[3]));
    return new Date(epoch).toISOString().slice(0, 10) === value ? epoch : null;
  }
  function shiftInterval(assignment, shifts) {
    const shift = shifts.find(function (item) { return item.id === assignment.shiftId; });
    const date = dateEpoch(assignment.date);
    const start = String(shift && shift.start || '').match(/^([01]\d|2[0-3]):([0-5]\d)$/);
    const end = String(shift && shift.end || '').match(/^([01]\d|2[0-3]):([0-5]\d)$/);
    if (date === null || !start || !end) return null;
    const startMinute = Number(start[1]) * 60 + Number(start[2]);
    const endMinute = Number(end[1]) * 60 + Number(end[2]);
    return {
      start: date + startMinute * 60000,
      end: date + (endMinute <= startMinute ? endMinute + 1440 : endMinute) * 60000
    };
  }
  function leaveOverlapsShift(leave, assignment, shifts) {
    const leaveStart = dateEpoch(leave.startDate);
    const leaveEnd = dateEpoch(leave.endDate);
    const interval = shiftInterval(assignment, shifts);
    if (leaveStart === null || leaveEnd === null || !interval) return false;
    return interval.start < leaveEnd + 86400000 && interval.end > leaveStart;
  }
  function openLeaveForm() {
    const user = App.currentUser();
    const employee = App.employee(user.employeeId);
    if (!employee) { App.toast('Your account is not linked to an employee record.', 'error'); return; }
    const balances = App.get('leaveBalances')[employee.id] || {};
    const modal = document.createElement('div');
    modal.className = 'modal-backdrop';
    modal.innerHTML = '<section class="modal" role="dialog" aria-modal="true" aria-labelledby="leave-form-title"><div class="modal-header"><div><h2 id="leave-form-title">Apply for leave</h2><p>Send a leave request to your manager for review.</p></div><button class="modal-close" type="button" aria-label="Close">×</button></div>' +
      '<form id="leave-form" novalidate><div class="modal-body"><div class="form-grid"><div class="form-field full"><label for="leave-type">Leave type</label><select name="type" id="leave-type" required><option value="">Select leave type</option>' + TYPES.map(function (type) { return '<option value="' + type + '">' + type + ' · ' + Number(balances[type] || 0) + ' days available</option>'; }).join('') + '</select></div>' +
      '<div class="form-field"><label for="leave-start">Start date</label><input type="date" id="leave-start" name="startDate" min="' + localDateString(new Date()) + '" required></div>' +
      '<div class="form-field"><label for="leave-end">End date</label><input type="date" id="leave-end" name="endDate" min="' + localDateString(new Date()) + '" required></div>' +
      '<div class="form-field full"><label for="leave-reason">Reason</label><textarea id="leave-reason" name="reason" minlength="5" maxlength="500" required placeholder="Briefly explain your request"></textarea><p class="form-hint">5–500 characters. Your manager will be able to read this.</p></div></div></div>' +
      '<div class="modal-footer"><button class="button button-secondary" type="button" data-close>Cancel</button><button class="button button-primary" type="submit">Submit request</button></div></form></section>';
    document.body.appendChild(modal);
    const close = function () { modal.remove(); };
    modal.querySelector('.modal-close').addEventListener('click', close);
    modal.querySelector('[data-close]').addEventListener('click', close);
    modal.addEventListener('click', function (event) { if (event.target === modal) close(); });
    const start = modal.querySelector('#leave-start');
    const end = modal.querySelector('#leave-end');
    start.addEventListener('change', function () { end.min = start.value; if (end.value && end.value < start.value) end.value = start.value; });
    modal.querySelector('#leave-form').addEventListener('submit', function (event) {
      event.preventDefault();
      const form = event.currentTarget;
      if (!form.reportValidity()) return;
      const data = Object.fromEntries(new FormData(form).entries());
      const today = localDateString(new Date());
      data.reason = data.reason.trim();
      if (!TYPES.includes(data.type)) { App.toast('Select a valid leave type.', 'error'); return; }
      if (dateEpoch(data.startDate) === null || dateEpoch(data.endDate) === null) { App.toast('Enter valid leave start and end dates.', 'error'); return; }
      if (data.startDate < today) { App.toast('Leave start date cannot be in the past.', 'error'); return; }
      if (data.startDate > data.endDate) { App.toast('End date must be on or after the start date.', 'error'); return; }
      const days = App.dayCount(data.startDate, data.endDate);
      if (!Number.isInteger(days) || days < 1 || days > 90) { App.toast('A request must be between 1 and 90 calendar days.', 'error'); return; }
      if (data.reason.length < 5) { App.toast('Please enter a reason of at least 5 characters.', 'error'); return; }
      const overlaps = App.get('leaveRequests').some(function (request) {
        return request.employeeId === employee.id && ['Pending', 'Approved'].includes(request.status) &&
          data.startDate <= request.endDate && data.endDate >= request.startDate;
      });
      if (overlaps) { App.toast('This request overlaps an existing pending or approved leave.', 'error'); return; }
      if (days > Number(balances[data.type] || 0)) { App.toast('Your ' + data.type.toLowerCase() + ' balance is too low for ' + days + ' days.', 'error'); return; }
      const requests = App.get('leaveRequests');
      requests.push(Object.assign({
        id: App.makeId('LV'), employeeId: employee.id, employeeName: employee.name,
        department: employee.department, reason: data.reason, status: 'Pending',
        remarks: '', createdAt: new Date().toISOString()
      }, data));
      App.set('leaveRequests', requests);
      close();
      App.toast('Leave request submitted for manager review.');
      App.refresh();
    });
  }
  // Recalculate available staff for every affected shift before approval.
  function shortageFor(request) {
    const assignments = App.get('shiftAssignments');
    const shifts = App.get('shifts');
    const employees = App.get('employees');
    const approved = App.get('leaveRequests').filter(function (item) { return item.status === 'Approved' && item.id !== request.id; });
    const shortages = [];
    if (dateEpoch(request.startDate) === null || dateEpoch(request.endDate) === null) return shortages;
    const affectedAssignments = assignments.filter(function (assignment) {
      return assignment.employeeId === request.employeeId && leaveOverlapsShift(request, assignment, shifts);
    });
    const checkedGroups = {};
    affectedAssignments.forEach(function (target) {
      const employee = employees.find(function (item) { return item.id === target.employeeId; });
      const shift = shifts.find(function (item) { return item.id === target.shiftId; });
      if (!employee || !shift) return;
      const groupKey = target.date + '|' + target.shiftId + '|' + employee.department;
      if (checkedGroups[groupKey]) return;
      checkedGroups[groupKey] = true;
      const required = Number(shift.requirements && shift.requirements[employee.department] || 0);
      if (!required) return;
      const availableById = {};
      assignments.forEach(function (assignment) {
        if (assignment.date !== target.date || assignment.shiftId !== target.shiftId) return;
        const assignedEmployee = employees.find(function (item) { return item.id === assignment.employeeId; });
        if (!assignedEmployee || assignedEmployee.department !== employee.department || availableById[assignedEmployee.id]) return;
        const unavailable = assignment.employeeId === request.employeeId || approved.some(function (leave) {
          return leave.employeeId === assignment.employeeId && leaveOverlapsShift(leave, assignment, shifts);
        });
        if (!unavailable) availableById[assignedEmployee.id] = assignedEmployee;
      });
      const availableEmployees = Object.keys(availableById).map(function (id) { return availableById[id]; });
      if (availableEmployees.length < required) {
        shortages.push({
          date: target.date, department: employee.department, shift: shift.name,
          required: required, available: availableEmployees.length,
          availableStaff: availableEmployees.map(function (item) { return item.name; })
        });
      }
    });
    return shortages;
  }
  function approve(request) {
    if (request.status !== 'Pending') { App.toast('Only pending leave requests can be approved.', 'error'); return; }
    const days = App.dayCount(request.startDate, request.endDate);
    if (!TYPES.includes(request.type) || !Number.isInteger(days) || days < 1 || days > 90) {
      App.toast('Cannot approve: the leave request has invalid type or dates.', 'error');
      return;
    }
    const balances = App.get('leaveBalances');
    const balance = balances[request.employeeId] || {};
    if (days > Number(balance[request.type] || 0)) {
      App.toast('Cannot approve: the employee does not have enough ' + request.type.toLowerCase() + ' balance.', 'error');
      return;
    }
    const shortages = shortageFor(request);
    if (shortages.length) {
      showCoverageWarning(request, shortages);
      return;
    }
    if (!confirm('Approve ' + request.employeeName + ' for ' + days + ' day(s) of ' + request.type + '?')) return;
    balance[request.type] = Number(balance[request.type] || 0) - days;
    balances[request.employeeId] = balance;
    App.set('leaveBalances', balances);
    updateRequest(request.id, { status: 'Approved', remarks: '' });
    App.toast('Leave approved and balance updated.');
    App.refresh();
  }
  function showCoverageWarning(request, shortages) {
    const modal = document.createElement('div');
    modal.className = 'modal-backdrop';
    modal.innerHTML = '<section class="modal" role="alertdialog" aria-modal="true" aria-labelledby="coverage-warning-title" aria-describedby="coverage-warning-description">' +
      '<div class="modal-header"><div><h2 id="coverage-warning-title">Leave approval blocked</h2><p>There is not enough shift coverage for this leave request.</p></div><button class="modal-close" type="button" aria-label="Close warning">×</button></div>' +
      '<div class="modal-body"><div class="warning-box coverage-warning" id="coverage-warning-description"><strong>Staff shortage detected</strong>' +
      'Approving ' + App.escape(request.employeeName) + '\'s request for ' + App.escape(App.dateLabel(request.startDate)) + ' to ' + App.escape(App.dateLabel(request.endDate)) +
      ' would leave one or more shifts below their minimum staffing requirement. This request has not been approved.</div>' +
      '<div class="section-kicker" style="margin-bottom:8px">AFFECTED SHIFTS</div><div class="coverage-warning-list">' +
      shortages.map(function (item) {
        return '<div class="coverage-warning-item"><strong>' + App.escape(item.department) + ' · ' + App.escape(item.shift) + '</strong>' +
          '<span>' + App.escape(App.dateLabel(item.date)) + '</span>' +
          '<span class="coverage-staff-count"><b>Minimum staff required at work:</b> ' + item.required + '</span>' +
          '<span class="coverage-staff-count"><b>Staff available:</b> ' + item.available + '</span>' +
          '<span class="coverage-staff-names"><b>Available employees:</b> ' + App.escape(item.availableStaff.length ? item.availableStaff.join(', ') : 'None available') + '</span></div>';
      }).join('') + '</div></div>' +
      '<div class="modal-footer"><button class="button button-primary" type="button" data-dismiss>Understood</button></div></section>';
    document.body.appendChild(modal);
    const close = function () {
      document.removeEventListener('keydown', onKeyDown);
      modal.remove();
    };
    const onKeyDown = function (event) {
      if (event.key === 'Escape') close();
    };
    modal.querySelector('.modal-close').addEventListener('click', close);
    modal.querySelector('[data-dismiss]').addEventListener('click', close);
    modal.addEventListener('click', function (event) { if (event.target === modal) close(); });
    document.addEventListener('keydown', onKeyDown);
    modal.querySelector('[data-dismiss]').focus();
  }
  function updateRequest(id, fields) {
    const requests = App.get('leaveRequests');
    const request = requests.find(function (item) { return item.id === id; });
    if (!request) return false;
    Object.assign(request, fields, { updatedAt: new Date().toISOString() });
    App.set('leaveRequests', requests);
    return true;
  }
  function reject(request) {
    const modal = document.createElement('div');
    modal.className = 'modal-backdrop';
    modal.innerHTML = '<section class="modal" role="dialog" aria-modal="true" aria-labelledby="reject-title"><div class="modal-header"><div><h2 id="reject-title">Reject leave request</h2><p>Add a short note explaining the decision.</p></div><button class="modal-close" type="button" aria-label="Close">×</button></div><form id="reject-form"><div class="modal-body"><div class="form-field"><label for="reject-remarks">Rejection remarks</label><textarea id="reject-remarks" name="remarks" required minlength="3" maxlength="300" placeholder="Reason for rejecting this request"></textarea></div></div><div class="modal-footer"><button class="button button-secondary" type="button" data-close>Cancel</button><button class="button button-danger" type="submit">Reject request</button></div></form></section>';
    document.body.appendChild(modal);
    const close = function () { modal.remove(); };
    modal.querySelector('.modal-close').addEventListener('click', close);
    modal.querySelector('[data-close]').addEventListener('click', close);
    modal.addEventListener('click', function (event) { if (event.target === modal) close(); });
    modal.querySelector('#reject-form').addEventListener('submit', function (event) {
      event.preventDefault();
      const remarks = modal.querySelector('[name="remarks"]').value.trim();
      if (remarks.length < 3) { App.toast('Please add at least 3 characters of remarks.', 'error'); return; }
      updateRequest(request.id, { status: 'Rejected', remarks: remarks });
      close();
      App.toast('Leave request rejected.');
      App.refresh();
    });
  }
  function render(container) {
    const manager = App.isManager();
    const user = App.currentUser();
    const filter = container.dataset.leaveFilter || 'All';
    const requests = App.get('leaveRequests').filter(function (request) {
      return manager || request.employeeId === user.employeeId;
    }).filter(function (request) { return filter === 'All' || request.status === filter; }).sort(function (a, b) { return b.createdAt.localeCompare(a.createdAt); });
    const pending = App.get('leaveRequests').filter(function (item) { return manager || item.employeeId === user.employeeId; }).filter(function (item) { return item.status === 'Pending'; }).length;
    let balancesHtml = '';
    if (!manager) {
      const balances = user.employeeId ? App.get('leaveBalances')[user.employeeId] || {} : {};
      balancesHtml = '<section class="panel" style="margin-bottom:16px"><div class="panel-heading"><div><h2>Available leave balance</h2><p>Approved leave deducts from the matching balance.</p></div></div><div class="leave-balance-grid">' +
        TYPES.map(function (type) { return '<div class="balance-card"><span>' + type + '</span><strong>' + Number(balances[type] || 0) + ' days</strong></div>'; }).join('') + '</div></section>';
    }
    container.innerHTML = '<div class="page-heading"><div><span class="eyebrow">' + (manager ? 'TEAM TIME OFF' : 'YOUR TIME OFF') + '</span><h1>' + (manager ? 'Leave requests' : 'My leave') + '</h1><p>' + (manager ? pending + ' request(s) need your review. Check coverage before approving.' : 'Apply for time off and follow your request status.') + '</p></div>' +
      (!manager ? '<button class="button button-primary" id="apply-leave">＋ Apply for leave</button>' : '') + '</div>' + balancesHtml +
      '<div class="tabs" role="tablist">' + ['All', 'Pending', 'Approved', 'Rejected', 'Cancelled'].map(function (status) { return '<button class="tab-button ' + (filter === status ? 'active' : '') + '" data-leave-filter="' + status + '" role="tab" aria-selected="' + (filter === status) + '">' + status + '</button>'; }).join('') + '</div>' +
      '<section class="table-card leave-table-card"><div class="table-scroll"><table class="data-table leave-table"><thead><tr>' + (manager ? '<th>EMPLOYEE</th>' : '') + '<th>LEAVE TYPE</th><th>DATE RANGE</th><th>DAYS</th><th>REASON / REMARKS</th><th>STATUS</th><th>ACTIONS</th></tr></thead><tbody>' +
      (requests.length ? requests.map(function (request) {
        const managerActions = request.status === 'Pending' ? '<div class="table-actions"><button class="button button-success button-small" data-approve="' + App.escape(request.id) + '">Approve</button><button class="button button-danger button-small" data-reject="' + App.escape(request.id) + '">Reject</button></div>' : '<span class="form-hint">—</span>';
        const employeeActions = request.status === 'Pending' ? '<button class="text-button danger" data-cancel="' + App.escape(request.id) + '">Cancel</button>' : '<span class="form-hint">—</span>';
        return '<tr>' + (manager ? '<td><div class="employee-cell"><span class="mini-avatar">' + App.initials(request.employeeName) + '</span><span><strong>' + App.escape(request.employeeName) + '</strong><small>' + App.escape(request.department || '') + '</small></span></div></td>' : '') +
          '<td><strong>' + App.escape(request.type) + '</strong></td><td>' + App.dateLabel(request.startDate) + '<br><span class="form-hint">to ' + App.dateLabel(request.endDate) + '</span></td><td>' + App.dayCount(request.startDate, request.endDate) + '</td>' +
          '<td>' + App.escape(request.reason) + (request.remarks ? '<br><span class="form-hint">Manager: ' + App.escape(request.remarks) + '</span>' : '') + '</td><td>' + badge(request.status) + '</td><td>' + (manager ? managerActions : employeeActions) + '</td></tr>';
      }).join('') : '<tr><td colspan="' + (manager ? 7 : 6) + '"><div class="empty-state"><strong>No ' + (filter === 'All' ? '' : filter.toLowerCase() + ' ') + 'requests found</strong>' + (manager ? 'Requests submitted by employees will appear here.' : 'Submit a leave request to get started.') + '</div></td></tr>') +
      '</tbody></table></div><div class="table-footer"><span>' + requests.length + ' request(s)</span><span>Calendar days are counted, including weekends</span></div></section>';
    const apply = container.querySelector('#apply-leave');
    if (apply) apply.addEventListener('click', openLeaveForm);
    container.querySelectorAll('[data-leave-filter]').forEach(function (button) { button.addEventListener('click', function () { container.dataset.leaveFilter = button.dataset.leaveFilter; render(container); }); });
    container.querySelectorAll('[data-approve]').forEach(function (button) {
      button.addEventListener('click', function () {
        const request = App.get('leaveRequests').find(function (item) { return item.id === button.dataset.approve && item.status === 'Pending'; });
        if (request) approve(request);
      });
    });
    container.querySelectorAll('[data-reject]').forEach(function (button) {
      button.addEventListener('click', function () {
        const request = App.get('leaveRequests').find(function (item) { return item.id === button.dataset.reject && item.status === 'Pending'; });
        if (request) reject(request);
      });
    });
    container.querySelectorAll('[data-cancel]').forEach(function (button) {
      button.addEventListener('click', function () {
        const request = App.get('leaveRequests').find(function (item) { return item.id === button.dataset.cancel && item.employeeId === user.employeeId && item.status === 'Pending'; });
        if (!request || !confirm('Cancel your pending leave request?')) return;
        updateRequest(request.id, { status: 'Cancelled' });
        App.toast('Pending leave request cancelled.');
        App.refresh();
      });
    });
  }
  window.WorkforceLeave = { render: render };
}());
