// ============================================================
// TELAS: todas são desenhadas a partir do mesmo estado (fiados e clientes).
// ============================================================
let currentFilter = 'all';   // Histórico: all | compra | pagamento

// Movimentações = compras fiadas + pagamentos recebidos, do mais recente para o mais antigo
function movements() {
  const list = [];
  fiados.forEach(r => {
    list.push({ tipo: 'compra', date: r.date, client: r.store, desc: r.desc, value: r.value, fiado: r, key: 'c' + r.id });
    r.payments.forEach((p, i) => list.push({ tipo: 'pagamento', date: p.date, client: r.store, desc: r.desc, value: p.value, fiado: r, key: 'p' + r.id + '-' + i }));
  });
  return list.sort((a, b) => (b.date || '').localeCompare(a.date || '') || (a.tipo === 'pagamento' ? -1 : 1));
}
const tipoBadge = t => t === 'pagamento' ? '<span class="badge badge-ok">Pagamento</span>' : '<span class="badge badge-pending">Compra</span>';

// Visão Geral: três números principais
function renderStats() {
  setText('cx-total', brl(fiados.reduce((t, r) => t + paidOf(r), 0)));   // dinheiro que já entrou
  setText('st-total', brl(totalOpen()));                                   // soma dos fiados em aberto
  setText('st-count', openList().length);                                  // compras ainda não quitadas
}

// Visão Geral: próximos vencimentos (5)
function renderUpcoming() {
  const tbody = document.getElementById('up-body');
  if (!tbody) return;
  const rows = openList().filter(r => r.due).sort((a, b) => a.due.localeCompare(b.due)).slice(0, 5);
  tbody.innerHTML = rows.length ? rows.map(r => `
    <tr><td>${escHtml(r.store)}</td><td>${escHtml(r.desc)}</td><td>${fmtDate(r.due)}</td>
    <td>${brl(remaining(r))}</td><td>${statusBadge(effStatus(r), r.due)}</td></tr>`).join('')
    : emptyRow(5, 'Nenhum vencimento próximo.');
}

// Visão Geral: últimos registros (compras e pagamentos)
function renderRecent() {
  const tbody = document.getElementById('recent-body');
  if (!tbody) return;
  const rows = movements().slice(0, 6);
  tbody.innerHTML = rows.length ? rows.map(m => `
    <tr${m.tipo === 'compra' && m.fiado.id === lastAddedId ? ' class="row-new"' : ''}>
      <td>${fmtDate(m.date)}</td><td>${tipoBadge(m.tipo)}</td><td>${escHtml(m.client)}</td>
      <td>${escHtml(m.desc)}</td><td>${brl(m.value)}</td></tr>`).join('')
    : emptyRow(5, 'Nenhum registro ainda. Cadastre um cliente e registre um fiado.');
  lastAddedId = null;
}

// Histórico de compras e pagamentos, com busca e filtro por tipo
function setFilter(btn, filter) {
  currentFilter = filter;
  document.querySelectorAll('#page-history .filter-btn').forEach(b => { b.classList.remove('active'); b.setAttribute('aria-pressed', 'false'); });
  btn.classList.add('active'); btn.setAttribute('aria-pressed', 'true');
  renderHistory();
}
function filterTable() { renderHistory(); }
function renderHistory() {
  const tbody = document.getElementById('hist-body');
  if (!tbody) return;
  const q = norm(document.getElementById('search-hist')?.value);
  const rows = movements().filter(m =>
    (currentFilter === 'all' || m.tipo === currentFilter) &&
    (!q || norm(m.desc).includes(q) || norm(m.client).includes(q)));
  tbody.innerHTML = rows.length ? rows.map(m => {
    const situacao = m.tipo === 'pagamento' ? '<span class="badge badge-ok">Recebido</span>'
      : fiadoStatusCell(m.fiado, true) + (paidOf(m.fiado) > 0 && !isPaid(m.fiado) ? `<span class="cell-sub">Falta ${brl(remaining(m.fiado))}</span>` : '');
    return `<tr${m.tipo === 'compra' && m.fiado.id === highlightId ? ' class="row-new"' : ''}>
      <td>${fmtDate(m.date)}</td><td>${tipoBadge(m.tipo)}</td><td>${escHtml(m.client)}</td>
      <td>${escHtml(m.desc)}</td><td>${brl(m.value)}</td><td>${situacao}</td></tr>`;
  }).join('') : emptyRow(6, 'Nenhum registro encontrado.');
  highlightId = null;
}

// Próximos vencimentos (agenda)
function renderNext() {
  const open = openList().filter(r => r.due).sort((a, b) => a.due.localeCompare(b.due));
  document.getElementById('np-cards').innerHTML = open.slice(0, 3).map(r => {
    const n = dayDiff(r.due);
    const cls = n <= 2 ? 'danger' : n <= 7 ? 'warning' : 'success';
    const label = n < 0 ? `Venceu ${relDay(n)}` : n === 0 ? 'Vence hoje' : `Vence ${relDay(n)}`;
    return `<div class="card ${cls}"><div class="card-label">${label}</div><div class="card-value">${brl(remaining(r))}</div><div class="card-sub">${escHtml(r.store)}</div></div>`;
  }).join('');
  document.getElementById('np-body').innerHTML = open.length ? open.map(r => `
    <tr><td>${escHtml(r.desc)}</td><td>${escHtml(r.store)}</td><td>${fmtDate(r.due)}</td><td>${brl(remaining(r))}</td><td>${statusBadge(effStatus(r))}</td></tr>`).join('')
    : emptyRow(5, 'Nenhum vencimento chegando. Registre um fiado com data de vencimento.');
}

// Valores a Receber: quem está devendo
function renderReceivables() {
  const tbody = document.getElementById('rec-body');
  if (!tbody) return;
  const list = clientsList().filter(c => c.owed > 0).sort((a, b) => b.owed - a.owed);
  tbody.innerHTML = list.length ? list.map(c => `
    <tr><td>${escHtml(c.name)}</td><td>${fmtDate(c.last)}</td><td>${c.n}</td><td><strong>${brl(c.owed)}</strong></td>
    <td>${statusBadge(c.tone, c.due)}</td></tr>`).join('') : emptyRow(5, 'Ninguém está devendo. Tudo recebido!');
}

// Lista de clientes (com ações: extrato, receber e WhatsApp)
function renderClients() {
  const tbody = document.getElementById('clients-body');
  if (!tbody) return;
  const all = clientsList().sort((a, b) => b.owed - a.owed || a.name.localeCompare(b.name));
  const list = clientFilter === 'open' ? all.filter(c => c.owed > 0) : all;
  tbody.innerHTML = list.length ? list.map(c => {
    const stBadge = c.owed <= 0 ? statusBadge('paid') : statusBadge(c.tone, c.due);
    const wa = c.owed > 0 ? (waLink(c.whats, c.name, c.owed, c.due, c.n) || '<small style="color:var(--text-muted)">Sem WhatsApp</small>') : '';
    const pay = c.owed > 0 ? `<button class="btn btn-success btn-sm" data-client="${escHtml(c.key)}" onclick="payClient(this.dataset.client)"><i class="ic ic-money" aria-hidden="true"></i> Receber</button>` : '';
    const ext = `<button class="btn btn-outline btn-sm" data-client="${escHtml(c.key)}" onclick="openStatement(this.dataset.client)"><i class="ic ic-memo" aria-hidden="true"></i> Extrato</button>`;
    return `<tr>
      <td>${escHtml(c.name)}</td>
      <td>${c.whats ? `<a href="https://wa.me/55${digits(c.whats)}" target="_blank" rel="noopener noreferrer" style="text-decoration:underline" title="Abrir conversa no WhatsApp">${escHtml(fmtPhone(c.whats))}</a>` : '—'}</td>
      <td>${fmtAddress(c) ? escHtml(fmtAddress(c)) : '—'}</td>
      <td>${brl(c.owed)}</td>
      <td><div class="status-cell">${stBadge}${wa}${pay}${ext}</div></td>
    </tr>`;
  }).join('') : emptyRow(5, clientFilter === 'open' ? 'Nenhum cliente com fiado em aberto.' : 'Nenhum cliente cadastrado ainda.');
  document.getElementById('clients-list').innerHTML = clientes.map(c => `<option value="${escHtml(c.name)}">`).join('');
}

function refreshAll() {
  renderStats(); renderUpcoming(); renderRecent(); renderHistory(); renderClients();
  renderReceivables(); renderNext();
  if (typeof renderOpenReport === 'function') renderOpenReport();   // extrato/fechamento abertos
}
