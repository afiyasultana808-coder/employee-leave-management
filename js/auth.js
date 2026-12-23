(function () {
  const SESSION_KEY = 'workforceSession';
  const DEMO_USERS = [
    { id: 'USR-001', username: 'manager', email: 'manager@demo.com', password: 'Manager123', role: 'manager', name: 'Jordan Davis' },
    { id: 'USR-002', username: 'employee', email: 'employee@demo.com', password: 'Employee123', role: 'employee', name: 'Alex Morgan', employeeId: 'EMP-1002' }
  ];

  function getUsers() {
    try { return JSON.parse(localStorage.getItem('users') || 'null') || DEMO_USERS; }
    catch (error) { console.error('Could not read demo users:', error); return DEMO_USERS; }
  }

  function getSession() {
    try { return JSON.parse(localStorage.getItem(SESSION_KEY) || 'null'); }
    catch (error) { console.error('Could not read the current session:', error); return null; }
  }

  function signOut() {
    localStorage.removeItem(SESSION_KEY);
    window.location.href = 'login.html';
  }

  window.WorkforceAuth = { SESSION_KEY, DEMO_USERS, getUsers, getSession, signOut };

  document.addEventListener('DOMContentLoaded', function () {
    const form = document.getElementById('login-form');
    if (!form) return;
    if (getSession()) window.location.href = 'index.html';

    const toggle = document.getElementById('toggle-password');
    toggle.addEventListener('click', function () {
      const password = document.getElementById('login-password');
      const visible = password.type === 'password';
      password.type = visible ? 'text' : 'password';
      toggle.textContent = visible ? 'Hide' : 'Show';
      toggle.setAttribute('aria-label', visible ? 'Hide password' : 'Show password');
      toggle.setAttribute('aria-pressed', visible ? 'true' : 'false');
    });

    document.getElementById('forgot-password').addEventListener('click', openPasswordReset);

    form.addEventListener('submit', function (event) {
      event.preventDefault();
      const identity = document.getElementById('login-identity').value.trim().toLowerCase();
      const password = document.getElementById('login-password').value;
      const role = document.getElementById('login-role').value;
      const errorBox = document.getElementById('login-error');
      errorBox.className = 'login-message';
      errorBox.textContent = '';
      errorBox.hidden = true;
      if (!identity || !password) {
        errorBox.textContent = 'Enter both your email or username and password.';
        errorBox.hidden = false;
        return;
      }
      if (identity.indexOf('@') !== -1 && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(identity)) {
        errorBox.textContent = 'Enter a valid email address or use your username.';
        errorBox.hidden = false;
        return;
      }
      if (password.length < 8) {
        errorBox.textContent = 'Password must be at least 8 characters.';
        errorBox.hidden = false;
        return;
      }
      const user = getUsers().find(function (entry) {
        return (entry.email.toLowerCase() === identity || entry.username.toLowerCase() === identity) &&
          entry.password === password && entry.role === role;
      });
      if (!user) {
        errorBox.textContent = 'Incorrect email or username, password, or selected role. Check your details and try again.';
        errorBox.hidden = false;
        return;
      }
      localStorage.setItem(SESSION_KEY, JSON.stringify({
        id: user.id, name: user.name, role: user.role, employeeId: user.employeeId || null
      }));
      window.location.href = 'index.html';
    });
    form.addEventListener('input', function () {
      const errorBox = document.getElementById('login-error');
      errorBox.hidden = true;
      errorBox.textContent = '';
    });
  });

  function openPasswordReset() {
    const modal = document.createElement('div');
    const loginIdentity = document.getElementById('login-identity');
    const suggestedEmail = loginIdentity.value.includes('@') ? loginIdentity.value.trim() : '';
    modal.className = 'modal-backdrop';
    modal.innerHTML = '<section class="modal" role="dialog" aria-modal="true" aria-labelledby="reset-title">' +
      '<div class="modal-header"><div><h2 id="reset-title">Reset your password</h2><p>Set a new password for your demo account.</p></div><button class="modal-close" type="button" aria-label="Close">×</button></div>' +
      '<form id="reset-password-form"><div class="modal-body"><div class="reset-note">This frontend demo does not send email. Your new password is saved only in this browser.</div>' +
      '<div class="form-grid"><div class="form-field full"><label for="reset-email">Account email</label><input id="reset-email" name="email" type="email" autocomplete="email" required value="' + suggestedEmail.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;') + '" placeholder="name@company.com"></div>' +
      '<div class="form-field full"><label for="reset-new-password">New password</label><input id="reset-new-password" name="password" type="password" autocomplete="new-password" minlength="8" required placeholder="At least 8 characters"></div>' +
      '<div class="form-field full"><label for="reset-confirm-password">Confirm new password</label><input id="reset-confirm-password" name="confirmPassword" type="password" autocomplete="new-password" minlength="8" required placeholder="Enter the new password again"></div></div>' +
      '<div class="login-message" id="reset-message" role="alert" hidden></div></div>' +
      '<div class="modal-footer"><button class="button button-secondary" type="button" data-close>Cancel</button><button class="button button-primary" type="submit">Update password</button></div></form></section>';
    document.body.appendChild(modal);
    const close = function () {
      document.removeEventListener('keydown', onKeyDown);
      modal.remove();
    };
    const onKeyDown = function (event) {
      if (event.key === 'Escape') close();
    };
    modal.querySelector('.modal-close').addEventListener('click', close);
    modal.querySelector('[data-close]').addEventListener('click', close);
    modal.addEventListener('click', function (event) { if (event.target === modal) close(); });
    document.addEventListener('keydown', onKeyDown);
    modal.querySelector('#reset-password-form').addEventListener('submit', function (event) {
      event.preventDefault();
      const email = modal.querySelector('#reset-email').value.trim().toLowerCase();
      const password = modal.querySelector('#reset-new-password').value;
      const confirmation = modal.querySelector('#reset-confirm-password').value;
      const message = modal.querySelector('#reset-message');
      message.className = 'login-message';
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        message.textContent = 'Enter a valid account email address.';
        message.hidden = false;
        return;
      }
      if (password.length < 8) {
        message.textContent = 'Your new password must be at least 8 characters.';
        message.hidden = false;
        return;
      }
      if (password !== confirmation) {
        message.textContent = 'The passwords do not match.';
        message.hidden = false;
        return;
      }
      const users = getUsers();
      const user = users.find(function (entry) { return entry.email.toLowerCase() === email; });
      if (!user) {
        message.textContent = 'No account with that email was found in this browser’s demo data.';
        message.hidden = false;
        return;
      }
      user.password = password;
      try {
        localStorage.setItem('users', JSON.stringify(users));
      } catch (error) {
        console.error('Could not save the password reset:', error);
        message.textContent = 'The new password could not be saved in this browser. Check storage availability and try again.';
        message.hidden = false;
        return;
      }
      document.getElementById('login-identity').value = email;
      document.getElementById('login-role').value = user.role;
      document.getElementById('login-password').value = '';
      const loginMessage = document.getElementById('login-error');
      loginMessage.className = 'login-message success';
      loginMessage.textContent = 'Password updated for this browser. Sign in with your new password.';
      loginMessage.hidden = false;
      close();
      document.getElementById('login-password').focus();
    });
    modal.querySelector('#reset-email').focus();
  }
}());
