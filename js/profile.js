// ============================================================
// PERFIL: visualizar e editar os dados da conta.
// Usa o mesmo armazenamento de contas de auth.js (acerto_users).
// ============================================================
const pfEls = {
  card: document.getElementById('pf-card'),
  viewName: document.getElementById('pf-view-name'),
  viewSub: document.getElementById('pf-view-sub'),
  editBtn: document.getElementById('pf-edit-btn'),
  saveBtn: document.getElementById('pf-save-btn'),
  cancelBtn: document.getElementById('pf-cancel-btn'),
  name: document.getElementById('pf-name'),
  username: document.getElementById('pf-username'),
  email: document.getElementById('pf-email'),
};
const PF_FIELDS = ['name', 'username', 'email'];

function pfClearErrors() {
  PF_FIELDS.forEach(f => { document.getElementById('pf-' + f + '-err').textContent = ''; });
}
function pfErr(field, msg) {
  document.getElementById('pf-' + field + '-err').textContent = msg;
  pfEls[field].focus();
  return false;
}
function pfFill(u) {
  pfEls.name.value = u.name || '';
  pfEls.username.value = u.username || '';
  pfEls.email.value = u.email || '';
  pfEls.viewName.textContent = u.username || u.name || 'Usuário';
  pfEls.viewSub.textContent = [u.name, u.email].filter(Boolean).join(' · ');
}
function pfSetEditing(on) {
  PF_FIELDS.forEach(f => { pfEls[f].disabled = !on; });
  pfEls.editBtn.hidden = on;
  pfEls.saveBtn.hidden = !on;
  pfEls.cancelBtn.hidden = !on;
  pfEls.card.classList.toggle('editing', on);
  pfClearErrors();
}
function renderProfile() {
  if (!currentUser) return;
  pfFill(currentUser);
  pfSetEditing(false);
  document.getElementById('pref-theme').value = access.theme === 'dark' ? 'dark' : 'light';
}

function pfStartEdit() {
  if (!currentUser) return;
  pfFill(currentUser);
  pfSetEditing(true);
  pfEls.name.focus();
}
function pfCancel() {
  if (currentUser) pfFill(currentUser);
  pfSetEditing(false);
}

let pfBusy = false;
function pfSave() {
  if (pfBusy || !currentUser) return;
  pfClearErrors();
  const name = clean(pfEls.name.value, 80);
  const email = clean(pfEls.email.value, 254).toLowerCase();
  const username = clean(pfEls.username.value, 30).toLowerCase();

  if (!name) return pfErr('name', 'Informe seu nome completo.');
  if (!/^[\p{L}\p{N} .'’-]{2,80}$/u.test(name)) return pfErr('name', 'Nome inválido. Use letras e espaços.');
  if (!/^[^\s@]{1,64}@[^\s@]+\.[^\s@]{2,}$/.test(email)) return pfErr('email', 'Digite um e-mail válido.');
  if (!username) return pfErr('username', 'Informe o nome de usuário.');
  if (!/^[a-z0-9._]{3,30}$/.test(username)) return pfErr('username', 'Use de 3 a 30 letras minúsculas, números, ponto ou sublinhado.');

  pfBusy = true; pfEls.saveBtn.disabled = true;
  try {
    const users = getUsers();
    const idx = users.findIndex(u => u.id === currentUser.id);
    if (idx < 0) throw new Error('conta não encontrada');
    if (users.some((u, i) => i !== idx && u.email === email)) return pfErr('email', 'Este e-mail já está em uso.');
    if (users.some((u, i) => i !== idx && u.username === username)) return pfErr('username', 'Este nome de usuário já está em uso.');

    const old = users[idx];
    const changed = old.name !== name || old.email !== email || old.username !== username;
    if (!changed) { pfSetEditing(false); pfFill(currentUser); return; }

    users[idx] = { ...old, name, email, username };
    saveUsers(users);
    currentUser = users[idx];
    document.getElementById('user-display').textContent = username;
    pfFill(currentUser);
    pfSetEditing(false);
    showToast('Perfil atualizado com sucesso.', 'success');
  } catch (e) {
    showToast(GENERIC_ERR, 'error');
  } finally {
    pfBusy = false; pfEls.saveBtn.disabled = false;
  }
}

pfEls.editBtn.addEventListener('click', pfStartEdit);
pfEls.saveBtn.addEventListener('click', pfSave);
pfEls.cancelBtn.addEventListener('click', pfCancel);
PF_FIELDS.forEach(f => {
  pfEls[f].addEventListener('keydown', e => {
    if (pfEls[f].disabled) return;
    if (e.key === 'Enter') { e.preventDefault(); pfSave(); }
    if (e.key === 'Escape') { e.preventDefault(); pfCancel(); }
  });
});

// Ao abrir a página, mostra sempre os dados atuais (sem modo de edição)
const pfPrevBeforeShow = beforeShow;
beforeShow = function (pageId) {
  if (pageId === 'profile') renderProfile();
  pfPrevBeforeShow(pageId);
};

// ---------- Preferências (tema e tamanho do texto), salvas por conta ----------
document.getElementById('pref-theme').addEventListener('change', e => { setTheme(e.target.value); showToast('Tema atualizado.', 'success'); });
