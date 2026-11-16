// ============================================================
// FORMULÁRIOS
// - Cadastrar Cliente: cria o cadastro do cliente (nome, WhatsApp, endereço).
// - Registrar Fiado: registra uma compra fiada de um cliente já cadastrado.
// ============================================================

// ---------- Máscaras do cadastro de cliente ----------
document.getElementById('c-whats').addEventListener('input', e => {
  const d = digits(e.target.value).slice(0, 11);
  e.target.value = d.replace(/^(\d{2})(\d)/, '($1) $2').replace(/(\d{5})(\d{1,4})$/, '$1-$2');
});
document.getElementById('c-cpf').addEventListener('input', e => {
  const d = digits(e.target.value).slice(0, 11);
  e.target.value = d.replace(/(\d{3})(\d)/, '$1.$2').replace(/(\d{3})(\d)/, '$1.$2').replace(/(\d{3})(\d{1,2})$/, '$1-$2');
});
document.getElementById('c-cep').addEventListener('input', e => { e.target.value = fmtCep(e.target.value); });
document.getElementById('c-uf').addEventListener('input', e => { e.target.value = e.target.value.replace(/[^a-zA-Z]/g, '').toUpperCase().slice(0, 2); });

let lastAddedId = null, lastSaveAt = 0, lastClientSaveAt = 0;
const CLIENT_IDS = ['c-name', 'c-whats', 'c-cpf', 'c-age', 'c-street', 'c-number', 'c-comp', 'c-bairro', 'c-city', 'c-uf', 'c-cep'];

function clearClientForm() {
  CLIENT_IDS.forEach(id => { document.getElementById(id).value = ''; });
}

function saveClient() {
  if (!currentUser) return;            // só com conta logada
  const v = (id, max) => clean(document.getElementById(id).value, max);
  const name = v('c-name', 80), whats = v('c-whats', 15), cpf = v('c-cpf', 14), age = v('c-age', 3);
  const street = v('c-street', 120), number = v('c-number', 10), comp = v('c-comp', 60);
  const bairro = v('c-bairro', 60), city = v('c-city', 60), uf = v('c-uf', 2).toUpperCase(), cep = digits(v('c-cep', 9)).slice(0, 8);
  const err = m => showToast(m, 'error');

  if (!name || !whats) return err('Preencha os campos obrigatórios (*)!');
  if (!/^[\p{L}\p{N} .'’-]{2,80}$/u.test(name)) return err('Nome inválido. Use letras, números e espaços (2 a 80 caracteres).');
  if (digits(whats).length < 10 || digits(whats).length > 11) return err('WhatsApp inválido. Use DDD + número.');
  if (cpf && !validCPF(cpf)) return err('CPF inválido.');
  if (age && !(/^\d{1,3}$/.test(age) && Number(age) <= 120)) return err('Idade inválida.');
  if (cep && cep.length !== 8) return err('CEP inválido. Use 8 números.');
  if (uf && !/^[A-Z]{2}$/.test(uf)) return err('UF inválida. Use 2 letras (ex: RJ).');
  if (clientByName(name)) return err('Já existe um cliente com esse nome.');
  if (Date.now() - lastClientSaveAt < 800) return;   // evita duplicar com clique duplo
  lastClientSaveAt = Date.now();

  clientes.push(sanitizeClient({ name, whats, cpf, age, street, number, comp, bairro, city, uf, cep, createdAt: todayISO() }));
  saveClients();
  clearClientForm();
  goToPage('clients');
  showToast('Cliente cadastrado com sucesso!', 'success');
}

// ---------- Registrar fiado ----------
const DRAFT_IDS = ['r-store', 'r-desc', 'r-value', 'r-date', 'r-due', 'r-obs'];
function draftKey() { return currentUser ? 'acerto_draft_u_' + currentUser.id : null; }
function saveFormDraft() {
  const key = draftKey();
  if (!key) return;                    // o rascunho só existe com conta logada
  const data = {};
  DRAFT_IDS.forEach(id => { const el = document.getElementById(id); if (el) data[id] = el.value; });
  Store.write(key, data);
}
function loadFormDraft() {
  const key = draftKey();
  const data = key ? Store.read(key, null) : null;
  if (!data || typeof data !== 'object') return;
  DRAFT_IDS.forEach(id => {
    const el = document.getElementById(id);
    if (el && data[id]) el.value = data[id];
  });
}
function clearFormDraft() {
  const key = draftKey();
  if (key) Store.remove(key);
}
function clearFormFields() {            // limpa os campos da tela (ao sair da conta)
  DRAFT_IDS.forEach(id => { const el = document.getElementById(id); if (el) el.value = ''; });
  CLIENT_IDS.forEach(id => { const el = document.getElementById(id); if (el) el.value = ''; });
}
DRAFT_IDS.forEach(id => {
  const el = document.getElementById(id);
  if (!el) return;
  el.addEventListener('input', saveFormDraft);
  el.addEventListener('change', saveFormDraft);
});

function clearForm() {
  DRAFT_IDS.forEach(id => { document.getElementById(id).value = ''; });
  document.getElementById('r-date').value = todayISO();
  clearFormDraft();
}

function saveReminder() {
  if (!currentUser) return;            // só com conta logada
  const store = clean(document.getElementById('r-store').value, 80);
  const desc = clean(document.getElementById('r-desc').value, 120), obs = clean(document.getElementById('r-obs').value, 300);
  const date = clean(document.getElementById('r-date').value, 10), due = clean(document.getElementById('r-due').value, 10);
  const value = round2(parseFloat(document.getElementById('r-value').value));
  const err = m => showToast(m, 'error');

  if (!store) return err('Escolha o cliente.');
  const client = clientByName(store);
  if (!client) return err('Cliente não cadastrado. Cadastre o cliente em "Cadastrar Cliente" primeiro.');
  if (!desc || isNaN(value) || !date) return err('Preencha os campos obrigatórios (*)!');
  if (desc.length < 2) return err('Descrição muito curta.');
  if (value <= 0 || value > 1e7) return err('Informe um valor válido, maior que zero.');
  if (!validISO(date) || (due && !validISO(due))) return err('Data inválida. Confira o ano.');
  if (due && due < date) return err('O vencimento não pode ser antes da data da compra.');
  if (Date.now() - lastSaveAt < 800) return;   // evita duplicar com clique duplo
  lastSaveAt = Date.now();

  const id = fiados.length ? Math.max(...fiados.map(r => r.id)) + 1 : 1;
  fiados.unshift({ id, desc, store: client.name, date, due, value, obs, payments: [] });
  saveFiados();
  lastAddedId = id;
  clearForm();
  goToPage('home');
  showToast('Fiado registrado com sucesso!', 'success');
}
