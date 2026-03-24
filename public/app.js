/* SES Admin — Frontend */

let users = [];
let allServices = [];
let currentUser = null;
let activeTab = 'users';

// Service display names
const SERVICE_LABELS = {
  'marketing-hq': 'Marketing HQ',
  'presentations': 'Presentations',
  'qubie-research': 'QUBIE Research',
  'handbook': 'Handbook',
  'campaigns': 'Campaigns',
  'website': 'Website',
  'admin': 'Admin',
};

// ─── Init ────────────────────────────────────────────────────
async function init() {
  try {
    const res = await fetch('/api/auth/me');
    if (!res.ok) return (window.location.href = '/login');
    const data = await res.json();
    currentUser = data.user;
    document.getElementById('currentUser').textContent = currentUser.display_name;
  } catch {
    return (window.location.href = '/login');
  }

  document.getElementById('logoutBtn').addEventListener('click', logout);
  document.getElementById('addUserBtn').addEventListener('click', showAddUser);

  // Tab switching
  document.getElementById('tabBar').addEventListener('click', (e) => {
    const btn = e.target.closest('.tab-btn');
    if (!btn) return;
    switchTab(btn.dataset.tab);
  });

  await loadUsers();
  renderUsers();
}

function switchTab(tab) {
  activeTab = tab;
  document.querySelectorAll('.tab-btn').forEach((b) => b.classList.toggle('active', b.dataset.tab === tab));
  document.querySelectorAll('.tab-panel').forEach((p) => p.classList.toggle('active', p.id === `panel-${tab}`));

  if (tab === 'permissions') renderPermissions();
  if (tab === 'services') loadAndRenderServices();
  if (tab === 'activity') loadAndRenderActivity();
}

// ─── API ─────────────────────────────────────────────────────
async function loadUsers() {
  const res = await fetch('/api/users');
  const data = await res.json();
  users = data.users || [];
  allServices = data.services || [];
}

async function apiPost(url, body) {
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Request failed');
  return data;
}

async function apiPatch(url, body) {
  const res = await fetch(url, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Request failed');
  return data;
}

async function apiDelete(url) {
  const res = await fetch(url, { method: 'DELETE' });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Request failed');
  return data;
}

async function logout() {
  await fetch('/api/auth/logout', { method: 'POST' });
  window.location.href = '/login';
}

// ─── Users Tab ───────────────────────────────────────────────
const TEAM_ORDER = ['_none', 'REI', 'Trust', 'Shared Services'];
const TEAM_LABELS = { '_none': 'Leadership', REI: 'REI', Trust: 'Trust', 'Shared Services': 'Shared Services' };

function renderUsers() {
  document.getElementById('userCount').textContent = `(${users.length})`;

  const groups = {};
  for (const u of users) {
    const key = u.team_group || '_none';
    if (!groups[key]) groups[key] = [];
    groups[key].push(u);
  }

  const container = document.getElementById('userList');
  container.innerHTML = '';

  const seen = new Set();
  const orderedKeys = [];
  for (const k of TEAM_ORDER) {
    if (groups[k]) { orderedKeys.push(k); seen.add(k); }
  }
  for (const k of Object.keys(groups)) {
    if (!seen.has(k)) orderedKeys.push(k);
  }

  for (const key of orderedKeys) {
    const label = TEAM_LABELS[key] || key || 'Other';
    const section = document.createElement('div');
    section.className = 'team-group';
    section.innerHTML = `<div class="team-label">${esc(label)}</div>`;

    const grid = document.createElement('div');
    grid.className = 'user-grid';

    for (const u of groups[key]) {
      grid.appendChild(createCard(u));
    }

    section.appendChild(grid);
    container.appendChild(section);
  }
}

function createCard(u) {
  const card = document.createElement('div');
  card.className = 'user-card';

  const initial = (u.display_name || u.username)[0].toUpperCase();
  const isAdmin = u.role === 'admin';
  const isSelf = u.id === currentUser?.id;

  let pwHtml;
  if (u.password_plain) {
    pwHtml = `<span class="pw-value">${esc(u.password_plain)}</span>
              <button class="btn-copy" data-pw="${esc(u.password_plain)}" title="Copy">
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>
              </button>`;
  } else {
    pwHtml = `<span class="pw-value pw-unknown">Unknown</span>`;
  }

  card.innerHTML = `
    <div class="card-top">
      <div class="avatar">${initial}</div>
      <div class="user-info">
        <div class="user-name">${esc(u.display_name)}</div>
        <div class="user-username">${esc(u.username)}</div>
      </div>
      <span class="role-pill ${isAdmin ? 'admin' : ''}">${isAdmin ? 'Admin' : 'Member'}</span>
    </div>
    <div class="pw-row">
      <span class="pw-label">Password</span>
      ${pwHtml}
    </div>
    <div class="card-meta">${esc(u.team_group || 'Leadership')} · Joined ${fmtDate(u.created_at)}</div>
    <div class="card-actions">
      <button class="btn-sm" data-action="reset" data-id="${u.id}">Reset Password</button>
      <button class="btn-sm" data-action="edit" data-id="${u.id}">Edit</button>
      ${!isSelf ? `<button class="btn-sm danger" data-action="delete" data-id="${u.id}">Delete</button>` : ''}
    </div>
  `;

  card.addEventListener('click', (e) => {
    const copyBtn = e.target.closest('.btn-copy');
    if (copyBtn) {
      navigator.clipboard.writeText(copyBtn.dataset.pw);
      toast('Password copied');
      return;
    }
    const btn = e.target.closest('[data-action]');
    if (!btn) return;
    const id = parseInt(btn.dataset.id);
    if (btn.dataset.action === 'reset') showResetPw(id);
    if (btn.dataset.action === 'edit') showEditUser(id);
    if (btn.dataset.action === 'delete') showDeleteUser(id);
  });

  return card;
}

// ─── Permissions Tab ─────────────────────────────────────────
function renderPermissions() {
  const container = document.getElementById('permTable');

  const headerCells = allServices
    .map((s) => `<th>${esc(SERVICE_LABELS[s] || s)}</th>`)
    .join('');

  const rows = users.map((u) => {
    const initial = (u.display_name || u.username)[0].toUpperCase();
    const cells = allServices.map((s) => {
      const allowed = u.allowed_services === null || (u.allowed_services && u.allowed_services.includes(s));
      return `<td>
        <label class="toggle">
          <input type="checkbox" ${allowed ? 'checked' : ''} data-user="${u.id}" data-service="${s}">
          <span class="toggle-track"></span>
        </label>
      </td>`;
    }).join('');

    return `<tr>
      <td>
        <div class="perm-user-cell">
          <div class="avatar">${initial}</div>
          <div>
            <div class="perm-user-name">${esc(u.display_name)}</div>
            <div class="perm-user-sub">${esc(u.username)}</div>
          </div>
        </div>
      </td>
      ${cells}
    </tr>`;
  }).join('');

  container.innerHTML = `
    <div class="perm-table">
      <table>
        <thead><tr><th>User</th>${headerCells}</tr></thead>
        <tbody>${rows}</tbody>
      </table>
    </div>
  `;

  // Listen for toggle changes
  container.addEventListener('change', async (e) => {
    const input = e.target;
    if (!input.dataset.user) return;

    const userId = input.dataset.user;
    const service = input.dataset.service;
    const enabled = input.checked;

    try {
      const data = await apiPatch(`/api/users/${userId}/services`, { service, enabled });
      // Update local state
      const user = users.find((u) => u.id === parseInt(userId));
      if (user) user.allowed_services = data.allowed_services;
      toast(`${SERVICE_LABELS[service] || service} ${enabled ? 'enabled' : 'disabled'}`);
    } catch (err) {
      // Revert toggle
      input.checked = !enabled;
      toast(err.message);
    }
  });
}

// ─── Services Tab ───────────────────────────────────────────
async function loadAndRenderServices() {
  const container = document.getElementById('servicesList');
  container.innerHTML = '<div class="empty-state">Loading...</div>';

  try {
    const res = await fetch('/api/services');
    const data = await res.json();
    const services = data.services || [];

    container.innerHTML = '';

    for (const svc of services) {
      const row = document.createElement('div');
      row.className = 'service-row';

      const label = SERVICE_LABELS[svc.service_name] || svc.service_name;
      const statusHtml = svc.auth_enabled
        ? '<span class="auth-on">Login required</span>'
        : '<span class="auth-off">Public (no login)</span>';

      row.innerHTML = `
        <div class="service-info">
          <div class="service-name">${esc(label)}</div>
          <div class="service-status">${statusHtml}</div>
        </div>
        <label class="toggle">
          <input type="checkbox" ${svc.auth_enabled ? 'checked' : ''} data-service="${esc(svc.service_name)}">
          <span class="toggle-track"></span>
        </label>
      `;

      row.querySelector('input').addEventListener('change', async (e) => {
        const input = e.target;
        const serviceName = input.dataset.service;
        const enabled = input.checked;
        const statusEl = row.querySelector('.service-status');

        try {
          await apiPatch(`/api/services/${serviceName}`, { auth_enabled: enabled });
          statusEl.innerHTML = enabled
            ? '<span class="auth-on">Login required</span>'
            : '<span class="auth-off">Public (no login)</span>';
          toast(`${esc(label)} auth ${enabled ? 'enabled' : 'disabled'}`);
        } catch (err) {
          input.checked = !enabled;
          toast(err.message);
        }
      });

      container.appendChild(row);
    }
  } catch (err) {
    container.innerHTML = `<div class="empty-state">Failed to load services: ${esc(err.message)}</div>`;
  }
}

// ─── Activity Tab ────────────────────────────────────────────
async function loadAndRenderActivity() {
  const container = document.getElementById('activityList');
  container.innerHTML = '<div class="empty-state">Loading...</div>';

  try {
    const res = await fetch('/api/activity');
    const data = await res.json();
    const activity = data.activity || [];

    if (!activity.length) {
      container.innerHTML = '<div class="empty-state">No activity yet. Login events will appear here as users sign into SES services.</div>';
      return;
    }

    container.innerHTML = '';
    const list = document.createElement('div');
    list.className = 'activity-list';

    for (const item of activity) {
      const el = document.createElement('div');
      el.className = 'activity-item';

      let iconClass = 'login';
      let iconSvg = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M15 3h4a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-4"/><polyline points="10 17 15 12 10 7"/><line x1="15" y1="12" x2="3" y2="12"/></svg>';

      if (item.action === 'logout') {
        iconClass = 'logout';
        iconSvg = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" y1="12" x2="9" y2="12"/></svg>';
      } else if (item.action === 'login_denied') {
        iconClass = 'denied';
        iconSvg = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><line x1="4.93" y1="4.93" x2="19.07" y2="19.07"/></svg>';
      } else if (item.action === 'password_change') {
        iconClass = 'password';
        iconSvg = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg>';
      }

      let actionText = `<strong>${esc(item.display_name || item.username)}</strong> logged in`;
      if (item.action === 'logout') {
        actionText = `<strong>${esc(item.display_name || item.username)}</strong> logged out`;
      } else if (item.action === 'login_denied') {
        actionText = `<strong>${esc(item.display_name || item.username)}</strong> was denied access`;
      } else if (item.action === 'password_change') {
        actionText = `<strong>${esc(item.display_name || item.username)}</strong> changed password`;
      }

      el.innerHTML = `
        <div class="activity-icon ${iconClass}">${iconSvg}</div>
        <div class="activity-body">
          <div class="activity-text">${actionText} <span class="activity-service">${esc(SERVICE_LABELS[item.service] || item.service)}</span></div>
          <div class="activity-meta">${item.ip_address || ''}</div>
        </div>
        <span class="activity-time">${fmtRelative(item.created_at)}</span>
      `;

      list.appendChild(el);
    }

    container.appendChild(list);
  } catch (err) {
    container.innerHTML = `<div class="empty-state">Failed to load activity: ${esc(err.message)}</div>`;
  }
}

// ─── Modals ──────────────────────────────────────────────────
function showModal(html) {
  const c = document.getElementById('modalContainer');
  c.innerHTML = `<div class="modal-overlay">${html}</div>`;
  c.querySelector('.modal-overlay').addEventListener('click', (e) => {
    if (e.target === e.currentTarget) closeModal();
  });
  const firstInput = c.querySelector('input, select');
  if (firstInput) firstInput.focus();
}

function closeModal() {
  document.getElementById('modalContainer').innerHTML = '';
}

function showAddUser() {
  showModal(`
    <div class="modal">
      <h3>Add User</h3>
      <div class="field">
        <label>Username</label>
        <input id="m-username" placeholder="lowercase, no spaces">
      </div>
      <div class="field">
        <label>Display Name</label>
        <input id="m-name" placeholder="e.g. Scott P.">
      </div>
      <div class="field">
        <label>Password</label>
        <input id="m-password" placeholder="Initial password">
      </div>
      <div class="field">
        <label>Role</label>
        <select id="m-role">
          <option value="user">Member</option>
          <option value="admin">Admin</option>
        </select>
      </div>
      <div class="field">
        <label>Team</label>
        <select id="m-team">
          <option value="">Leadership</option>
          <option value="REI">REI</option>
          <option value="Trust">Trust</option>
          <option value="Shared Services">Shared Services</option>
        </select>
      </div>
      <div id="m-error" class="modal-error"></div>
      <div class="modal-actions">
        <button class="btn-cancel" onclick="closeModal()">Cancel</button>
        <button class="btn-confirm" id="m-submit">Add User</button>
      </div>
    </div>
  `);

  document.getElementById('m-submit').addEventListener('click', async () => {
    const errEl = document.getElementById('m-error');
    errEl.textContent = '';
    try {
      await apiPost('/api/users', {
        username: document.getElementById('m-username').value,
        display_name: document.getElementById('m-name').value,
        password: document.getElementById('m-password').value,
        role: document.getElementById('m-role').value,
        team_group: document.getElementById('m-team').value || null,
      });
      closeModal();
      await loadUsers();
      renderUsers();
      toast('User added');
    } catch (err) {
      errEl.textContent = err.message;
    }
  });
}

function showEditUser(id) {
  const u = users.find((x) => x.id === id);
  if (!u) return;

  showModal(`
    <div class="modal">
      <h3>Edit ${esc(u.display_name)}</h3>
      <div class="field">
        <label>Display Name</label>
        <input id="m-name" value="${esc(u.display_name)}">
      </div>
      <div class="field">
        <label>Role</label>
        <select id="m-role">
          <option value="user" ${u.role === 'user' ? 'selected' : ''}>Member</option>
          <option value="admin" ${u.role === 'admin' ? 'selected' : ''}>Admin</option>
        </select>
      </div>
      <div class="field">
        <label>Team</label>
        <select id="m-team">
          <option value="" ${!u.team_group ? 'selected' : ''}>Leadership</option>
          <option value="REI" ${u.team_group === 'REI' ? 'selected' : ''}>REI</option>
          <option value="Trust" ${u.team_group === 'Trust' ? 'selected' : ''}>Trust</option>
          <option value="Shared Services" ${u.team_group === 'Shared Services' ? 'selected' : ''}>Shared Services</option>
        </select>
      </div>
      <div id="m-error" class="modal-error"></div>
      <div class="modal-actions">
        <button class="btn-cancel" onclick="closeModal()">Cancel</button>
        <button class="btn-confirm" id="m-submit">Save</button>
      </div>
    </div>
  `);

  document.getElementById('m-submit').addEventListener('click', async () => {
    const errEl = document.getElementById('m-error');
    errEl.textContent = '';
    try {
      await apiPatch(`/api/users/${id}`, {
        display_name: document.getElementById('m-name').value,
        role: document.getElementById('m-role').value,
        team_group: document.getElementById('m-team').value || null,
      });
      closeModal();
      await loadUsers();
      renderUsers();
      toast('User updated');
    } catch (err) {
      errEl.textContent = err.message;
    }
  });
}

function showResetPw(id) {
  const u = users.find((x) => x.id === id);
  if (!u) return;

  showModal(`
    <div class="modal">
      <h3>Reset Password</h3>
      <p class="modal-desc">Set a new password for <strong>${esc(u.display_name)}</strong>.</p>
      <div class="field">
        <label>New Password</label>
        <input id="m-password" placeholder="New password">
      </div>
      <div id="m-error" class="modal-error"></div>
      <div class="modal-actions">
        <button class="btn-cancel" onclick="closeModal()">Cancel</button>
        <button class="btn-confirm" id="m-submit">Reset</button>
      </div>
    </div>
  `);

  document.getElementById('m-submit').addEventListener('click', async () => {
    const errEl = document.getElementById('m-error');
    errEl.textContent = '';
    try {
      await apiPost(`/api/users/${id}/password`, {
        password: document.getElementById('m-password').value,
      });
      closeModal();
      await loadUsers();
      renderUsers();
      toast('Password reset');
    } catch (err) {
      errEl.textContent = err.message;
    }
  });
}

function showDeleteUser(id) {
  const u = users.find((x) => x.id === id);
  if (!u) return;

  showModal(`
    <div class="modal">
      <h3>Delete User</h3>
      <p class="modal-desc">Permanently delete <strong>${esc(u.display_name)}</strong> (${esc(u.username)})? This cannot be undone.</p>
      <div id="m-error" class="modal-error"></div>
      <div class="modal-actions">
        <button class="btn-cancel" onclick="closeModal()">Cancel</button>
        <button class="btn-confirm danger" id="m-submit">Delete</button>
      </div>
    </div>
  `);

  document.getElementById('m-submit').addEventListener('click', async () => {
    const errEl = document.getElementById('m-error');
    errEl.textContent = '';
    try {
      await apiDelete(`/api/users/${id}`);
      closeModal();
      await loadUsers();
      renderUsers();
      toast('User deleted');
    } catch (err) {
      errEl.textContent = err.message;
    }
  });
}

// ─── Utilities ───────────────────────────────────────────────
function esc(str) {
  if (!str) return '';
  const d = document.createElement('div');
  d.textContent = str;
  return d.innerHTML;
}

function fmtDate(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

function fmtRelative(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  const now = new Date();
  const diffMs = now - d;
  const diffMin = Math.floor(diffMs / 60000);
  const diffHr = Math.floor(diffMs / 3600000);
  const diffDay = Math.floor(diffMs / 86400000);

  if (diffMin < 1) return 'Just now';
  if (diffMin < 60) return `${diffMin}m ago`;
  if (diffHr < 24) return `${diffHr}h ago`;
  if (diffDay < 7) return `${diffDay}d ago`;
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

function toast(msg) {
  const el = document.getElementById('toast');
  el.textContent = msg;
  el.classList.add('show');
  setTimeout(() => el.classList.remove('show'), 2000);
}

// ─── Boot ────────────────────────────────────────────────────
init();
