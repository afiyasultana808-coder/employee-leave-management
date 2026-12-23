(function () {
  // Keep the table and CSV export based on the same filtered records.
  function reportRows(kind, filters) {
    const employeeFilter = filters.employeeId;
    const departmentFilter = filters.department;
    const from = filters.from;
    const to = filters.to;
    const employees = App.get('employees');
    function matches(employeeId, department, startDate, endDate) {
      if (employeeFilter && employeeId !== employeeFilter) return false;
      if (departmentFilter && department !== departmentFilter) return false;
      if (from && endDate < from) return false;
      if (to && startDate > to) return false;
      return true;
    }
    if (kind === 'employees') {
      return employees.filter(function (employee) {
        return matches(employee.id, employee.department, employee.joiningDate, employee.joiningDate);
      }).map(function (employee) {
        return {
          employee: employee.name, employeeId: employee.id, department: employee.department,
          designation: employee.designation, email: employee.email, phone: employee.phone || '',
          joiningDate: employee.joiningDate
        };
      }).sort(function (a, b) { return a.employee.localeCompare(b.employee); });
    }
    if (kind === 'shifts' || kind === 'hours') {
      return App.get('shiftAssignments').filter(function (assignment) {
        const employee = employees.find(function (item) { return item.id === assignment.employeeId; });
        return employee && matches(employee.id, employee.department, assignment.date, assignment.date);
      }).map(function (assignment) {
        const employee = employees.find(function (item) { return item.id === assignment.employeeId; });
        const shift = App.get('shifts').find(function (item) { return item.id === assignment.shiftId; });
        let hours = 0;
        if (shift) {
          const startParts = shift.start.split(':').map(Number);
          const endParts = shift.end.split(':').map(Number);
          let minutes = (endParts[0] * 60 + endParts[1]) - (startParts[0] * 60 + startParts[1]);
          if (minutes <= 0) minutes += 24 * 60;
          hours = minutes / 60;
        }
        return {
          employee: employee.name, employeeId: employee.id, department: employee.department,
          date: assignment.date, shift: shift ? shift.name : 'Removed shift',
          start: shift ? App.formatTime(shift.start) : '', end: shift ? App.formatTime(shift.end) : '', hours: hours
        };
      }).sort(function (a, b) { return a.date.localeCompare(b.date) || a.employee.localeCompare(b.employee); });
    }
    return App.get('leaveRequests').filter(function (request) {
      if (kind === 'approved' && request.status !== 'Approved') return false;
      return matches(request.employeeId, request.department, request.startDate, request.endDate);
    }).map(function (request) {
      return {
        employee: request.employeeName || App.fullName(request.employeeId),
        employeeId: request.employeeId, department: request.department || '',
        type: request.type, startDate: request.startDate, endDate: request.endDate,
        days: App.dayCount(request.startDate, request.endDate), status: request.status,
        reason: request.reason, remarks: request.remarks || ''
      };
    }).sort(function (a, b) { return b.startDate.localeCompare(a.startDate); });
  }
  function csvValue(value) {
    let text = String(value == null ? '' : value);
    if (/^[\t\r ]*[=+\-@]/.test(text)) text = "'" + text;
    return '"' + text.replace(/"/g, '""') + '"';
  }
  function csvCellValue(key, value) {
    if (['joiningDate', 'startDate', 'endDate', 'date'].indexOf(key) === -1 || value == null) return value;
    const text = String(value);
    const match = text.match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (!match) return value;
    const date = new Date(text + 'T00:00:00');
    if (Number.isNaN(date.getTime()) || date.getFullYear() !== Number(match[1]) ||
        date.getMonth() + 1 !== Number(match[2]) || date.getDate() !== Number(match[3])) return value;
    return match[3] + '-' + match[2] + '-' + match[1];
  }
  function downloadCsv(headers, rows, filename) {
    const content = [headers.map(function (header) { return header.label; })]
      .concat(rows.map(function (row) { return headers.map(function (header) { return row[header.key]; }); }))
      .map(function (line, index) {
        return line.map(function (value, columnIndex) {
          const header = headers[columnIndex];
          return csvValue(index === 0 ? value : csvCellValue(header.key, value));
        }).join(',');
      }).join('\r\n');
    const blob = new Blob(['\ufeff' + content], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
  }
  function render(container) {
    if (!App.isManager()) {
      container.innerHTML = '<div class="page-heading"><div><span class="eyebrow">REPORTING</span><h1>Reports</h1><p>Reports are available to managers only.</p></div></div>';
      return;
    }
    const kind = container.dataset.reportKind || 'leave';
    const employeeId = container.dataset.reportEmployee || '';
    const department = container.dataset.reportDepartment || '';
    const from = container.dataset.reportFrom || '';
    const to = container.dataset.reportTo || '';
    const filters = { employeeId: employeeId, department: department, from: from, to: to };
    const rows = reportRows(kind, filters);
    const configs = {
      employees: { title: 'Employee directory report', headers: [{ key: 'employee', label: 'EMPLOYEE' }, { key: 'employeeId', label: 'EMPLOYEE ID' }, { key: 'department', label: 'DEPARTMENT' }, { key: 'designation', label: 'DESIGNATION' }, { key: 'email', label: 'EMAIL' }, { key: 'phone', label: 'PHONE' }, { key: 'joiningDate', label: 'JOINING DATE' }] },
      leave: { title: 'Employee leave report', headers: [{ key: 'employee', label: 'Employee Name' }, { key: 'employeeId', label: 'Employee ID' }, { key: 'department', label: 'Department' }, { key: 'type', label: 'Leave Type' }, { key: 'startDate', label: 'Start Date' }, { key: 'endDate', label: 'End Date' }, { key: 'days', label: 'Total Days' }, { key: 'status', label: 'Status' }, { key: 'reason', label: 'Reason' }] },
      approved: { title: 'Approved leave report', headers: [{ key: 'employee', label: 'Employee Name' }, { key: 'employeeId', label: 'Employee ID' }, { key: 'department', label: 'Department' }, { key: 'type', label: 'Leave Type' }, { key: 'startDate', label: 'Start Date' }, { key: 'endDate', label: 'End Date' }, { key: 'days', label: 'Total Days' }, { key: 'status', label: 'Status' }, { key: 'reason', label: 'Reason' }] },
      shifts: { title: 'Shift assignment report', headers: [{ key: 'employee', label: 'EMPLOYEE' }, { key: 'employeeId', label: 'EMPLOYEE ID' }, { key: 'department', label: 'DEPARTMENT' }, { key: 'date', label: 'DATE' }, { key: 'shift', label: 'SHIFT' }, { key: 'start', label: 'START' }, { key: 'end', label: 'END' }] },
      hours: { title: 'Employee working hours', headers: [{ key: 'employee', label: 'EMPLOYEE' }, { key: 'employeeId', label: 'EMPLOYEE ID' }, { key: 'department', label: 'DEPARTMENT' }, { key: 'date', label: 'DATE' }, { key: 'shift', label: 'SHIFT' }, { key: 'hours', label: 'HOURS' }] }
    };
    const config = configs[kind] || configs.leave;
    const totalHours = rows.reduce(function (sum, row) { return sum + Number(row.hours || 0); }, 0);
    const approvedCount = kind === 'shifts' || kind === 'hours' ? rows.length : rows.filter(function (row) { return row.status === 'Approved'; }).length;
    const pendingCount = kind === 'shifts' || kind === 'hours' ? 0 : rows.filter(function (row) { return row.status === 'Pending'; }).length;
    const departmentCount = new Set(rows.map(function (row) { return row.department; }).filter(Boolean)).size;
    const secondMetricLabel = kind === 'employees' ? 'Departments represented' : kind === 'hours' ? 'Total scheduled hours' : kind === 'shifts' ? 'Assignments shown' : 'Approved requests';
    const secondMetricValue = kind === 'employees' ? departmentCount : kind === 'hours' ? totalHours : approvedCount;
    const thirdMetricLabel = kind === 'employees' ? 'Joining-date filter' : kind === 'shifts' || kind === 'hours' ? 'Employees included' : 'Pending requests';
    const thirdMetricValue = kind === 'employees'
      ? (from || to ? (from || 'Any date') + ' – ' + (to || 'Any date') : 'All dates')
      : kind === 'shifts' || kind === 'hours' ? new Set(rows.map(function (row) { return row.employeeId; })).size : pendingCount;
    container.innerHTML = '<div class="page-heading"><div><span class="eyebrow">PEOPLE ANALYTICS</span><h1>Reports</h1><p>Explore workforce activity and export filtered records as CSV.</p></div><button class="button button-primary" id="download-report">↓ Download CSV</button></div>' +
      '<div class="tabs" role="tablist">' +
      [['employees', 'Employees'], ['leave', 'All leave'], ['approved', 'Approved leave'], ['shifts', 'Shift assignments'], ['hours', 'Working hours']].map(function (item) {
        return '<button class="tab-button ' + (kind === item[0] ? 'active' : '') + '" data-report-kind="' + item[0] + '" role="tab" aria-selected="' + (kind === item[0] ? 'true' : 'false') + '">' + item[1] + '</button>';
      }).join('') + '</div>' +
      '<div class="toolbar"><select class="control select-control" id="report-employee"><option value="">All employees</option>' + App.get('employees').map(function (employee) {
        return '<option value="' + App.escape(employee.id) + '" ' + (employeeId === employee.id ? 'selected' : '') + '>' + App.escape(employee.name) + '</option>';
      }).join('') + '</select><select class="control select-control" id="report-department"><option value="">All departments</option>' + App.departments().map(function (item) {
        return '<option value="' + App.escape(item) + '" ' + (department === item ? 'selected' : '') + '>' + App.escape(item) + '</option>';
      }).join('') + '</select><label class="section-kicker" for="report-from">FROM</label><input class="control" id="report-from" type="date" value="' + App.escape(from) + '"><label class="section-kicker" for="report-to">TO</label><input class="control" id="report-to" type="date" value="' + App.escape(to) + '"></div>' +
      '<div class="report-summary"><div class="report-tile"><span>' + (kind === 'employees' ? 'Employees in view' : 'Records in view') + '</span><strong>' + rows.length + '</strong></div><div class="report-tile"><span>' + secondMetricLabel + '</span><strong>' + secondMetricValue + '</strong></div><div class="report-tile"><span>' + thirdMetricLabel + '</span><strong>' + App.escape(thirdMetricValue) + '</strong></div></div>' +
      '<section class="table-card"><div class="table-scroll"><table class="data-table"><thead><tr>' + config.headers.map(function (header) { return '<th>' + header.label + '</th>'; }).join('') + '</tr></thead><tbody>' +
      (rows.length ? rows.map(function (row) {
        return '<tr>' + config.headers.map(function (header) {
          const value = row[header.key];
          if (header.key === 'status') return '<td><span class="status-badge status-' + App.escape(String(value).toLowerCase()) + '">' + App.escape(value) + '</span></td>';
          if (header.key === 'employee') return '<td><div class="employee-cell"><span class="mini-avatar">' + App.initials(value) + '</span><strong>' + App.escape(value) + '</strong></div></td>';
          if (header.key === 'startDate' || header.key === 'endDate' || header.key === 'date' || header.key === 'joiningDate') return '<td>' + App.dateLabel(value) + '</td>';
          return '<td>' + App.escape(value) + '</td>';
        }).join('') + '</tr>';
      }).join('') : '<tr><td colspan="' + config.headers.length + '"><div class="empty-state"><strong>No records match these filters</strong>Adjust your date range, employee or department.</div></td></tr>') +
      '</tbody></table></div><div class="table-footer"><span>' + config.title + '</span><span>' + rows.length + ' row(s)</span></div></section>';
    container.querySelectorAll('[data-report-kind]').forEach(function (button) {
      button.addEventListener('click', function () { container.dataset.reportKind = button.dataset.reportKind; render(container); });
    });
    ['report-employee', 'report-department', 'report-from', 'report-to'].forEach(function (id) {
      container.querySelector('#' + id).addEventListener('change', function (event) {
        const mapping = { 'report-employee': 'reportEmployee', 'report-department': 'reportDepartment', 'report-from': 'reportFrom', 'report-to': 'reportTo' };
        container.dataset[mapping[id]] = event.target.value;
        render(container);
      });
    });
    container.querySelector('#download-report').addEventListener('click', function () {
      if (from && to && from > to) { App.toast('The report start date must be on or before the end date.', 'error'); return; }
      if (!rows.length) { App.toast('There are no rows to download for these filters.', 'error'); return; }
      downloadCsv(config.headers, rows, 'workforce-' + kind + '-' + new Date().toISOString().slice(0, 10) + '.csv');
      App.toast('CSV report downloaded.');
    });
  }
  window.WorkforceReports = { render: render };
}());
