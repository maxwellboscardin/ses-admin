/* SES Admin — Frontend */

let users = [];
let currentUser = null;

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

  await loadUsers();
  render();
}

// ─── API ─────────────────────────────────────────────────────
async function loadUsers() {
  const res = await fetch('/api/users');
  const data = await res.json();
  users = data.users || [];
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

// ─── Render ──────────────────────────────────────────────────
const TEAM_ORDER = [null, 'REI', 'Trust'];
const TEAM_LABELS = { null: 'Leadership', REI: 'REI', Trust: 'Trust' };

function render() {
  document.getElementById('userCount').textContent = `(${users.length})`;

  const groups = {};
  for (const u of users) {
    const key = u.team_group || null;
    if (!groups[key]) groups[key] = [];
    groups[key].push(u);
  }

  const container = document.getElementById('userList');
  container.innerHTML = '';

  // Ordered teams first, then any extras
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

  // Event delegation within card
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
      render();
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
      render();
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
      render();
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
      render();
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

function toast(msg) {
  const el = document.getElementById('toast');
  el.textContent = msg;
  el.classList.add('show');
  setTimeout(() => el.classList.remove('show'), 2000);
}

// ─── Boot ────────────────────────────────────────────────────
init();
