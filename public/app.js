const state = {
  token: localStorage.getItem('fyt_token') || null,
  user: JSON.parse(localStorage.getItem('fyt_user') || 'null'),
};

function notify(msg) {
  const el = document.getElementById('toast');
  el.textContent = msg;
  el.classList.remove('hidden');
  setTimeout(() => el.classList.add('hidden'), 3200);
}

async function api(path, options = {}) {
  const headers = { 'Content-Type': 'application/json', ...(options.headers || {}) };
  if (state.token) headers.Authorization = `Bearer ${state.token}`;
  const res = await fetch(path, { ...options, headers });
  if (res.status === 204) return null;
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || data.message || `Помилка HTTP ${res.status}`);
  }
  return data;
}

function setAuth(token, user) {
  state.token = token;
  state.user = user;
  if (token) {
    localStorage.setItem('fyt_token', token);
    localStorage.setItem('fyt_user', JSON.stringify(user));
  } else {
    localStorage.removeItem('fyt_token');
    localStorage.removeItem('fyt_user');
  }
  renderChrome();
}

function renderChrome() {
  const nav = document.getElementById('nav-links');
  const badge = document.getElementById('user-badge');
  const hash = location.hash || '#/catalog';

  const links = [{ href: '#/catalog', label: 'Каталог викладачів' }];
  if (state.user?.role === 'STUDENT') {
    links.push({ href: '#/student', label: 'Мої заявки' });
  }
  if (state.user?.role === 'TEACHER') {
    links.push({ href: '#/teacher', label: 'Кабінет викладача' });
  }
  if (state.user?.role === 'ADMIN') {
    links.push({ href: '#/admin', label: 'Деканат' });
  }
  links.push({ href: '/api/docs/', label: 'Swagger API', external: true });

  nav.innerHTML = links
    .map(
      (l) =>
        `<a href="${l.href}" ${l.external ? 'target="_blank"' : ''} class="${
          hash.startsWith(l.href) ? 'active' : ''
        }">${l.label}</a>`
    )
    .join('');

  if (state.user) {
    badge.innerHTML = `
      <span>${state.user.fullName}</span>
      <span class="role-tag">${state.user.role}</span>
      <button class="btn" id="logout-btn">Вийти</button>
    `;
    document.getElementById('logout-btn').onclick = () => {
      setAuth(null, null);
      location.hash = '#/login';
    };
  } else {
    badge.innerHTML = `<a href="#/login" class="btn btn-primary">Увійти</a>`;
  }
}

async function renderLogin() {
  const app = document.getElementById('app');
  app.innerHTML = `
    <div class="card" style="max-width:440px;margin:24px auto;">
      <h2>Вхід у систему (OpenLDAP)</h2>
      <p class="muted">Тестові облікові записи: <b>stud01</b> / Stud123!, <b>teach01</b> / Teach123!, <b>admin01</b> / Admin123!</p>
      <form id="login-form">
        <label>Логін (UID)</label>
        <input name="uid" placeholder="stud01" required />
        <label>Пароль</label>
        <input name="password" type="password" placeholder="Stud123!" required />
        <button class="btn btn-primary" type="submit" style="width:100%;">Увійти</button>
      </form>
    </div>
  `;

  document.getElementById('login-form').onsubmit = async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    try {
      const data = await api('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({ uid: fd.get('uid').trim(), password: fd.get('password') }),
      });
      setAuth(data.token, data.user);
      notify(`Вітаємо, ${data.user.fullName}!`);
      if (data.user.role === 'TEACHER') location.hash = '#/teacher';
      else if (data.user.role === 'ADMIN') location.hash = '#/admin';
      else location.hash = '#/catalog';
    } catch (err) {
      notify(err.message);
    }
  };
}

async function renderCatalog() {
  const app = document.getElementById('app');
  app.innerHTML = `<p class="muted">Завантаження каталогу...</p>`;
  try {
    const { teachers } = await api('/api/teachers');
    app.innerHTML = `
      <h1>Каталог наукових керівників</h1>
      <div class="grid">
        ${teachers
          .map(
            (t) => `
          <div class="card">
            <h3>${t.full_name}</h3>
            <p class="muted">${t.academic_title || 'Викладач'} • ${t.department || 'Кафедра'}</p>
            <p>${t.interests || 'Наукові інтереси не вказано'}</p>
            <p><b>Ліміт місць:</b> ${t.max_students}</p>
            ${
              state.user
                ? `<a href="#/teachers/${t.id}" class="btn btn-primary" data-testid="details-${t.id}">Детальніше та подати заявку</a>`
                : `<a href="#/login" class="btn">Увійдіть для подання заявки</a>`
            }
          </div>`
          )
          .join('')}
      </div>
    `;
  } catch (err) {
    app.innerHTML = `<div class="card">${err.message}</div>`;
  }
}

async function renderTeacherDetails(id) {
  const app = document.getElementById('app');
  if (!state.user) {
    location.hash = '#/login';
    return;
  }
  try {
    const { teacher } = await api(`/api/teachers/${id}`);
    const availableTopics = (teacher.topics || []).filter((tp) => tp.is_available);

    app.innerHTML = `
      <a href="#/catalog" class="btn" style="margin-bottom:16px;">← Назад до каталогу</a>
      <div class="card">
        <h2>${teacher.full_name}</h2>
        <p class="muted">${teacher.academic_title || ''} • ${teacher.department || ''} • ${teacher.email}</p>
        <p><b>Напрями досліджень:</b> ${teacher.interests || '—'}</p>
        <p><b>Максимальна квота студентів:</b> ${teacher.max_students}</p>

        <h3>Теми курсових / дипломних робіт</h3>
        ${
          teacher.topics?.length
            ? `<ul>${teacher.topics
                .map(
                  (tp) =>
                    `<li><b>${tp.title}</b> — ${tp.is_available ? 'Вільна' : 'Зайнята'}</li>`
                )
                .join('')}</ul>`
            : `<p class="muted">Список тем порожній (можна запропонувати власну тему).</p>`
        }
      </div>

      ${
        state.user.role === 'STUDENT'
          ? `<div class="card">
              <h3>Подати заявку керівнику</h3>
              <form id="apply-form">
                <label>Оберіть тему (необов'язково)</label>
                <select name="topicId">
                  <option value="">-- Власна тема / за узгодженням --</option>
                  ${availableTopics
                    .map((tp) => `<option value="${tp.id}">${tp.title}</option>`)
                    .join('')}
                </select>
                <label>Супровідне повідомлення</label>
                <textarea name="message" rows="3" placeholder="Опишіть бажану тему або стек технологій..."></textarea>
                <button class="btn btn-primary" type="submit" data-testid="apply">Надіслати заявку</button>
              </form>
            </div>`
          : ''
      }
    `;

    const form = document.getElementById('apply-form');
    if (form) {
      form.onsubmit = async (e) => {
        e.preventDefault();
        const fd = new FormData(e.target);
        try {
          await api('/api/requests', {
            method: 'POST',
            body: JSON.stringify({
              teacherId: Number(id),
              topicId: fd.get('topicId') ? Number(fd.get('topicId')) : null,
              message: fd.get('message'),
            }),
          });
          notify('Заявку успішно надіслано!');
          location.hash = '#/student';
        } catch (err) {
          notify(err.message);
        }
      };
    }
  } catch (err) {
    app.innerHTML = `<div class="card">${err.message}</div>`;
  }
}

async function renderStudentCabinet() {
  const app = document.getElementById('app');
  try {
    const { requests } = await api('/api/requests/my');
    app.innerHTML = `
      <h1>Мої заявки</h1>
      <div class="card">
        ${
          requests.length
            ? `<table>
                <thead><tr><th>Викладач</th><th>Тема</th><th>Повідомлення</th><th>Статус</th><th>Дія</th></tr></thead>
                <tbody>
                  ${requests
                    .map(
                      (r) => `
                    <tr>
                      <td>${r.teacher_name}</td>
                      <td>${r.topic_title || 'За узгодженням'}</td>
                      <td>${r.message || '—'}</td>
                      <td><span class="status status-${r.status}">${r.status}</span></td>
                      <td>
                        ${
                          r.status === 'SUBMITTED'
                            ? `<button class="btn btn-danger" data-cancel="${r.id}">Скасувати</button>`
                            : '—'
                        }
                      </td>
                    </tr>`
                    )
                    .join('')}
                </tbody>
              </table>`
            : `<p class="muted">Ви ще не подали жодної заявки. Перейдіть у каталог викладачів.</p>`
        }
      </div>
    `;

    app.querySelectorAll('[data-cancel]').forEach((btn) => {
      btn.onclick = async () => {
        try {
          await api(`/api/requests/${btn.dataset.cancel}`, { method: 'DELETE' });
          notify('Заявку скасовано');
          renderStudentCabinet();
        } catch (err) {
          notify(err.message);
        }
      };
    });
  } catch (err) {
    app.innerHTML = `<div class="card">${err.message}</div>`;
  }
}

async function renderTeacherCabinet() {
  const app = document.getElementById('app');
  try {
    const { requests } = await api('/api/requests/my');
    app.innerHTML = `
      <h1>Кабінет викладача — Вхідні заявки</h1>
      <div class="card">
        ${
          requests.length
            ? `<table>
                <thead><tr><th>Студент</th><th>Тема</th><th>Повідомлення</th><th>Статус</th><th>Рішення</th></tr></thead>
                <tbody>
                  ${requests
                    .map(
                      (r) => `
                    <tr>
                      <td>${r.student_name}</td>
                      <td>${r.topic_title || 'За узгодженням'}</td>
                      <td>${r.message || '—'}</td>
                      <td><span class="status status-${r.status}">${r.status}</span></td>
                      <td>
                        ${
                          r.status === 'SUBMITTED'
                            ? `<button class="btn btn-success" data-decide="${r.id}" data-val="ACCEPTED">Погодити</button>
                               <button class="btn btn-danger" data-decide="${r.id}" data-val="REJECTED">Відхилити</button>`
                            : '—'
                        }
                      </td>
                    </tr>`
                    )
                    .join('')}
                </tbody>
              </table>`
            : `<p class="muted">Наразі немає заявок від студентів.</p>`
        }
      </div>
    `;

    app.querySelectorAll('[data-decide]').forEach((btn) => {
      btn.onclick = async () => {
        try {
          await api(`/api/requests/${btn.dataset.decide}/decision`, {
            method: 'PATCH',
            body: JSON.stringify({ decision: btn.dataset.val }),
          });
          notify('Рішення збережено');
          renderTeacherCabinet();
        } catch (err) {
          notify(err.message);
        }
      };
    });
  } catch (err) {
    app.innerHTML = `<div class="card">${err.message}</div>`;
  }
}

async function renderAdminCabinet() {
  const app = document.getElementById('app');
  try {
    const [{ requests }, { users }] = await Promise.all([
      api('/api/requests'),
      api('/api/admin/users'),
    ]);
    const teachers = users.filter((u) => u.role === 'TEACHER');

    app.innerHTML = `
      <h1>Кабінет деканату (Адміністрування)</h1>
      <div class="card">
        <h2>Реєстр усіх заявок</h2>
        <table>
          <thead><tr><th>Студент</th><th>Викладач</th><th>Тема</th><th>Статус</th><th>Затвердження</th></tr></thead>
          <tbody>
            ${requests
              .map(
                (r) => `
              <tr>
                <td>${r.student_name}</td>
                <td>${r.teacher_name}</td>
                <td>${r.topic_title || 'За узгодженням'}</td>
                <td><span class="status status-${r.status}">${r.status}</span></td>
                <td>
                  ${
                    r.status === 'ACCEPTED'
                      ? `<button class="btn btn-primary" data-confirm="${r.id}">Затвердити</button>`
                      : '—'
                  }
                </td>
              </tr>`
              )
              .join('')}
          </tbody>
        </table>
      </div>

      <div class="card">
        <h2>Квоти наукових керівників</h2>
        <table>
          <thead><tr><th>Викладач</th><th>Кафедра</th><th>Поточний ліміт</th><th>Новий ліміт</th></tr></thead>
          <tbody>
            ${teachers
              .map(
                (t) => `
              <tr>
                <td>${t.full_name}</td>
                <td>${t.department || '—'}</td>
                <td>${t.max_students ?? 0}</td>
                <td style="display:flex;gap:8px;align-items:center;">
                  <input type="number" min="0" max="50" value="${t.max_students ?? 5}" id="quota-${t.id}" style="width:80px;margin:0;" />
                  <button class="btn" data-quota="${t.id}">Зберегти</button>
                </td>
              </tr>`
              )
              .join('')}
          </tbody>
        </table>
      </div>
    `;

    app.querySelectorAll('[data-confirm]').forEach((btn) => {
      btn.onclick = async () => {
        try {
          await api(`/api/requests/${btn.dataset.confirm}/confirm`, { method: 'PATCH' });
          notify('Заявку остаточно затверджено!');
          renderAdminCabinet();
        } catch (err) {
          notify(err.message);
        }
      };
    });

    app.querySelectorAll('[data-quota]').forEach((btn) => {
      btn.onclick = async () => {
        const val = Number(document.getElementById(`quota-${btn.dataset.quota}`).value);
        try {
          await api(`/api/admin/teachers/${btn.dataset.quota}/quota`, {
            method: 'PATCH',
            body: JSON.stringify({ maxStudents: val }),
          });
          notify('Квоту оновлено');
          renderAdminCabinet();
        } catch (err) {
          notify(err.message);
        }
      };
    });
  } catch (err) {
    app.innerHTML = `<div class="card">${err.message}</div>`;
  }
}

function router() {
  renderChrome();
  const hash = location.hash || '#/catalog';
  if (hash.startsWith('#/login')) return renderLogin();
  if (hash.startsWith('#/teachers/')) return renderTeacherDetails(hash.split('/')[2]);
  if (hash.startsWith('#/student')) return renderStudentCabinet();
  if (hash.startsWith('#/teacher')) return renderTeacherCabinet();
  if (hash.startsWith('#/admin')) return renderAdminCabinet();
  return renderCatalog();
}

window.addEventListener('hashchange', router);
window.addEventListener('DOMContentLoaded', router);