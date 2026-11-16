// ============================================================
// AUTENTICAÇÃO (somente front-end, localStorage)
// - Entra apenas quem tem conta cadastrada neste navegador.
// - Senhas guardadas como PBKDF2-SHA256 (sal aleatório + 210.000 iterações).
// - Sessão com validade de 8 h e encerramento após 30 min sem uso.
// ============================================================
const USERS_KEY   = 'acerto_users';
const SESSION_KEY = 'acerto_session';
const SESSION_MS  = 8 * 60 * 60 * 1000;
const IDLE_MS     = 30 * 60 * 1000;
const PBKDF2_ITER = 210000;
const GENERIC_ERR = 'Não foi possível concluir. Tente novamente em instantes.';

let currentUser = null, lastAct = Date.now();
let memUsers = null; // fallback quando o navegador bloqueia o localStorage

function getUsers() {
  if (memUsers) return memUsers;
  const list = Store.read(USERS_KEY, []);
  return Array.isArray(list) ? list : [];
}
function saveUsers(list) {
  if (Store.write(USERS_KEY, list)) memUsers = null;
  else memUsers = list;
}

// ---------- Senhas: PBKDF2-SHA256 com sal aleatório (nunca texto puro) ----------
const b64  = u8 => btoa(String.fromCharCode(...u8));
const unb64 = t => Uint8Array.from(atob(t), c => c.charCodeAt(0));
async function derive(pwd, salt, iter) {
  if (!(window.crypto && crypto.subtle)) throw new Error('sem crypto');
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(pwd), 'PBKDF2', false, ['deriveBits']);
  return b64(new Uint8Array(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: iter }, key, 256)));
}
async function makePw(pwd) {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  return { salt: b64(salt), iter: PBKDF2_ITER, hash: await derive(pwd, salt, PBKDF2_ITER) };
}
function safeEqual(a, b) { // comparação em tempo constante
  if (a.length !== b.length) return false;
  let r = 0; for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return r === 0;
}
async function checkPw(pwd, rec) { return safeEqual(await derive(pwd, unb64(rec.salt), rec.iter), rec.hash); }
// Registro falso usado quando o e-mail não existe: o tempo de resposta fica parecido.
const DUMMY_PW = { salt: b64(new Uint8Array(16)), iter: PBKDF2_ITER, hash: '' };

// ---------- Botão "processando": evita clique duplo ----------
function setBusy(btn, on, label) {
  if (on) { btn.dataset.label = btn.textContent; btn.textContent = label; btn.disabled = true; btn.setAttribute('aria-busy', 'true'); }
  else { btn.textContent = btn.dataset.label || btn.textContent; btn.disabled = false; btn.removeAttribute('aria-busy'); }
}

// ---------- Sessão ----------
function readSession() { return Store.read(SESSION_KEY, null); }
function startSession(user) {
  Store.write(SESSION_KEY, { id: user.id, exp: Date.now() + SESSION_MS });
}

// Abre o painel de uma conta: cada conta lê e grava somente os próprios dados.
function enterApp(user) {
  currentUser = user;
  lastAct = Date.now();
  STORAGE_KEY = 'acerto_fiados_u_' + user.id;
  CLIENTS_KEY = 'acerto_clientes_u_' + user.id;
  fiados = loadFiados();
  clientes = loadClients();
  document.getElementById('user-display').textContent = user.username || user.name;
  const prefs = loadPrefs();
  loadFormDraft();
  const page = PAGES_OK.includes(prefs.lastPage) ? prefs.lastPage : 'home';
  showScreen('app');
  goToPage(page);
}

// Sai da conta. Os dados e as preferências continuam salvos neste navegador.
function logout(msg) {
  Store.remove(SESSION_KEY);
  currentUser = null; STORAGE_KEY = null; CLIENTS_KEY = null; fiados = []; clientes = [];
  clearFormFields();
  try { refreshAll(); } catch (e) {}
  document.getElementById('user-display').textContent = 'Usuário';
  showScreen('landing');
  if (msg) showToast(msg);
}
['click', 'keydown', 'touchstart'].forEach(ev => document.addEventListener(ev, () => { lastAct = Date.now(); }, { passive: true }));
setInterval(() => {
  if (document.body.dataset.screen !== 'app') return;
  const ses = readSession();
  if (!ses || ses.exp < Date.now()) return logout('Sessão expirada. Entre novamente.');
  if (Date.now() - lastAct > IDLE_MS) logout('Sessão encerrada por inatividade.');
}, 15000);

function showScreen(name) {
  document.body.dataset.screen = name;
  const el = document.getElementById('screen-' + name);
  if (el) el.scrollTop = 0;
  window.scrollTo(0, 0);
  document.querySelectorAll('.auth-error').forEach(e => e.classList.remove('show'));
}

function showAuthError(id, msg) {
  const box = document.getElementById(id);
  box.textContent = msg;
  box.classList.add('show');
  box.scrollIntoView({ behavior: 'smooth', block: 'center' });
}

document.querySelectorAll('[data-goto]').forEach(b =>
  b.addEventListener('click', () => showScreen(b.dataset.goto)));

document.getElementById('forgot-link').addEventListener('click', e => {
  e.preventDefault();
  showToast('Recuperação de senha em breve.');
});
document.getElementById('terms-link').addEventListener('click', e => {
  e.preventDefault();
  showToast('Termos de uso em breve.');
});

// ---------- Máscaras ----------
function onlyDigits(s) { return s.replace(/\D/g, ''); }
document.getElementById('su-cpf').addEventListener('input', e => {
  const d = onlyDigits(e.target.value).slice(0, 11);
  e.target.value = d.replace(/(\d{3})(\d)/, '$1.$2').replace(/(\d{3})(\d)/, '$1.$2').replace(/(\d{3})(\d{1,2})$/, '$1-$2');
});
document.getElementById('su-cellphone').addEventListener('input', e => {
  const d = onlyDigits(e.target.value).slice(0, 11);
  e.target.value = d.replace(/^(\d{2})(\d)/, '($1) $2').replace(/(\d{5})(\d{1,4})$/, '$1-$2');
});
document.getElementById('su-phone').addEventListener('input', e => {
  const d = onlyDigits(e.target.value).slice(0, 10);
  e.target.value = d.replace(/^(\d{2})(\d)/, '($1) $2').replace(/(\d{4})(\d{1,4})$/, '$1-$2');
});
document.getElementById('su-birth').max = new Date().toISOString().split('T')[0];

function validCPF(cpf) {
  const d = onlyDigits(cpf);
  if (d.length !== 11 || /^(\d)\1+$/.test(d)) return false;
  for (let t = 9; t < 11; t++) {
    let sum = 0;
    for (let i = 0; i < t; i++) sum += parseInt(d[i]) * (t + 1 - i);
    const dv = ((sum * 10) % 11) % 10;
    if (dv !== parseInt(d[t])) return false;
  }
  return true;
}

// ---------- Cadastro ----------
const COMMON_PWDS = ['12345678', '123456789', '1234567890', 'password', 'senha123', 'qwerty123', 'abc12345', 'acerto123', '11111111'];
function pwdProblem(pwd, email, name) {
  if (pwd.length < 8) return 'A senha deve ter pelo menos 8 caracteres.';
  if (pwd.length > 128) return 'A senha é muito longa (máximo 128 caracteres).';
  if (!/[A-Za-z]/.test(pwd) || !/\d/.test(pwd)) return 'Use letras e números na senha.';
  if (COMMON_PWDS.includes(pwd.toLowerCase())) return 'Essa senha é muito comum. Escolha outra.';
  if (pwd.toLowerCase().includes(email.split('@')[0]) && email.split('@')[0].length >= 4) return 'A senha não pode conter o seu e-mail.';
  if (name.length >= 4 && pwd.toLowerCase().includes(name.toLowerCase())) return 'A senha não pode conter o seu nome.';
  return '';
}

let signupBusy = false;
async function doSignup() {
  if (signupBusy) return;
  const form = document.getElementById('signup-form'), btn = document.getElementById('signup-btn');
  const v = (id, max) => clean(document.getElementById(id).value, max);
  const name = v('su-name', 80), email = v('su-email', 254).toLowerCase();
  const pwd = document.getElementById('su-password').value;
  const conf = document.getElementById('su-confirm').value;
  const cpf = v('su-cpf', 14), cell = v('su-cellphone', 15), phone = v('su-phone', 14);
  const mother = v('su-mother', 80), address = v('su-address', 160), birth = v('su-birth', 10);
  const fail = m => showAuthError('signup-error', m);

  if (!name || !email || !pwd || !conf || !cpf || !cell || !phone || !mother || !address || !birth) return fail('Preencha todos os campos.');
  if (!/^[\p{L}\p{N} .'’-]{2,80}$/u.test(name)) return fail('Nome inválido. Use letras e espaços.');
  if (!/^[^\s@]{1,64}@[^\s@]+\.[^\s@]{2,}$/.test(email)) return fail('Digite um e-mail válido.');
  const pp = pwdProblem(pwd, email, name); if (pp) return fail(pp);
  if (pwd !== conf) return fail('As senhas não coincidem.');
  if (!validCPF(cpf)) return fail('CPF inválido.');
  if (onlyDigits(cell).length !== 11) return fail('Celular inválido. Use DDD + 9 dígitos.');
  if (onlyDigits(phone).length !== 10) return fail('Telefone fixo inválido. Use DDD + 8 dígitos.');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(birth) || birth < '1900-01-01' || birth > todayISO()) return fail('Data de nascimento inválida.');
  if (!document.getElementById('su-terms').checked) return fail('Aceite os termos de uso para continuar.');

  signupBusy = true; setBusy(btn, true, 'Criando conta…');
  try {
    // contas antigas sem senha (criadas no modo de teste) não entram; podem ser substituídas
    const users = getUsers().filter(u => u.pw || u.email !== email);
    if (users.some(u => u.email === email)) return fail('Não foi possível criar a conta com esses dados.');
    // LGPD: guardamos só o necessário para entrar. CPF, nome da mãe, endereço etc. são validados mas NÃO armazenados.
    users.push({ id: crypto.randomUUID(), name, email, pw: await makePw(pwd), createdAt: new Date().toISOString() });
    saveUsers(users);
    form.reset();
    document.getElementById('login-email').value = email;
    showScreen('login');
    showToast('Conta criada! Faça login para entrar.', 'success');
  } catch (e) {
    fail(window.crypto && crypto.subtle ? GENERIC_ERR : 'Abra o site por um endereço seguro (https) para criar a conta.');
  } finally { signupBusy = false; setBusy(btn, false); }
}

// Ligações (não dependem do envio de formulário, que alguns ambientes bloqueiam)
['login', 'signup'].forEach(n => {
  const form = document.getElementById(n + '-form');
  const run = n === 'login' ? doLogin : doSignup;
  form.addEventListener('submit', e => e.preventDefault());
  document.getElementById(n + '-btn').addEventListener('click', run);
  form.addEventListener('keydown', e => {
    if (e.key === 'Enter' && e.target.tagName !== 'BUTTON' && e.target.type !== 'checkbox') { e.preventDefault(); run(); }
  });
});

// ---------- Login: somente contas cadastradas, com senha correta ----------
let loginBusy = false;
async function doLogin() {
  if (loginBusy) return;
  const form = document.getElementById('login-form'), btn = document.getElementById('login-btn');
  const email = clean(document.getElementById('login-email').value, 254).toLowerCase();
  const pwd = document.getElementById('login-senha').value;
  const fail = m => showAuthError('login-error', m);
  if (!email || !pwd) return fail('Informe e-mail e senha.');
  if (!/^[^\s@]{1,64}@[^\s@]+\.[^\s@]{2,}$/.test(email)) return fail('E-mail ou senha incorretos.');

  loginBusy = true; setBusy(btn, true, 'Entrando…');
  try {
    const user = getUsers().find(u => u.email === email);
    const ok = await checkPw(pwd, user && user.pw ? user.pw : DUMMY_PW); // sempre calcula (tempo parecido)
    if (!user || !user.pw || !ok) {
      return fail('E-mail ou senha incorretos.');
    }
    startSession(user);
    form.reset();
    enterApp(user);
    showToast('Bem-vindo, ' + (user.username || user.name).split(' ')[0] + '!', 'success');
  } catch (e) {
    fail(window.crypto && crypto.subtle ? GENERIC_ERR : 'Abra o site por um endereço seguro (https) para entrar.');
  } finally { loginBusy = false; setBusy(btn, false); }
}

// ---------- Sair ----------
document.getElementById('btn-logout').addEventListener('click', () => logout());

// ---------- Erros: mensagem genérica para o usuário ----------
window.addEventListener('error', () => { try { showToast('Algo deu errado. Tente novamente.', 'error'); } catch (e) {} });
window.addEventListener('unhandledrejection', ev => { ev.preventDefault(); try { showToast('Algo deu errado. Tente novamente.', 'error'); } catch (e) {} });

// ---------- Limites de tamanho nos campos ----------
Object.entries({ 'su-name': 80, 'su-email': 254, 'su-password': 128, 'su-confirm': 128, 'su-mother': 80, 'su-address': 160,
  'login-email': 254, 'login-senha': 128, 'r-store': 80, 'r-desc': 120, 'r-street': 120, 'r-number': 10, 'r-comp': 60, 'r-bairro': 60, 'r-city': 60, 'r-uf': 2, 'r-cep': 9, 'r-obs': 300, 'r-age': 3 })
  .forEach(([id, n]) => { const el = document.getElementById(id); if (el) el.maxLength = n; });

// ---------- Estado inicial: reconhece a sessão salva ----------
(function initAuth() {
  const ses = readSession();
  const user = ses && ses.exp > Date.now() && getUsers().find(u => u.id === ses.id && u.pw);
  if (user) enterApp(user);
  else { Store.remove(SESSION_KEY); showScreen('landing'); }
})();
