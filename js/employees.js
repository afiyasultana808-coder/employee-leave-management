(function () {
  function modalMarkup(employee) {
    const departments = App.departments();
    const edit = Boolean(employee);
    return '<div class="modal-backdrop"><section class="modal modal-wide" role="dialog" aria-modal="true" aria-labelledby="employee-modal-title"><div class="modal-header"><div><h2 id="employee-modal-title">' + (edit ? 'Edit employee' : 'Add employee') + '</h2><p>' + (edit ? 'Update this employee’s information.' : 'Add a new member to your organization.') + '</p></div><button class="modal-close" type="button" aria-label="Close">×</button></div>' +
      '<form id="employee-form" novalidate><div class="modal-body"><div class="form-grid">' +
      field('Employee ID', 'id', employee ? employee.id : '', 'text', 'EMP-1008', edit) +
      field('Full name', 'name', employee ? employee.name : '', 'text', 'Employee full name') +
      field('Email address', 'email', employee ? employee.email : '', 'email', 'name@company.com') +
      field('Phone number', 'phone', employee ? employee.phone : '', 'tel', '+1 555 0100') +
      '<div class="form-field"><label for="employee-department">Department</label><select id="employee-department" name="department" required>' +
      '<option value="">Select department</option>' + departments.map(function (department) { return '<option value="' + App.escape(department) + '" ' + (employee && employee.department === department ? 'selected' : '') + '>' + App.escape(department) + '</option>'; }).join('') + '</select></div>' +
      field('Designation', 'designation', employee ? employee.designation : '', 'text', 'Job title') +
      field('Joining date', 'joiningDate', employee ? employee.joiningDate : '', 'date', '') +
      '</div></div><div class="modal-footer"><button class="button button-secondary" type="button" data-close>Cancel</button><button class="button button-primary" type="submit">' + (edit ? 'Save changes' : 'Add employee') + '</button></div></form></section></div>';
  }
  function field(label, name, value, type, placeholder, disabled) {
    return '<div class="form-field"><label for="employee-' + name + '">' + label + '</label><input id="employee-' + name + '" name="' + name + '" type="' + type + '" value="' + App.escape(value) + '" placeholder="' + App.escape(placeholder) + '" required ' + (disabled ? 'readonly aria-readonly="true"' : '') + '></div>';
  }
  function openForm(employeeId) {
    if (!App.isManager()) { App.toast('Only managers can manage employee records.', 'error'); return; }
    const employee = employeeId ? App.employee(employeeId) : null;
    if (employeeId && !employee) { App.toast('Employee record could not be found.', 'error'); return; }
    const backdrop = document.createElement('div');
    backdrop.innerHTML = modalMarkup(employee);
    const modal = backdrop.firstElementChild;
    document.body.appendChild(modal);
    const close = function () { modal.remove(); };
    modal.querySelector('.modal-close').addEventListener('click', close);
    modal.querySelector('[data-close]').addEventListener('click', close);
    modal.addEventListener('click', function (event) { if (event.target === modal) close(); });
    modal.querySelector('#employee-form').addEventListener('submit', function (event) {
      event.preventDefault();
      const form = event.currentTarget;
      if (!form.reportValidity()) return;
      const data = Object.fromEntries(new FormData(form).entries());
      Object.keys(data).forEach(function (key) { data[key] = data[key].trim(); });
      const employees = App.get('employees');
      if (['id', 'name', 'email', 'phone', 'department', 'designation', 'joiningDate'].some(function (key) { return !data[key]; })) {
        App.toast('Complete all employee fields before saving.', 'error');
        return;
      }
      if (!/^[A-Z0-9-]{3,20}$/i.test(data.id)) { App.toast('Employee ID must be 3–20 letters, numbers or hyphens.', 'error'); return; }
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(data.email)) { App.toast('Enter a valid email address.', 'error'); return; }
      data.email = data.email.toLowerCase();
      if (employees.some(function (item) { return String(item.id).toLowerCase() === data.id.toLowerCase() && (!employee || item.id !== employee.id); })) { App.toast('That employee ID is already in use.', 'error'); return; }
      if (employees.some(function (item) { return String(item.email).toLowerCase() === data.email && (!employee || item.id !== employee.id); })) { App.toast('That email address is already in use.', 'error'); return; }
      if (!App.departments().includes(data.department)) { App.toast('Choose a valid department.', 'error'); return; }
      if (employee) {
        const employeeRecord = employees.find(function (item) { return item.id === employee.id; });
        if (!employeeRecord) { App.toast('Employee record could not be found.', 'error'); return; }
        Object.assign(employeeRecord, data);
        App.set('employees', employees);
        const users = App.get('users');
        users.forEach(function (user) { if (user.employeeId === employeeRecord.id) user.email = employeeRecord.email; });
        App.set('users', users);
        App.toast('Employee details updated.');
      } else {
        employees.push(data);
        App.set('employees', employees);
        const balances = App.get('leaveBalances');
        balances[data.id] = { 'Casual Leave': 8, 'Sick Leave': 8, 'Earned Leave': 15 };
        App.set('leaveBalances', balances);
        App.toast('Employee added successfully.');
      }
      close();
      App.refresh();
    });
  }
  function openDetails(employeeId) {
    const employee = App.employee(employeeId);
    if (!employee) { App.toast('Employee record could not be found.', 'error'); return; }
    const modal = document.createElement('div');
    modal.className = 'modal-backdrop';
    modal.innerHTML = '<section class="modal" role="dialog" aria-modal="true" aria-labelledby="employee-details-title">' +
      '<div class="modal-header"><div><h2 id="employee-details-title">' + App.escape(employee.name) + '</h2><p>Employee details</p></div><button class="modal-close" type="button" aria-label="Close">×</button></div>' +
      '<div class="modal-body"><div class="profile-detail"><span>Employee ID</span><strong>' + App.escape(employee.id) + '</strong></div>' +
      '<div class="profile-detail"><span>Department</span><strong>' + App.escape(employee.department) + '</strong></div>' +
      '<div class="profile-detail"><span>Designation</span><strong>' + App.escape(employee.designation) + '</strong></div>' +
      '<div class="profile-detail"><span>Email</span><strong>' + App.escape(employee.email) + '</strong></div>' +
      '<div class="profile-detail"><span>Phone</span><strong>' + App.escape(employee.phone || '—') + '</strong></div>' +
      '<div class="profile-detail"><span>Joined</span><strong>' + App.dateLabel(employee.joiningDate) + '</strong></div></div>' +
      '<div class="modal-footer"><button class="button button-secondary" type="button" data-close>Close</button><button class="button button-primary" type="button" data-edit>Edit employee</button></div></section>';
    document.body.appendChild(modal);
    const close = function () { modal.remove(); };
    modal.querySelector('.modal-close').addEventListener('click', close);
    modal.querySelector('[data-close]').addEventListener('click', close);
    modal.addEventListener('click', function (event) { if (event.target === modal) close(); });
    modal.querySelector('[data-edit]').addEventListener('click', function () {
      close();
      openForm(employee.id);
    });
  }
  function render(container) {
    if (!App.isManager()) { container.innerHTML = '<div class="empty-state">Employee management is available to managers only.</div>'; return; }
    const employees = App.get('employees');
    const departmentFilter = container.dataset.departmentFilter || '';
    const searchTerm = container.dataset.employeeSearch || '';
    const filtered = employees.filter(function (employee) {
      const matchesDepartment = !departmentFilter || employee.department === departmentFilter;
      const searchable = [employee.name, employee.id, employee.email, employee.phone, employee.department, employee.designation].join(' ').toLowerCase();
      const matchesSearch = !searchTerm || searchable.includes(searchTerm.toLowerCase());
      return matchesDepartment && matchesSearch;
    });
    container.innerHTML = '<div class="page-heading"><div><span class="eyebrow">PEOPLE DIRECTORY</span><h1>Employees</h1><p>Manage your people, their roles and department details.</p></div><button class="button button-primary" id="add-employee"><span class="button-icon">＋</span> Add employee</button></div>' +
      '<div class="toolbar"><div class="search-wrap"><span>⌕</span><input class="search-input" id="employee-search" type="search" placeholder="Search name, ID, department or contact..." value="' + App.escape(searchTerm) + '"></div>' +
      '<select class="control select-control" id="department-filter"><option value="">All departments</option>' + App.departments().map(function (department) { return '<option value="' + App.escape(department) + '" ' + (departmentFilter === department ? 'selected' : '') + '>' + App.escape(department) + '</option>'; }).join('') + '</select><span class="section-kicker">' + filtered.length + ' EMPLOYEES</span></div>' +
      '<section class="table-card employee-table-card"><div class="table-scroll"><table class="data-table employee-table"><thead><tr><th>EMPLOYEE</th><th>EMPLOYEE ID</th><th>DEPARTMENT</th><th>DESIGNATION</th><th>JOINED</th><th>CONTACT</th><th>ACTIONS</th></tr></thead><tbody>' +
      (filtered.length ? filtered.map(function (employee) {
        return '<tr><td><div class="employee-cell"><span class="mini-avatar">' + App.initials(employee.name) + '</span><span><strong>' + App.escape(employee.name) + '</strong><small>' + App.escape(employee.email) + '</small></span></div></td><td>' + App.escape(employee.id) + '</td><td><span class="dept-tag">' + App.escape(employee.department) + '</span></td><td>' + App.escape(employee.designation) + '</td><td>' + App.dateLabel(employee.joiningDate, { month: 'short', day: 'numeric', year: 'numeric' }) + '</td><td>' + App.escape(employee.phone || '—') + '</td><td><div class="table-actions employee-actions"><button class="text-button" data-view="' + App.escape(employee.id) + '" aria-label="View ' + App.escape(employee.name) + ' details">View</button><button class="text-button" data-edit="' + App.escape(employee.id) + '">Edit</button><button class="text-button danger" data-delete="' + App.escape(employee.id) + '">Delete</button></div></td></tr>';
      }).join('') : '<tr><td colspan="7"><div class="empty-state"><strong>No employees found</strong>Try changing your search or department filter.</div></td></tr>') +
      '</tbody></table></div><div class="table-footer"><span>Showing ' + filtered.length + ' of ' + employees.length + ' employees</span><span>Employee records</span></div></section>';
    container.querySelector('#add-employee').addEventListener('click', function () { openForm(); });
    container.querySelector('#employee-search').addEventListener('input', function (event) {
      container.dataset.employeeSearch = event.target.value;
      render(container);
      const search = container.querySelector('#employee-search');
      search.focus();
      search.setSelectionRange(search.value.length, search.value.length);
    });
    container.querySelector('#department-filter').addEventListener('change', function (event) { container.dataset.departmentFilter = event.target.value; render(container); });
    container.querySelectorAll('[data-edit]').forEach(function (button) { button.addEventListener('click', function () { openForm(button.dataset.edit); }); });
    container.querySelectorAll('[data-view]').forEach(function (button) { button.addEventListener('click', function () { openDetails(button.dataset.view); }); });
    container.querySelectorAll('[data-delete]').forEach(function (button) {
      button.addEventListener('click', function () {
        const employee = App.employee(button.dataset.delete);
        if (!employee) { App.toast('Employee record could not be found.', 'error'); return; }
        if (!confirm('Delete ' + employee.name + '? Their assignments and leave balance will also be removed. Existing leave history will remain.')) return;
        App.set('employees', App.get('employees').filter(function (item) { return item.id !== employee.id; }));
        App.set('shiftAssignments', App.get('shiftAssignments').filter(function (item) { return item.employeeId !== employee.id; }));
        App.set('users', App.get('users').filter(function (user) { return user.employeeId !== employee.id; }));
        const balances = App.get('leaveBalances');
        delete balances[employee.id];
        App.set('leaveBalances', balances);
        App.toast('Employee record deleted.');
        App.refresh();
      });
    });
  }
  window.WorkforceEmployees = { render: render, openForm: openForm, openDetails: openDetails };
}());
