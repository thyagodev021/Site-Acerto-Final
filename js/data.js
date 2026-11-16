// ============================================================
// DADOS: começam vazios e ficam salvos no navegador (localStorage)
// ============================================================
let STORAGE_KEY = null; // definido por usuário no login (cada conta tem os seus dados)
try { localStorage.removeItem('acerto_reminders'); } catch (e) {} // dados de demonstração antigos

const round2 = n => Math.round((Number(n) + Number.EPSILON) * 100) / 100;
const fmtPhone = s => { const d = digits(s); return d.length < 10 ? '—' : d.length === 11 ? `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}` : `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`; };
const brl = v => 'R$ ' + round2(v).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const pad = n => String(n).padStart(2, '0');
const digits = s => String(s || '').replace(/\D/g, '');
const norm = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toLowerCase();
const MESES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];

// Limpa texto: tira caracteres de controle e limita o tamanho
const clean = (v, max) => String(v ?? '').replace(/[\u0000-\u001F\u007F]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);

// Os dados do navegador podem ter sido alterados à mão: nunca confie neles. Valida tudo ao carregar.
function sanitizeFiado(r) {
  if (!r || typeof r !== 'object') return null;
  const store = clean(r.store, 80), value = round2(r.value);
  if (!store || !Number.isInteger(r.id) || !(value > 0 && value <= 1e7)) return null;
  const iso = x => (validISO(String(x || '')) ? String(x) : '');
  const payments = (Array.isArray(r.payments) ? r.payments : [])
    .map(p => ({ date: iso(p && p.date), value: round2(p && p.value) }))
    .filter(p => p.value > 0 && p.value <= 1e7);
  return { id: r.id, store, desc: clean(r.desc, 120), whats: clean(r.whats, 15), cpf: clean(r.cpf, 14),
           age: clean(r.age, 3), street: clean(r.street, 120), number: clean(r.number, 10), comp: clean(r.comp, 60),
           bairro: clean(r.bairro, 60), city: clean(r.city, 60), uf: clean(r.uf, 2).toUpperCase(), cep: digits(r.cep).slice(0, 8), date: iso(r.date), due: iso(r.due),
           value, obs: clean(r.obs, 300), payments };
}
function readStore(key) {
  if (!key) return [];
  try {
    const a = JSON.parse(localStorage.getItem(key) || '[]');
    return Array.isArray(a) ? a.map(sanitizeFiado).filter(Boolean) : [];
  } catch (e) { return []; }
}
function loadFiados() {
  // somente os fiados da conta logada (chave com o id da conta)
  if (!STORAGE_KEY) return [];
  const list = Store.read(STORAGE_KEY, []);
  return Array.isArray(list) ? list.map(sanitizeFiado).filter(Boolean) : [];
}
let fiados = [];
function saveFiados() {
  if (!STORAGE_KEY) return;            // sem conta logada, nada é gravado
  if (!Store.write(STORAGE_KEY, fiados)) showToast('Não foi possível salvar neste navegador.', 'error');
}

// Cada fiado: valor total + pagamentos (parciais ou total). Pago = nada mais a receber.
const paidOf    = r => round2(r.payments.reduce((s, p) => s + p.value, 0));
const remaining = r => Math.max(0, round2(r.value - paidOf(r)));
const isPaid    = r => remaining(r) <= 0;
const openList  = () => fiados.filter(r => !isPaid(r));
const totalOpen = () => round2(openList().reduce((s, r) => s + remaining(r), 0));

// A cor do status vem SEMPRE da data de vencimento (effStatus), nunca do texto:
//   Verde   → faltam mais de 7 dias (ok) ou já pago
//   Amarelo → faltam de 3 a 7 dias (near)
//   Vermelho→ faltam 2 dias ou menos: urgent (1–2), today (hoje), late / critical (vencido)
const STATUS = {
  paid:     { cls: 'badge-paid',     label: 'Quitado',         rank: 0 },
  pending:  { cls: 'badge-pending',  label: 'Sem prazo',       rank: 1 },
  ok:       { cls: 'badge-ok',       label: 'No prazo',        rank: 2 },
  near:     { cls: 'badge-near',     label: 'Próximo',         rank: 3 },
  urgent:   { cls: 'badge-urgent',   label: 'Urgente',         rank: 4 },
  today:    { cls: 'badge-today',    label: 'Hoje',            rank: 5 },
  late:     { cls: 'badge-late',     label: 'Atrasado',        rank: 6 },
  critical: { cls: 'badge-critical', label: 'Muito atrasado',  rank: 7 }
};
function effStatus(r) {
  if (isPaid(r)) return 'paid';
  if (!r.due) return 'pending';
  const n = dayDiff(r.due);
  if (n < -7) return 'critical';
  if (n < 0) return 'late';
  if (n === 0) return 'today';
  if (n <= 2) return 'urgent';
  if (n <= 7) return 'near';
  return 'ok';
}
function statusTip(s, due) {
  const meta = STATUS[s] || STATUS.pending;
  if (!due || s === 'paid') return meta.label;
  const n = dayDiff(due);
  if (n < 0) return `Venceu ${relDay(n)}`;
  if (n === 0) return 'Vence hoje';
  return `Vence ${relDay(n)}`;
}
function statusBadge(s, due) {
  const meta = STATUS[s] || STATUS.pending;
  const label = s === 'urgent' && due && dayDiff(due) === 1 ? 'Amanhã' : meta.label;
  const ico = s === 'paid' ? '<i class="ic ic-check" aria-hidden="true"></i>' : '';
  return `<span class="badge ${meta.cls}" title="${escHtml(statusTip(s, due))}">${ico}${label}</span>`;
}

// ---------- utilitários ----------
function todayISO() { const t = new Date(); return `${t.getFullYear()}-${pad(t.getMonth() + 1)}-${pad(t.getDate())}`; }
function dayDiff(iso) {
  const [y, m, d] = iso.split('-').map(Number);
  const t = new Date(); t.setHours(0, 0, 0, 0);
  return Math.round((new Date(y, m - 1, d) - t) / 864e5);
}
function relDay(n) {
  if (n === 0) return 'hoje';
  if (n === 1) return 'amanhã';
  if (n === -1) return 'ontem';
  return n > 0 ? `em ${n} dias` : `há ${-n} dias`;
}
function fmtDate(iso) { if (!iso) return '—'; const [y, m, d] = iso.split('-'); return `${d}/${m}/${y}`; }
function validISO(iso) { return /^\d{4}-\d{2}-\d{2}$/.test(iso) && +iso.slice(0, 4) >= 2000 && +iso.slice(0, 4) <= 2100; }
function escHtml(s) {
  return String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}
function showToast(msg, type = '') {
  const tc = document.getElementById('toast-container');
  const div = document.createElement('div');
  div.className = 'toast' + (type === 'error' ? ' error' : '');
  if (type === 'success') {
    const i = document.createElement('i');
    i.className = 'ic ic-check'; i.setAttribute('aria-hidden', 'true');
    div.append(i, msg);
  } else div.textContent = msg;
  div.setAttribute('role', 'alert');
  tc.appendChild(div);
  setTimeout(() => { div.style.opacity = '0'; div.style.transform = 'translateX(30px)'; div.style.transition = '.25s'; setTimeout(() => div.remove(), 300); }, 3000);
}
const setText = (id, t) => { const el = document.getElementById(id); if (el) el.textContent = String(t); };
const emptyRow = (cols, msg) => `<tr><td colspan="${cols}" style="text-align:center;color:var(--text-muted);padding:24px">${msg}</td></tr>`;

// Endereço completo: rua, número, complemento, bairro, cidade/UF e CEP
const ADDR_FIELDS = ['street', 'number', 'comp', 'bairro', 'city', 'uf', 'cep'];
function fmtCep(v) { const d = digits(v).slice(0, 8); return d.length > 5 ? d.slice(0, 5) + '-' + d.slice(5) : d; }
function fmtAddress(c) {
  if (!c) return '';
  const line1 = [c.street, c.number, c.comp].filter(Boolean).join(', ');
  const cityUf = [c.city, c.uf].filter(Boolean).join('/');
  const cep = c.cep ? 'CEP ' + fmtCep(c.cep) : '';
  return [line1, c.bairro, cityUf, cep].filter(Boolean).join(' – ');
}

// Clientes = fiados agrupados pelo nome (sem acento/maiúscula). O dado mais novo vence.
// ---------- Clientes: cadastro próprio (chave = nome normalizado) ----------
let CLIENTS_KEY = null, clientes = [];
const CLIENT_FIELDS = ['whats', 'cpf', 'age', 'street', 'number', 'comp', 'bairro', 'city', 'uf', 'cep'];
function sanitizeClient(c) {
  if (!c || typeof c !== 'object') return null;
  const name = clean(c.name, 80);
  if (!name) return null;
  const out = { key: norm(name), name, createdAt: String(c.createdAt || '') };
  CLIENT_FIELDS.forEach(f => {
    if (f === 'cep') out[f] = digits(c[f]).slice(0, 8);
    else if (f === 'uf') out[f] = clean(c[f], 2).toUpperCase();
    else out[f] = clean(c[f], { whats: 15, cpf: 14, age: 3, number: 10, street: 120 }[f] || 60);
  });
  return out;
}
function loadClients() {
  if (!CLIENTS_KEY) return [];
  const raw = Store.read(CLIENTS_KEY, null);
  const list = Array.isArray(raw) ? raw.map(sanitizeClient).filter(Boolean) : [];
  // migração: clientes que só existiam dentro dos fiados ganham cadastro com os dados já salvos
  const have = new Set(list.map(c => c.key));
  fiados.forEach(r => {                       // fiados vão do mais novo ao mais antigo
    const k = norm(r.store);
    if (have.has(k)) return;
    have.add(k);
    const c = { key: k, name: r.store, createdAt: r.date || '' };
    CLIENT_FIELDS.forEach(f => { c[f] = r[f] || ''; });
    list.push(sanitizeClient(c));
  });
  if (list.length !== (Array.isArray(raw) ? raw.length : 0)) Store.write(CLIENTS_KEY, list);
  return list;
}
function saveClients() { if (CLIENTS_KEY) Store.write(CLIENTS_KEY, clientes); }
function clientByName(name) { const k = norm(name); return clientes.find(c => c.key === k) || null; }

// Lista de clientes com totais calculados a partir dos fiados
function clientsList() {
  return clientes.map(c => {
    const out = { ...c, owed: 0, n: 0, due: '', tone: 'paid', last: '', ids: [] };
    fiados.filter(r => norm(r.store) === c.key).forEach(r => {
      if (r.date > out.last) out.last = r.date;
      if (!isPaid(r)) {
        out.owed = round2(out.owed + remaining(r)); out.n++; out.ids.push(r.id);
        const tone = effStatus(r);
        if (STATUS[tone].rank > STATUS[out.tone].rank) out.tone = tone;
        if (r.due && (!out.due || r.due < out.due)) out.due = r.due;
      }
    });
    return out;
  });
}

