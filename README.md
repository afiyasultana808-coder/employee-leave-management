# Employee Leave & Shift Roster Management System

A responsive HR dashboard built with HTML, CSS and vanilla JavaScript. It is a frontend-only college demonstration project; all records are stored in the browser's `localStorage`.

## Run in VS Code

1. Open the `employee-leave-management` folder in VS Code.
2. Open `login.html` in a browser. You can use VS Code's Live Server extension if installed, or open the file directly.
3. Sign in with one of the demo accounts below. The first launch seeds sample records automatically.

## Demo accounts

| Role | Username | Email | Password |
| --- | --- | --- | --- |
| Manager | `manager` | `manager@demo.com` | `Manager123` |
| Employee | `employee` | `employee@demo.com` | `Employee123` |

The employee demo account is linked to employee `EMP-1002`. Select the matching role on the sign-in page.

The login page does not display demo passwords. Use **Show** to reveal a password you have entered, or **Forgot password?** to set a new password for a demo account by email. Password reset is a local demonstration flow: it updates the `users` entry in this browser and does not send an email. The credentials listed above are the initial demo passwords.

## Modules

- **Overview:** live localStorage-backed employee, shift-assignment, leave-status and understaffing totals; department staffing and leave summaries; employee availability; upcoming shifts; recent requests; and personal profile for employee users.
- **Employees (Manager):** view employee details, create, edit, search across employee and contact fields, department-filter and delete employee records with confirmation.
- **Shift roster:** switch between weekly and monthly views, navigate with Previous/Today/Next week controls (or month controls), or choose a date. Manager summary cards show total, covered and understaffed shift groups for the selected range and filters, including required shifts with no assignments. Shift type (Morning, Evening or Night) and shift hours have separate columns. Managers can filter by department and shift, and group the roster by shift, employee or department; department view sorts departments alphabetically, then employees and workdays. Shift-grouped rows show available staff and minimum required staff in separate columns, with a clear coverage status. Assignment forms select a work date, shift, department and employee; employee choices update to match the selected department. Duplicate and overlapping employee assignments are blocked, including overnight shifts. Minimum staffing requirements are edited in shift-specific cards. Managers can auto-generate a fair rotation across selected weekdays (Monday-Friday by default) for the visible week or month; past dates, existing assignments and approved leave are skipped. Generated assignments can be edited or deleted like manual assignments. Employees can view only their own assignments.
- **Leave:** employees submit validated date-range requests, check their leave balances and history, or cancel pending requests. Managers filter all request statuses, approve or reject pending requests, and add rejection remarks. Approval checks staffing coverage across affected shifts, including overnight shifts, before deducting the leave balance.
- **Reports (Manager):** filter employee, leave, approved leave, shift and working-hour reports by employee, department and date, then export the visible report as CSV.
- **Notifications:** managers see pending leave requests; employees see leave approvals and rejections, including manager remarks. Select a notification to open the leave module.

## Storage and CRUD

The application seeds independent `users`, `employees`, `departments`, `shifts`, `shiftAssignments`, `leaveRequests` and `leaveBalances` keys. Updates are saved immediately, so refreshing the browser retains the data. Use the browser developer tools' Application/Storage panel to inspect or clear it.

Employee, shift assignment and leave workflows implement create/read/update/delete behavior with input validation and confirmation for destructive actions. Leave approval checks balance and staffing coverage; a request is not approved if the remaining scheduled staff falls below the configured department-and-shift minimum.

## Notes

- This demo intentionally has no server, database, external chart package or real authentication. Demo passwords and records are stored locally and must not be used for real employee data.
- Browser `localStorage` is specific to the browser profile and origin. Clearing site data resets the demo.
