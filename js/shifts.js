(function () {
  function mondayOf(date) {
    const value = new Date(date + 'T00:00:00');
    value.setDate(value.getDate() - ((value.getDay() + 6) % 7));
    return value;
  }
  function dateString(date) {
    return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
  }
  function dateRange(start, length) {
    return Array.from({ length: length }, function (_, index) {
      const date = new Date(start);
      date.setDate(start.getDate() + index);
      return dateString(date);
    });
  }
  function shiftName(id) {
    const shift = App.get('shifts').find(function (item) { return item.id === id; });
    return shift ? shift.name : 'Removed shift';
  }
  function assignmentInterval(assignment, shifts) {
    const shift = shifts.find(function (item) { return item.id === assignment.shiftId; });
    const startParts = String(shift && shift.start || '').match(/^([01]\d|2[0-3]):([0-5]\d)$/);
    const endParts = String(shift && shift.end || '').match(/^([01]\d|2[0-3]):([0-5]\d)$/);
    const dateParts = String(assignment.date || '').match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (!startParts || !endParts || !dateParts) return null;
    const dayStart = Date.UTC(Number(dateParts[1]), Number(dateParts[2]) - 1, Number(dateParts[3]));
    const startMinute = Number(startParts[1]) * 60 + Number(startParts[2]);
    const endMinute = Number(endParts[1]) * 60 + Number(endParts[2]);
    const start = dayStart + startMinute * 60000;
    const end = dayStart + (endMinute <= startMinute ? endMinute + 1440 : endMinute) * 60000;
    return { start: start, end: end };
  }
  function assignmentsOverlap(first, second, shifts) {
    if (first.employeeId !== second.employeeId) return false;
    const firstInterval = assignmentInterval(first, shifts);
    const secondInterval = assignmentInterval(second, shifts);
    return Boolean(firstInterval && secondInterval &&
      firstInterval.start < secondInterval.end && firstInterval.end > secondInterval.start);
  }
  function openAssignmentForm(assignment) {
    if (!App.isManager()) return;
    const employees = App.get('employees');
    const shifts = App.get('shifts');
    const departments = App.departments();
    const assignedEmployee = assignment && employees.find(function (employee) { return employee.id === assignment.employeeId; });
    const modal = document.createElement('div');
    modal.className = 'modal-backdrop';
    modal.innerHTML = '<section class="modal" role="dialog" aria-modal="true" aria-labelledby="assignment-title"><div class="modal-header"><div><h2 id="assignment-title">' + (assignment ? 'Edit shift assignment' : 'Assign a shift') + '</h2><p>Choose the work date, shift, department and employee.</p></div><button class="modal-close" type="button" aria-label="Close">×</button></div>' +
      '<form id="assignment-form" novalidate><div class="modal-body"><div class="form-grid"><div class="form-field full"><label for="assign-date">Work date</label><input id="assign-date" name="date" type="date" required value="' + App.escape(assignment ? assignment.date : dateString(new Date())) + '"></div>' +
      '<div class="form-field full"><label for="assign-shift">Shift type</label><select id="assign-shift" name="shiftId" required><option value="">Select shift</option>' +
      shifts.map(function (shift) { return '<option value="' + App.escape(shift.id) + '" ' + (assignment && assignment.shiftId === shift.id ? 'selected' : '') + '>' + App.escape(shift.name + ' · ' + App.timeRange(shift.start, shift.end)) + '</option>'; }).join('') +
      '</select></div><div class="form-field full"><label for="assign-department">Department</label><select id="assign-department" name="department" required><option value="">Select department</option>' +
      departments.map(function (department) { return '<option value="' + App.escape(department) + '" ' + (assignedEmployee && assignedEmployee.department === department ? 'selected' : '') + '>' + App.escape(department) + '</option>'; }).join('') +
      '</select></div><div class="form-field full"><label for="assign-employee">Employee</label><select id="assign-employee" name="employeeId" required disabled><option value="">Select a department first</option></select></div></div></div>' +
      '<div class="modal-footer"><button class="button button-secondary" type="button" data-close>Cancel</button><button class="button button-primary" type="submit">' + (assignment ? 'Save assignment' : 'Create assignment') + '</button></div></form></section>';
    document.body.appendChild(modal);
    const close = function () { modal.remove(); };
    modal.querySelector('.modal-close').addEventListener('click', close);
    modal.querySelector('[data-close]').addEventListener('click', close);
    modal.addEventListener('click', function (event) { if (event.target === modal) close(); });
    const departmentSelect = modal.querySelector('#assign-department');
    const employeeSelect = modal.querySelector('#assign-employee');
    const populateEmployees = function (selectedEmployeeId) {
      const eligibleEmployees = employees.filter(function (employee) { return employee.department === departmentSelect.value; });
      employeeSelect.innerHTML = '<option value="">Select employee</option>' +
        eligibleEmployees.map(function (employee) {
          return '<option value="' + App.escape(employee.id) + '">' + App.escape(employee.name + ' · ' + employee.id) + '</option>';
        }).join('');
      employeeSelect.disabled = !departmentSelect.value;
      if (eligibleEmployees.some(function (employee) { return employee.id === selectedEmployeeId; })) employeeSelect.value = selectedEmployeeId;
    };
    departmentSelect.addEventListener('change', function () { populateEmployees(''); });
    populateEmployees(assignment ? assignment.employeeId : '');
    modal.querySelector('#assignment-form').addEventListener('submit', function (event) {
      event.preventDefault();
      const form = event.currentTarget;
      if (!form.reportValidity()) return;
      const data = Object.fromEntries(new FormData(form).entries());
      const department = data.department;
      delete data.department;
      const employee = App.employee(data.employeeId);
      const assignments = App.get('shiftAssignments');
      const shiftTypes = App.get('shifts');
      const candidate = { date: data.date, shiftId: data.shiftId, employeeId: data.employeeId };
      if (!assignmentInterval(candidate, shiftTypes)) { App.toast('Choose a valid work date and shift time.', 'error'); return; }
      const overlapping = assignments.find(function (item) {
        return (!assignment || item.id !== assignment.id) && assignmentsOverlap(candidate, item, shiftTypes);
      });
      if (overlapping) {
        App.toast('This employee already has a shift that overlaps the selected working hours.', 'error');
        return;
      }
      const interval = assignmentInterval(candidate, shiftTypes);
      const lastWorkDate = new Date(interval.end - 1).toISOString().slice(0, 10);
      const approvedLeave = App.get('leaveRequests').find(function (request) {
        return request.employeeId === data.employeeId && request.status === 'Approved' &&
          request.startDate <= lastWorkDate && request.endDate >= data.date;
      });
      if (approvedLeave) { App.toast('This employee has approved leave during the selected shift.', 'error'); return; }
      if (!employee || employee.department !== department || !shiftTypes.some(function (item) { return item.id === data.shiftId; })) { App.toast('Choose an employee from the selected department and a valid shift.', 'error'); return; }
      if (assignment) {
        const assignmentRecord = assignments.find(function (item) { return item.id === assignment.id; });
        if (!assignmentRecord) { App.toast('Shift assignment could not be found.', 'error'); return; }
        Object.assign(assignmentRecord, data);
        App.set('shiftAssignments', assignments);
        App.toast('Shift assignment updated.');
      } else {
        assignments.push(Object.assign({ id: App.makeId('ASG') }, data));
        App.set('shiftAssignments', assignments);
        App.toast('Shift assigned successfully.');
      }
      close();
      App.refresh();
    });
  }
  function autoAssignDateRange(startDate, endDate) {
    if (!startDate || !endDate || endDate < startDate) return null;
    const start = new Date(startDate + 'T00:00:00');
    const end = new Date(endDate + 'T00:00:00');
    if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) ||
        dateString(start) !== startDate || dateString(end) !== endDate) return null;
    const startParts = startDate.split('-').map(Number);
    const endParts = endDate.split('-').map(Number);
    const length = (Date.UTC(endParts[0], endParts[1] - 1, endParts[2]) -
      Date.UTC(startParts[0], startParts[1] - 1, startParts[2])) / 86400000 + 1;
    if (length > 366) return null;
    return dateRange(start, length);
  }
  function buildAutoAssignPlan(dates, selectedDays) {
    const employees = App.get('employees');
    const shifts = App.get('shifts');
    const assignments = App.get('shiftAssignments');
    const leaves = App.get('leaveRequests');
    const today = dateString(new Date());
    const weekdays = {};
    selectedDays.forEach(function (day) { weekdays[day] = true; });
    const workDates = dates.filter(function (date) {
      return weekdays[new Date(date + 'T00:00:00').getDay()];
    });
    const pastDates = workDates.filter(function (date) { return date < today; });
    const scheduleDates = workDates.filter(function (date) { return date >= today; });
    const assignedDays = {};
    const shiftCounts = {};
    const employeeAssignments = {};
    assignments.forEach(function (assignment) {
      assignedDays[assignment.employeeId + '|' + assignment.date] = true;
      if (!employeeAssignments[assignment.employeeId]) employeeAssignments[assignment.employeeId] = [];
      employeeAssignments[assignment.employeeId].push(assignment);
      if (!shiftCounts[assignment.employeeId]) shiftCounts[assignment.employeeId] = {};
      shiftCounts[assignment.employeeId][assignment.shiftId] = (shiftCounts[assignment.employeeId][assignment.shiftId] || 0) + 1;
    });
    let skippedAssigned = 0;
    let skippedLeave = 0;
    const plannedAssignments = [];
    scheduleDates.forEach(function (date) {
      const dateIndex = dates.indexOf(date);
      employees.forEach(function (employee, employeeIndex) {
        const assignmentKey = employee.id + '|' + date;
        if (assignedDays[assignmentKey]) { skippedAssigned += 1; return; }
        const counts = shiftCounts[employee.id] || (shiftCounts[employee.id] = {});
        let leaveConflict = false;
        const availableShifts = shifts.filter(function (shift) {
          const candidate = { employeeId: employee.id, shiftId: shift.id, date: date };
          const interval = assignmentInterval(candidate, shifts);
          if (!interval) return false;
          const lastWorkDate = new Date(interval.end - 1).toISOString().slice(0, 10);
          const onLeave = leaves.some(function (leave) {
            return leave.employeeId === employee.id && leave.status === 'Approved' &&
              leave.startDate <= lastWorkDate && leave.endDate >= date;
          });
          if (onLeave) {
            leaveConflict = true;
            return false;
          }
          return !(employeeAssignments[employee.id] || []).some(function (existing) {
            return assignmentsOverlap(candidate, existing, shifts);
          });
        });
        if (!availableShifts.length) {
          if (leaveConflict) skippedLeave += 1;
          else skippedAssigned += 1;
          return;
        }
        const lowestCount = Math.min.apply(null, availableShifts.map(function (shift) { return counts[shift.id] || 0; }));
        const choices = availableShifts.filter(function (shift) { return (counts[shift.id] || 0) === lowestCount; });
        const shift = choices[(employeeIndex + dateIndex) % choices.length];
        const plannedAssignment = { employeeId: employee.id, shiftId: shift.id, date: date };
        plannedAssignments.push(plannedAssignment);
        if (!employeeAssignments[employee.id]) employeeAssignments[employee.id] = [];
        employeeAssignments[employee.id].push(plannedAssignment);
        assignedDays[assignmentKey] = true;
        counts[shift.id] = (counts[shift.id] || 0) + 1;
      });
    });

    const employeeById = {};
    employees.forEach(function (employee) { employeeById[employee.id] = employee; });
    const shiftById = {};
    shifts.forEach(function (shift) { shiftById[shift.id] = shift; });
    const coverageByKey = {};
    scheduleDates.forEach(function (date) {
      shifts.forEach(function (shift) {
        App.departments().forEach(function (department) {
          const required = Number(shift.requirements && shift.requirements[department] || 0);
          if (required > 0) {
            const key = date + '|' + shift.id + '|' + department;
            coverageByKey[key] = { date: date, shiftId: shift.id, department: department, required: required, employeeIds: [] };
          }
        });
      });
    });
    assignments.concat(plannedAssignments).forEach(function (assignment) {
      if (scheduleDates.indexOf(assignment.date) === -1) return;
      const employee = employeeById[assignment.employeeId];
      const shift = shiftById[assignment.shiftId];
      if (!employee || !shift) return;
      const key = assignment.date + '|' + assignment.shiftId + '|' + employee.department;
      if (!coverageByKey[key]) {
        coverageByKey[key] = {
          date: assignment.date,
          shiftId: assignment.shiftId,
          department: employee.department,
          required: Number(shift.requirements && shift.requirements[employee.department] || 0),
          employeeIds: []
        };
      }
      if (coverageByKey[key].employeeIds.indexOf(employee.id) === -1) coverageByKey[key].employeeIds.push(employee.id);
    });
    const coverage = Object.keys(coverageByKey).map(function (key) {
      const group = coverageByKey[key];
      const availableEmployees = group.employeeIds.filter(function (employeeId) {
        const candidate = { employeeId: employeeId, shiftId: group.shiftId, date: group.date };
        const interval = assignmentInterval(candidate, shifts);
        const lastWorkDate = interval ? new Date(interval.end - 1).toISOString().slice(0, 10) : group.date;
        return !leaves.some(function (leave) {
          return leave.employeeId === employeeId && leave.status === 'Approved' &&
            leave.startDate <= lastWorkDate && leave.endDate >= group.date;
        });
      }).map(function (employeeId) { return employeeById[employeeId].name; });
      const available = availableEmployees.length;
      return {
        date: group.date,
        department: group.department,
        shift: shiftById[group.shiftId],
        available: available,
        required: group.required,
        availableEmployees: availableEmployees,
        status: group.required > 0 && available < group.required ? 'Understaffed' : group.required > 0 ? 'Covered' : 'No minimum'
      };
    }).sort(function (a, b) {
      return a.date.localeCompare(b.date) || a.department.localeCompare(b.department) ||
        String(a.shift && a.shift.name || '').localeCompare(String(b.shift && b.shift.name || ''));
    });
    return {
      assignments: plannedAssignments,
      coverage: coverage,
      skippedPast: pastDates.length * employees.length,
      skippedAssigned: skippedAssigned,
      skippedLeave: skippedLeave,
      pastDates: pastDates,
      signature: JSON.stringify({ employees: employees, shifts: shifts, assignments: assignments, leaves: leaves })
    };
  }
  function autoAssignPreviewMarkup(plan, dataChanged) {
    const employeeById = {};
    const shiftById = {};
    App.get('employees').forEach(function (employee) { employeeById[employee.id] = employee; });
    App.get('shifts').forEach(function (shift) { shiftById[shift.id] = shift; });
    const underMinimum = plan.coverage.filter(function (group) { return group.status === 'Understaffed'; }).length;
    const covered = plan.coverage.filter(function (group) { return group.status === 'Covered'; }).length;
    const assignmentRows = plan.assignments.map(function (assignment) {
      const employee = employeeById[assignment.employeeId];
      const shift = shiftById[assignment.shiftId];
      return '<tr><td>' + App.escape(App.dateLabel(assignment.date, { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' })) + '</td>' +
        '<td><strong>' + App.escape(employee ? employee.name : 'Former employee') + '</strong></td><td>' + App.escape(employee ? employee.department : '—') + '</td>' +
        '<td>' + App.escape(shift ? shift.name : 'Removed shift') + '</td><td>' + (shift ? App.escape(App.timeRange(shift.start, shift.end)) : '—') + '</td></tr>';
    }).join('');
    const coverageRows = plan.coverage.map(function (group) {
      const statusClass = group.status === 'Understaffed' ? 'understaffed' : group.status === 'Covered' ? 'covered' : 'no-minimum';
      return '<tr><td>' + App.escape(App.dateLabel(group.date, { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' })) + '</td>' +
        '<td>' + App.escape(group.department) + '</td><td>' + App.escape(group.shift ? group.shift.name : 'Removed shift') + '</td>' +
        '<td>' + group.available + '<small>' + App.escape(group.availableEmployees.length ? group.availableEmployees.join(', ') : 'None') + '</small></td>' +
        '<td>' + group.required + '</td><td><span class="auto-assign-coverage-state ' + statusClass + '">' + App.escape(group.status) + '</span></td></tr>';
    }).join('');
    const pastDates = plan.pastDates.map(function (date) {
      return App.escape(App.dateLabel(date, { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' }));
    }).join(', ');
    const coverageMessage = underMinimum
      ? '<div class="auto-assign-coverage-warning" role="status"><strong>' + underMinimum + ' shift group(s) are below minimum staffing.</strong><span>' + covered + ' group(s) meet minimum staffing. Review coverage before confirming.</span></div>'
      : covered
        ? '<div class="auto-assign-coverage-ok" role="status"><strong>Minimum staffing check passed.</strong><span>' + covered + ' group(s) meet their staffing requirements.</span></div>'
        : '<div class="auto-assign-coverage-ok" role="status"><strong>No minimum staffing groups to validate.</strong><span>Choose future workdays with staffing requirements to review coverage.</span></div>';
    return '<div class="auto-assign-preview-heading"><div><h3 tabindex="-1">Roster preview</h3><p>Review new assignments and staffing coverage before saving.</p></div></div>' +
      (dataChanged ? '<div class="auto-assign-change-warning" role="alert"><strong>Roster data changed.</strong> Review this updated preview before confirming again.</div>' : '') +
      '<div class="auto-assign-summary"><div><span>New assignments</span><strong>' + plan.assignments.length + '</strong></div><div><span>Existing assignments preserved</span><strong>' + plan.skippedAssigned + '</strong></div>' +
      '<div><span>Approved leave protected</span><strong>' + plan.skippedLeave + '</strong></div><div><span>Past workday slots skipped</span><strong>' + plan.skippedPast + '</strong></div></div>' +
      (pastDates ? '<div class="auto-assign-past-warning"><strong>Past workdays will be skipped:</strong><span>' + pastDates + '</span></div>' : '') +
      coverageMessage +
      '<section class="auto-assign-preview-section"><h4>New shift assignments</h4><div class="auto-assign-table-wrap"><table class="data-table auto-assign-preview-table"><thead><tr><th>WORK DATE</th><th>EMPLOYEE</th><th>DEPARTMENT</th><th>SHIFT</th><th>WORKING HOURS</th></tr></thead><tbody>' +
      (assignmentRows || '<tr><td colspan="5"><div class="empty-state"><strong>No new assignments</strong>Selected dates may be in the past, already assigned, or covered by approved leave.</div></td></tr>') + '</tbody></table></div></section>' +
      '<section class="auto-assign-preview-section"><h4>Staffing coverage</h4><div class="auto-assign-table-wrap auto-assign-coverage-wrap"><table class="data-table auto-assign-preview-table"><thead><tr><th>WORK DATE</th><th>DEPARTMENT</th><th>SHIFT</th><th>AVAILABLE STAFF</th><th>MINIMUM</th><th>STATUS</th></tr></thead><tbody>' +
      (coverageRows || '<tr><td colspan="6"><div class="empty-state">No future selected workdays to validate.</div></td></tr>') + '</tbody></table></div></section>';
  }
  function openAutoAssign(dates) {
    if (!App.isManager()) return;
    const weekdays = [
      { value: 1, label: 'Mon', full: 'Monday' },
      { value: 2, label: 'Tue', full: 'Tuesday' },
      { value: 3, label: 'Wed', full: 'Wednesday' },
      { value: 4, label: 'Thu', full: 'Thursday' },
      { value: 5, label: 'Fri', full: 'Friday' },
      { value: 6, label: 'Sat', full: 'Saturday' },
      { value: 0, label: 'Sun', full: 'Sunday' }
    ];
    const initialStartDate = dates[0] || dateString(new Date());
    const initialEndDate = dates[dates.length - 1] || initialStartDate;
    const modal = document.createElement('div');
    modal.className = 'modal-backdrop';
    modal.innerHTML = '<section class="modal modal-wide auto-assign-modal" role="dialog" aria-modal="true" aria-labelledby="auto-assign-title"><div class="modal-header"><div><h2 id="auto-assign-title">Auto-assign shifts</h2><p>Choose the schedule dates and workdays for a fair rotating roster.</p></div><button class="modal-close" type="button" aria-label="Close">×</button></div>' +
      '<form id="auto-assign-form"><div class="modal-body"><div class="auto-assign-setup">' +
      '<div class="auto-assign-date-fields"><label class="form-field"><span class="field-label">Start date</span><input id="auto-assign-start" type="date" value="' + App.escape(initialStartDate) + '" required></label>' +
      '<label class="form-field"><span class="field-label">End date</span><input id="auto-assign-end" type="date" value="' + App.escape(initialEndDate) + '" required></label></div>' +
      '<div class="auto-assign-weekday-heading"><div><span class="field-label">Working days</span><p>Select the weekdays to include in the roster.</p></div><span class="auto-assign-day-count" id="auto-assign-day-count" aria-live="polite">5 days selected</span></div>' +
      '<div class="auto-assign-weekdays" role="group" aria-label="Select working weekdays">' +
      weekdays.map(function (day) { return '<button class="auto-assign-weekday' + (day.value >= 1 && day.value <= 5 ? ' selected' : '') + '" type="button" data-weekday="' + day.value + '" aria-pressed="' + (day.value >= 1 && day.value <= 5 ? 'true' : 'false') + '" aria-label="' + day.full + '">' + day.label + '</button>'; }).join('') +
      '</div><div class="auto-assign-past-warning" id="auto-assign-past-warning" hidden role="status"></div>' +
      '<p class="auto-assign-help">Each employee can receive one shift per workday. Existing shift assignments and approved leave are protected. Assignments are distributed fairly across available shift types, and minimum staffing is checked in the preview.</p></div>' +
      '<div id="auto-assign-preview" class="auto-assign-preview" hidden></div></div>' +
      '<div class="modal-footer auto-assign-footer"><button class="button button-secondary" type="button" data-close>Cancel</button><button class="button button-primary" type="submit" id="auto-assign-primary">Review roster</button></div></form></section>';
    document.body.appendChild(modal);
    const close = function () { modal.remove(); };
    modal.querySelector('.modal-close').addEventListener('click', close);
    modal.querySelector('[data-close]').addEventListener('click', close);
    modal.addEventListener('click', function (event) { if (event.target === modal) close(); });
    const form = modal.querySelector('#auto-assign-form');
    const startInput = modal.querySelector('#auto-assign-start');
    const endInput = modal.querySelector('#auto-assign-end');
    const primaryButton = modal.querySelector('#auto-assign-primary');
    const setup = modal.querySelector('.auto-assign-setup');
    const preview = modal.querySelector('#auto-assign-preview');
    const weekdayButtons = Array.from(modal.querySelectorAll('.auto-assign-weekday'));
    let previewMode = false;
    let previewSignature = '';
    let currentPlan = null;
    const selectedDayValues = function () {
      return weekdayButtons.filter(function (button) { return button.getAttribute('aria-pressed') === 'true'; })
        .map(function (button) { return Number(button.dataset.weekday); });
    };
    const dateFormat = { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' };
    const updateDateSummary = function () {
      const selectedDays = selectedDayValues();
      const dayCount = modal.querySelector('#auto-assign-day-count');
      dayCount.textContent = selectedDays.length + ' ' + (selectedDays.length === 1 ? 'day' : 'days') + ' selected';
      const datesInRange = autoAssignDateRange(startInput.value, endInput.value);
      const warning = modal.querySelector('#auto-assign-past-warning');
      if (!datesInRange) {
        warning.hidden = true;
        endInput.setCustomValidity('Choose a valid end date on or after the start date, within 366 days.');
        return;
      }
      endInput.setCustomValidity('');
      const selectedDaysMap = {};
      selectedDays.forEach(function (day) { selectedDaysMap[day] = true; });
      const pastDates = datesInRange.filter(function (date) {
        return date < dateString(new Date()) && selectedDaysMap[new Date(date + 'T00:00:00').getDay()];
      });
      warning.hidden = !pastDates.length;
      if (pastDates.length) {
        warning.innerHTML = '<strong>This range includes past workdays. They will be skipped:</strong><span>' +
          pastDates.map(function (date) { return App.escape(App.dateLabel(date, dateFormat)); }).join(', ') + '</span>';
      } else {
        warning.textContent = '';
      }
    };
    weekdayButtons.forEach(function (button) {
      button.addEventListener('click', function () {
        const selected = button.getAttribute('aria-pressed') !== 'true';
        button.setAttribute('aria-pressed', String(selected));
        button.classList.toggle('selected', selected);
        updateDateSummary();
      });
    });
    startInput.addEventListener('change', updateDateSummary);
    endInput.addEventListener('change', updateDateSummary);
    updateDateSummary();
    form.addEventListener('submit', function (event) {
      event.preventDefault();
      if (!startInput.reportValidity() || !endInput.reportValidity()) return;
      const datesInRange = autoAssignDateRange(startInput.value, endInput.value);
      const selectedDays = selectedDayValues();
      if (!datesInRange) { App.toast('Choose a valid date range of 366 days or fewer.', 'error'); return; }
      if (!selectedDays.length) { App.toast('Select at least one workday.', 'error'); return; }
      if (!App.get('employees').length || !App.get('shifts').length) {
        App.toast('Add employees and shift types before generating a roster.', 'error');
        return;
      }
      if (!previewMode) {
        currentPlan = buildAutoAssignPlan(datesInRange, selectedDays);
        previewSignature = currentPlan.signature;
        preview.innerHTML = autoAssignPreviewMarkup(currentPlan, false);
        setup.hidden = true;
        preview.hidden = false;
        previewMode = true;
        primaryButton.textContent = 'Confirm assignments';
        const backButton = document.createElement('button');
        backButton.className = 'button button-secondary';
        backButton.type = 'button';
        backButton.dataset.previewEdit = '';
        backButton.textContent = 'Back';
        form.querySelector('.modal-footer').insertBefore(backButton, form.querySelector('[data-close]'));
        backButton.addEventListener('click', function () {
          preview.hidden = true;
          setup.hidden = false;
          previewMode = false;
          primaryButton.textContent = 'Review roster';
          backButton.remove();
        });
        preview.querySelector('h3').focus();
        return;
      }
      const latestPlan = buildAutoAssignPlan(datesInRange, selectedDays);
      if (latestPlan.signature !== previewSignature) {
        currentPlan = latestPlan;
        previewSignature = latestPlan.signature;
        preview.innerHTML = autoAssignPreviewMarkup(latestPlan, true);
        preview.querySelector('h3').focus();
        return;
      }
      if (!currentPlan || !currentPlan.assignments.length) {
        App.toast('There are no new assignments to save.', 'error');
        return;
      }
      const assignments = App.get('shiftAssignments');
      currentPlan.assignments.forEach(function (assignment) {
        assignments.push({
          id: App.makeId('ASG'),
          employeeId: assignment.employeeId,
          shiftId: assignment.shiftId,
          date: assignment.date
        });
      });
      App.set('shiftAssignments', assignments);
      close();
      App.toast('Generated ' + currentPlan.assignments.length + ' shift assignment(s). Existing assignments, approved leave, and past dates were skipped.');
      App.refresh();
    });
  }
  function openRequirements() {
    const departments = App.departments();
    const shifts = App.get('shifts');
    const modal = document.createElement('div');
    modal.className = 'modal-backdrop';
    modal.innerHTML = '<section class="modal modal-wide" role="dialog" aria-modal="true" aria-labelledby="requirements-title"><div class="modal-header"><div><h2 id="requirements-title">Minimum staff requirements</h2><p>Set the minimum scheduled team members by department and shift.</p></div><button class="modal-close" type="button" aria-label="Close">×</button></div><form id="requirements-form"><div class="modal-body"><div class="inline-notice">Enter the minimum number of employees required for each department and shift. Use 0 when a shift is not required.</div><div class="minimum-staff-grid">' +
      shifts.map(function (shift) {
        return '<fieldset class="minimum-staff-card"><legend><strong>' + App.escape(shift.name) + '</strong><small>' + App.escape(App.timeRange(shift.start, shift.end)) + '</small></legend><div class="minimum-staff-fields">' +
          departments.map(function (department) {
            return '<label class="minimum-staff-field"><span>' + App.escape(department) + '</span><input aria-label="' + App.escape(shift.name + ' minimum staff in ' + department) + '" class="requirement-input" data-shift="' + App.escape(shift.id) + '" data-department="' + App.escape(department) + '" type="number" min="0" max="100" step="1" required value="' + Number(shift.requirements && shift.requirements[department] || 0) + '"></label>';
          }).join('') + '</div></fieldset>';
      }).join('') + '</div></div><div class="modal-footer"><button class="button button-secondary" type="button" data-close>Cancel</button><button class="button button-primary" type="submit">Save requirements</button></div></form></section>';
    document.body.appendChild(modal);
    const close = function () { modal.remove(); };
    modal.querySelector('.modal-close').addEventListener('click', close);
    modal.querySelector('[data-close]').addEventListener('click', close);
    modal.addEventListener('click', function (event) { if (event.target === modal) close(); });
    modal.querySelector('#requirements-form').addEventListener('submit', function (event) {
      event.preventDefault();
      let valid = true;
      modal.querySelectorAll('.requirement-input').forEach(function (input) {
        if (input.value === '' || !Number.isInteger(Number(input.value)) || Number(input.value) < 0 || Number(input.value) > 100) valid = false;
      });
      if (!valid) { App.toast('Minimum staffing values must be whole numbers from 0 to 100.', 'error'); return; }
      const updated = App.get('shifts');
      modal.querySelectorAll('.requirement-input').forEach(function (input) {
        const shift = updated.find(function (item) { return item.id === input.dataset.shift; });
        if (!shift.requirements) shift.requirements = {};
        shift.requirements[input.dataset.department] = Number(input.value);
      });
      App.set('shifts', updated);
      close();
      App.toast('Minimum staffing requirements saved.');
      App.refresh();
    });
  }
  function render(container) {
    const manager = App.isManager();
    const allAssignments = App.get('shiftAssignments');
    const today = dateString(new Date());
    const view = container.dataset.rosterView || 'week';
    const selectedDate = container.dataset.rosterDate || today;
    const isMonth = view === 'month';
    const selected = new Date(selectedDate + 'T00:00:00');
    const start = isMonth ? new Date(selected.getFullYear(), selected.getMonth(), 1) : mondayOf(selectedDate);
    const rangeLength = isMonth ? new Date(start.getFullYear(), start.getMonth() + 1, 0).getDate() : 7;
    const dates = dateRange(start, rangeLength);
    const end = dates[dates.length - 1];
    const rangeLabel = isMonth
      ? start.toLocaleDateString(undefined, { month: 'long', year: 'numeric' })
      : App.dateLabel(dates[0], { month: 'short', day: 'numeric' }) + ' — ' + App.dateLabel(end, { month: 'short', day: 'numeric', year: 'numeric' });
    const employees = App.get('employees');
    const departments = App.departments();
    const shiftTypes = App.get('shifts');
    const requestedDepartment = container.dataset.rosterDepartment || 'all';
    const selectedDepartment = requestedDepartment === 'all' || departments.includes(requestedDepartment) ? requestedDepartment : 'all';
    const requestedShift = container.dataset.rosterShift || 'all';
    const selectedShift = requestedShift === 'all' || shiftTypes.some(function (shift) { return shift.id === requestedShift; }) ? requestedShift : 'all';
    const relevantAssignments = allAssignments.filter(function (item) {
      const employee = employees.find(function (person) { return person.id === item.employeeId; });
      return item.date >= dates[0] && item.date <= end &&
        (manager || item.employeeId === App.currentUser().employeeId) &&
        (!manager || selectedDepartment === 'all' || (employee && employee.department === selectedDepartment)) &&
        (!manager || selectedShift === 'all' || item.shiftId === selectedShift);
    }).sort(function (a, b) { return a.date.localeCompare(b.date) || shiftName(a.shiftId).localeCompare(shiftName(b.shiftId)); });
    const grouped = {};
    relevantAssignments.forEach(function (assignment) {
      const employee = employees.find(function (item) { return item.id === assignment.employeeId; });
      const key = assignment.date + '|' + assignment.shiftId + '|' + (manager && employee ? employee.department : '');
      if (!grouped[key]) grouped[key] = { date: assignment.date, shiftId: assignment.shiftId, department: manager && employee ? employee.department : '', assignments: [] };
      grouped[key].assignments.push(assignment);
    });
    if (manager) {
      dates.forEach(function (date) {
        shiftTypes.forEach(function (shift) {
          if (selectedShift !== 'all' && shift.id !== selectedShift) return;
          departments.forEach(function (department) {
            if (selectedDepartment !== 'all' && department !== selectedDepartment) return;
            const required = Number(shift.requirements && shift.requirements[department] || 0);
            if (!required) return;
            const key = date + '|' + shift.id + '|' + department;
            if (!grouped[key]) grouped[key] = { date: date, shiftId: shift.id, department: department, assignments: [] };
          });
        });
      });
    }
    const groupedRows = Object.keys(grouped).sort().map(function (key) {
      const group = grouped[key];
      const shift = shiftTypes.find(function (item) { return item.id === group.shiftId; });
      const required = shift && group.department ? Number(shift.requirements && shift.requirements[group.department] || 0) : 0;
      const approvedLeaves = App.get('leaveRequests').filter(function (leave) {
        return leave.status === 'Approved' && leave.startDate <= group.date && leave.endDate >= group.date;
      });
      const availableCount = group.assignments.filter(function (item) {
        return !approvedLeaves.some(function (leave) { return leave.employeeId === item.employeeId; });
      }).length;
      return {
        group: group,
        shift: shift,
        required: required,
        approvedLeaves: approvedLeaves,
        availableCount: availableCount,
        coverageShort: availableCount < required
      };
    });
    const assignmentRows = groupedRows.map(function (row) {
      const group = row.group;
      const shift = row.shift;
      const required = row.required;
      const approvedLeaves = row.approvedLeaves;
      const availableCount = row.availableCount;
      const coverageShort = row.coverageShort;
      const members = group.assignments.map(function (item) {
        const employee = employees.find(function (person) { return person.id === item.employeeId; });
        const onLeave = approvedLeaves.some(function (leave) { return leave.employeeId === item.employeeId; });
        return '<div class="employee-cell"><span class="mini-avatar">' + App.initials(employee ? employee.name : 'Former') + '</span><span><strong>' + App.escape(employee ? employee.name : 'Former employee') + '</strong><small>' + (onLeave ? 'On approved leave' : employee ? App.escape(employee.department) : App.escape(item.employeeId)) + '</small></span></div>';
      }).join('<div style="height:5px"></div>');
      const actions = manager ? group.assignments.map(function (item) {
        return '<div class="table-actions"><button class="text-button" data-edit-assignment="' + App.escape(item.id) + '">Edit</button><button class="text-button danger" data-delete-assignment="' + App.escape(item.id) + '">Delete</button></div>';
      }).join('<div style="height:5px"></div>') : '—';
      return '<tr><td class="shift-date">' + App.dateLabel(group.date, { weekday: 'short', month: 'short', day: 'numeric' }) + '</td><td><span class="shift-label">' + App.escape(shift ? shift.name : 'Removed shift') + '</span></td><td class="shift-hours">' + (shift ? App.escape(App.timeRange(shift.start, shift.end)) : '—') + '</td>' +
        (manager ? '<td><span class="dept-tag">' + App.escape(group.department || '—') + '</span></td>' : '') + '<td>' + members + '</td>' +
        (manager ? '<td class="staffing-count">' + availableCount + '<small>available</small></td><td class="staffing-count">' + required + '<small>required</small></td><td><span class="coverage-state ' + (coverageShort ? 'shortage' : 'covered') + '">' + (coverageShort ? 'Understaffed' : 'Covered') + '</span></td><td>' + actions + '</td>' : '') + '</tr>';
    }).join('');
    const coveredCount = groupedRows.filter(function (row) { return !row.coverageShort; }).length;
    const understaffedCount = groupedRows.filter(function (row) { return row.coverageShort; }).length;
    const rosterStats = manager
      ? '<div class="stats-grid roster-stats"><article class="stat-card roster-stat-card"><div class="stat-card-top">Total shifts<span class="stat-icon purple">◷</span></div><div class="stat-value">' + groupedRows.length + '</div><div class="stat-note">Scheduled shift and department groups</div></article>' +
        '<article class="stat-card roster-stat-card"><div class="stat-card-top">Covered shifts<span class="stat-icon green">✓</span></div><div class="stat-value">' + coveredCount + '</div><div class="stat-note">Available staff meet the minimum</div></article>' +
        '<article class="stat-card roster-stat-card"><div class="stat-card-top">Understaffed shifts<span class="stat-icon amber">!</span></div><div class="stat-value">' + understaffedCount + '</div><div class="stat-note">Below the minimum staff requirement</div></article></div>'
      : '';
    const showByDepartment = manager && container.dataset.rosterLayout === 'department';
    const employeeRows = relevantAssignments.slice().sort(function (a, b) {
      const aEmployee = employees.find(function (item) { return item.id === a.employeeId; });
      const bEmployee = employees.find(function (item) { return item.id === b.employeeId; });
      const departmentOrder = showByDepartment
        ? String(aEmployee ? aEmployee.department : '').localeCompare(String(bEmployee ? bEmployee.department : ''))
        : 0;
      return departmentOrder ||
        App.fullName(a.employeeId).localeCompare(App.fullName(b.employeeId)) ||
        a.date.localeCompare(b.date) ||
        shiftName(a.shiftId).localeCompare(shiftName(b.shiftId));
    }).map(function (assignment) {
      const employee = employees.find(function (item) { return item.id === assignment.employeeId; });
      const shift = shiftTypes.find(function (item) { return item.id === assignment.shiftId; });
      const onLeave = App.get('leaveRequests').some(function (leave) {
        return leave.employeeId === assignment.employeeId && leave.status === 'Approved' &&
          leave.startDate <= assignment.date && leave.endDate >= assignment.date;
      });
      const stateLabel = onLeave ? 'On approved leave' : 'Scheduled';
      const stateClass = onLeave ? 'on-leave' : 'scheduled';
      const employeeCell = '<td><div class="employee-cell"><span class="mini-avatar">' + App.initials(employee ? employee.name : 'Former') + '</span><span><strong>' +
        App.escape(employee ? employee.name : 'Former employee') + '</strong><small>' + App.escape(assignment.employeeId) + '</small></span></div></td>';
      const departmentCell = '<td><span class="dept-tag">' + App.escape(employee ? employee.department : '—') + '</span></td>';
      return '<tr>' + (showByDepartment ? departmentCell + employeeCell : employeeCell + departmentCell) +
        '<td class="shift-date">' + App.dateLabel(assignment.date, { weekday: 'long', month: 'short', day: 'numeric' }) + '</td>' +
        '<td><span class="shift-label">' + App.escape(shift ? shift.name : 'Removed shift') + '</span></td>' +
        '<td class="shift-hours">' + (shift ? App.escape(App.timeRange(shift.start, shift.end)) : '—') + '</td>' +
        '<td><span class="shift-state ' + stateClass + '">' + stateLabel + '</span></td>' +
        '<td><div class="table-actions"><button class="text-button" data-edit-assignment="' + App.escape(assignment.id) + '">Edit</button><button class="text-button danger" data-delete-assignment="' + App.escape(assignment.id) + '">Delete</button></div></td></tr>';
    }).join('');
    const showByEmployee = manager && container.dataset.rosterLayout === 'employee';
    const showEmployeeRows = showByEmployee || showByDepartment;
    const departmentFilter = manager
      ? '<label class="roster-filter-field">Department<select class="control select-control" id="roster-department" aria-label="Filter roster by department"><option value="all" ' + (selectedDepartment === 'all' ? 'selected' : '') + '>All departments</option>' +
        departments.map(function (department) {
          return '<option value="' + App.escape(department) + '" ' + (selectedDepartment === department ? 'selected' : '') + '>' + App.escape(department) + '</option>';
        }).join('') + '</select></label>'
      : '';
    const shiftFilter = manager
      ? '<label class="roster-filter-field">Shift<select class="control select-control" id="roster-shift" aria-label="Filter roster by shift"><option value="all" ' + (selectedShift === 'all' ? 'selected' : '') + '>All shifts</option>' +
        shiftTypes.map(function (shift) {
          return '<option value="' + App.escape(shift.id) + '" ' + (selectedShift === shift.id ? 'selected' : '') + '>' + App.escape(shift.name + ' · ' + App.timeRange(shift.start, shift.end)) + '</option>';
        }).join('') + '</select></label>'
      : '';
    const tableHead = showByDepartment
      ? '<tr><th>DEPARTMENT</th><th>EMPLOYEE</th><th>WORK DAY</th><th>SHIFT TYPE</th><th>SHIFT HOURS</th><th>STATUS</th><th>ACTIONS</th></tr>'
      : showByEmployee
        ? '<tr><th>EMPLOYEE</th><th>DEPARTMENT</th><th>WORK DAY</th><th>SHIFT TYPE</th><th>SHIFT HOURS</th><th>STATUS</th><th>ACTIONS</th></tr>'
        : '<tr><th>WORK DATE</th><th>SHIFT TYPE</th><th>SHIFT HOURS</th>' + (manager ? '<th>DEPARTMENT</th>' : '') + '<th>' + (manager ? 'STAFF ON SHIFT' : 'YOUR SHIFT') + '</th>' + (manager ? '<th>AVAILABLE STAFF</th><th>MINIMUM REQUIRED</th><th>STAFFING STATUS</th><th>ACTIONS</th>' : '') + '</tr>';
    const emptyColspan = manager ? (showEmployeeRows ? 7 : 9) : 4;
    const visibleRows = showEmployeeRows ? employeeRows : assignmentRows;
    const periodUnit = isMonth ? 'Month' : 'Week';
    container.innerHTML = '<div class="page-heading"><div><span class="eyebrow">' + (manager ? 'WORKFORCE PLANNING' : 'YOUR SCHEDULE') + '</span><h1>Shift roster</h1><p>' + (manager ? (showByDepartment ? 'Rows are sorted by department, then employee and work day.' : showByEmployee ? 'See each employee’s assigned workdays, shift times and schedule status.' : 'Each row groups one date, shift and department. Staffing status compares available employees to the minimum.') : 'Each row shows one of your shifts. Switch between week and month to change the date range.') + '</p></div>' +
      (manager ? '<div class="quick-actions roster-actions"><button class="button button-secondary" id="configure-coverage">⚙ Minimum staff</button><button class="button button-secondary" id="auto-assign-roster">↻ Auto-assign</button><button class="button button-primary" id="new-assignment">＋ Assign shift</button></div>' : '') + '</div>' + rosterStats +
      '<div class="toolbar roster-toolbar"><div class="roster-period-controls"><div class="quick-actions" role="group" aria-label="Roster time period">' +
      '<button class="button button-small ' + (isMonth ? 'button-secondary' : 'button-primary') + '" data-roster-view="week" aria-pressed="' + (!isMonth) + '">Week</button>' +
      '<button class="button button-small ' + (isMonth ? 'button-primary' : 'button-secondary') + '" data-roster-view="month" aria-pressed="' + isMonth + '">Month</button></div>' +
      '<button class="button button-secondary button-small" id="previous-period">← Previous ' + periodUnit + '</button><button class="button button-primary button-small" id="current-period">' + (isMonth ? 'Current Month' : 'Today') + '</button><button class="button button-secondary button-small" id="next-period">Next ' + periodUnit + ' →</button>' +
      '<input class="control" id="roster-date" type="date" value="' + selectedDate + '" aria-label="Choose a date in the selected period"><span class="roster-range">' + App.escape(rangeLabel) + '</span></div>' +
      '<div class="roster-toolbar-row"><div class="roster-filters">' + departmentFilter + shiftFilter + '</div>' +
      (manager ? '<div class="quick-actions" role="group" aria-label="Group roster by"><button class="button button-small ' + (!showEmployeeRows ? 'button-primary' : 'button-secondary') + '" data-roster-layout="shift" aria-pressed="' + (!showEmployeeRows) + '">By shift</button><button class="button button-small ' + (showByEmployee ? 'button-primary' : 'button-secondary') + '" data-roster-layout="employee" aria-pressed="' + showByEmployee + '">By employee</button><button class="button button-small ' + (showByDepartment ? 'button-primary' : 'button-secondary') + '" data-roster-layout="department" aria-pressed="' + showByDepartment + '">By department</button></div>' : '') + '</div></div>' +
      '<section class="table-card"><div class="table-scroll"><table class="data-table"><thead>' + tableHead + '</thead><tbody>' +
      (visibleRows || '<tr><td colspan="' + emptyColspan + '"><div class="empty-state"><strong>No shifts scheduled this ' + (isMonth ? 'month' : 'week') + '</strong>' + (manager ? 'Create an assignment to start building the roster.' : 'Check with your manager if you expected a shift.') + '</div></td></tr>') + '</tbody></table></div><div class="table-footer"><span>' + relevantAssignments.length + ' assignment(s) this ' + (isMonth ? 'month' : 'week') + '</span><span>' + (manager ? (showByDepartment ? 'Sorted by department, then employee and work day' : showByEmployee ? 'Each row lists one employee’s shift day' : 'Coverage shows available staff against the minimum') : 'Shift types: ' + shiftTypes.map(function (shift) { return App.escape(shift.name.replace(' Shift', '')); }).join(' · ')) + '</span></div></section>' +
      '<section class="panel" style="margin-top:16px"><div class="panel-heading"><div><h2>Shift types</h2><p>Shift names with their local start and end times</p></div></div><div class="report-summary">' + shiftTypes.map(function (shift) { return '<div class="report-tile"><span>' + App.escape(shift.name) + '</span><strong>' + App.escape(App.timeRange(shift.start, shift.end)) + '</strong></div>'; }).join('') + '</div></section>';
    container.querySelectorAll('[data-roster-view]').forEach(function (button) {
      button.addEventListener('click', function () {
        container.dataset.rosterView = button.dataset.rosterView;
        render(container);
      });
    });
    container.querySelectorAll('[data-roster-layout]').forEach(function (button) {
      button.addEventListener('click', function () {
        container.dataset.rosterLayout = button.dataset.rosterLayout;
        render(container);
      });
    });
    container.querySelector('#roster-date').addEventListener('change', function (event) {
      const selected = event.target.value;
      if (!selected) return;
      container.dataset.rosterDate = selected;
      render(container);
    });
    container.querySelector('#current-period').addEventListener('click', function () {
      container.dataset.rosterDate = today;
      render(container);
    });
    const departmentSelect = container.querySelector('#roster-department');
    if (departmentSelect) departmentSelect.addEventListener('change', function () {
      container.dataset.rosterDepartment = departmentSelect.value;
      render(container);
    });
    const shiftSelect = container.querySelector('#roster-shift');
    if (shiftSelect) shiftSelect.addEventListener('change', function () {
      container.dataset.rosterShift = shiftSelect.value;
      render(container);
    });
    container.querySelector('#previous-period').addEventListener('click', function () {
      const date = new Date(start);
      if (isMonth) date.setMonth(date.getMonth() - 1);
      else date.setDate(date.getDate() - 7);
      container.dataset.rosterDate = dateString(date);
      render(container);
    });
    container.querySelector('#next-period').addEventListener('click', function () {
      const date = new Date(start);
      if (isMonth) date.setMonth(date.getMonth() + 1);
      else date.setDate(date.getDate() + 7);
      container.dataset.rosterDate = dateString(date);
      render(container);
    });
    const addButton = container.querySelector('#new-assignment');
    if (addButton) addButton.addEventListener('click', function () { openAssignmentForm(); });
    const requirementsButton = container.querySelector('#configure-coverage');
    if (requirementsButton) requirementsButton.addEventListener('click', openRequirements);
    const autoAssignButton = container.querySelector('#auto-assign-roster');
    if (autoAssignButton) autoAssignButton.addEventListener('click', function () { openAutoAssign(dates); });
    container.querySelectorAll('[data-edit-assignment]').forEach(function (button) {
      button.addEventListener('click', function () {
        const assignment = App.get('shiftAssignments').find(function (item) { return item.id === button.dataset.editAssignment; });
        if (assignment) openAssignmentForm(assignment);
      });
    });
    container.querySelectorAll('[data-delete-assignment]').forEach(function (button) {
      button.addEventListener('click', function () {
        const assignment = App.get('shiftAssignments').find(function (item) { return item.id === button.dataset.deleteAssignment; });
        if (!assignment || !confirm('Delete this shift assignment for ' + App.fullName(assignment.employeeId) + ' on ' + App.dateLabel(assignment.date) + '?')) return;
        App.set('shiftAssignments', App.get('shiftAssignments').filter(function (item) { return item.id !== assignment.id; }));
        App.toast('Shift assignment deleted.');
        render(container);
      });
    });
  }
  window.WorkforceShifts = { render: render };
}());
