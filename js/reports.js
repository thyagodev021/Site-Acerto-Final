// ============================================================
// RELATÓRIOS: extrato do cliente e fechamento mensal.
// Usam somente os dados salvos (fiados, pagamentos e clientes).
// Regras:
//  - Compra fiada NÃO é dinheiro recebido.
//  - Pagamento é o que entrou no caixa.
//  - Saldo devedor = valor das compras menos os pagamentos já recebidos.
// ============================================================
const MESES_LONGOS = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'];
let stmt = null;         // último extrato gerado: { client, from, to, rows, totals }
let closing = null;      // último fechamento: { year, month, data }

const inPeriod = (d, from, to) => (!from || d >= from) && (!to || d <= to);
const ym = (y, m) => `${y}-${String(m).padStart(2, '0')}`;
const lastDay = (y, m) => String(new Date(y, m, 0).getDate()).padStart(2, '0');
const phone55 = w => { const d = digits(w); if (d.length < 10) return ''; return d.length > 11 && d.startsWith('55') ? d : '55' + d; };

// ---------- Extrato do cliente ----------
function statementData(key, from, to) {
  const client = clientes.find(c => c.key === key);
  if (!client) return null;
  const mine = fiados.filter(r => norm(r.store) === key).sort((a, b) => a.date.localeCompare(b.date) || a.id - b.id);
  const rows = [];
  mine.forEach(r => {
    if (inPeriod(r.date, from, to)) rows.push({ tipo: 'Compra', date: r.date, desc: r.desc, valor: r.value,
      situacao: isPaid(r) ? 'Quitada' : `Falta ${brl(remaining(r))}` });
    r.payments.forEach(p => { if (inPeriod(p.date, from, to)) rows.push({ tipo: 'Pagamento', date: p.date, desc: r.desc, valor: p.value, situacao: 'Recebido' }); });
  });
  rows.sort((a, b) => a.date.localeCompare(b.date) || (a.tipo === 'Compra' ? -1 : 1));
  const compras = round2(rows.filter(x => x.tipo === 'Compra').reduce((s, x) => s + x.valor, 0));
  const pagos = round2(rows.filter(x => x.tipo === 'Pagamento').reduce((s, x) => s + x.valor, 0));
  const saldo = round2(mine.reduce((s, r) => s + remaining(r), 0));           // saldo atual, sem filtro de período
  const abertas = mine.filter(r => !isPaid(r)).length;
  return { client, from, to, rows, totals: { compras, pagos, saldo, abertas } };
}
function periodLabel(from, to) {
  if (!from && !to) return 'Todo o período';
  return `${from ? fmtDate(from) : 'início'} a ${to ? fmtDate(to) : 'hoje'}`;
}

function openStatement(key) {
  const c = clientes.find(x => x.key === key);
  if (!c) return;
  document.getElementById('ex-client').value = c.name;
  goToPage('statement');
  generateStatement();
}
function generateStatement() {
  const name = clean(document.getElementById('ex-client').value, 80);
  const from = document.getElementById('ex-from').value, to = document.getElementById('ex-to').value;
  const err = m => showToast(m, 'error');
  const c = clientByName(name);
  if (!c) { stmt = null; document.getElementById('ex-out').hidden = true; return err('Escolha um cliente cadastrado.'); }
  if (from && !validISO(from) || to && !validISO(to)) return err('Data inválida.');
  if (from && to && from > to) return err('A data inicial não pode ser depois da final.');
  stmt = statementData(c.key, from, to);
  renderStatement();
}
function renderStatement() {
  const out = document.getElementById('ex-out');
  if (!stmt) { out.hidden = true; return; }
  const { client, rows, totals, from, to } = stmt;
  const endereco = fmtAddress(client);
  document.getElementById('ex-head').innerHTML = `
    <div class="rep-title">${escHtml(client.name)}</div>
    <div class="rep-meta">${client.whats ? 'WhatsApp: ' + escHtml(fmtPhone(client.whats)) + ' · ' : ''}${endereco ? escHtml(endereco) : 'Endereço não informado'}</div>
    <div class="rep-meta">Período: ${escHtml(periodLabel(from, to))}</div>`;
  document.getElementById('ex-totals').innerHTML = `
    <div class="rep-box"><span>Compras no período</span><b>${brl(totals.compras)}</b></div>
    <div class="rep-box"><span>Pagamentos no período</span><b class="pos">${brl(totals.pagos)}</b></div>
    <div class="rep-box"><span>Saldo devedor atualizado</span><b class="${totals.saldo > 0 ? 'neg' : 'pos'}">${brl(totals.saldo)}</b></div>
    <div class="rep-box"><span>Compras em aberto</span><b>${totals.abertas}</b></div>`;
  document.getElementById('ex-body').innerHTML = rows.length ? rows.map(x => `
    <tr><td>${fmtDate(x.date)}</td><td>${x.tipo === 'Pagamento' ? '<span class="badge badge-ok">Pagamento</span>' : '<span class="badge badge-pending">Compra</span>'}</td>
    <td>${escHtml(x.desc)}</td><td>${brl(x.valor)}</td><td>${escHtml(x.situacao)}</td></tr>`).join('')
    : emptyRow(5, 'Nenhuma compra ou pagamento neste período.');
  out.hidden = false;
}
function statementPdf() {
  if (!stmt) return null;
  const { client, rows, totals, from, to } = stmt;
  return buildPdf({ title: 'Extrato de cliente - ' + client.name, blocks: [
    { type: 'title', text: 'Extrato de cliente', sub: 'Acerto · controle de fiados' },
    { type: 'kv', items: [
      ['Cliente', client.name],
      ['WhatsApp', client.whats ? fmtPhone(client.whats) : '—'],
      ['Endereço', fmtAddress(client) || '—'],
      ['Período', periodLabel(from, to)],
      ['Gerado em', fmtDate(todayISO())] ] },
    { type: 'h', text: 'Movimentações' },
    { type: 'table', head: ['Data', 'Tipo', 'Descrição', 'Valor', 'Situação'], widths: [14, 14, 34, 16, 22],
      rows: rows.map(x => [fmtDate(x.date), x.tipo, x.desc, brl(x.valor), x.situacao]), empty: 'Nenhuma movimentação no período.' },
    { type: 'h', text: 'Resumo' },
    { type: 'kv', items: [
      ['Compras no período', brl(totals.compras)],
      ['Pagamentos no período', brl(totals.pagos)],
      ['Saldo devedor atualizado', brl(totals.saldo)],
      ['Compras em aberto', String(totals.abertas)] ] },
  ] });
}
function statementXlsx() {
  if (!stmt) return null;
  const { client, rows, totals, from, to } = stmt;
  const data = [
    ['Extrato de cliente', ''], ['Cliente', client.name], ['WhatsApp', client.whats || ''], ['Endereço', fmtAddress(client) || ''],
    ['Período', periodLabel(from, to)], ['Gerado em', fmtDate(todayISO())], [],
    ['Data', 'Tipo', 'Descrição', 'Valor (R$)', 'Situação'],
    ...rows.map(x => [fmtDate(x.date), x.tipo, x.desc, x.valor, x.situacao]),
    [], ['Resumo', ''],
    ['Compras no período (R$)', totals.compras], ['Pagamentos no período (R$)', totals.pagos],
    ['Saldo devedor atualizado (R$)', totals.saldo], ['Compras em aberto', totals.abertas],
  ];
  return buildXlsx([{ name: 'Extrato', rows: data, widths: [14, 14, 34, 16, 22] }]);
}
function statementFileName(ext) {
  const safe = stmt.client.name.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^\w]+/g, '_').replace(/^_|_$/g, '');
  return `extrato_${safe || 'cliente'}_${todayISO()}.${ext}`;
}
function exportStatementPdf() { if (stmt) downloadBytes(statementPdf(), statementFileName('pdf'), PDF_MIME); }
function exportStatementXlsx() { if (stmt) downloadBytes(statementXlsx(), statementFileName('xlsx'), XLSX_MIME); }
async function shareStatementWhatsApp() {
  if (!stmt) return;
  const text = `Olá, ${stmt.client.name}! Segue o extrato da sua conta. Saldo devedor atual: ${brl(stmt.totals.saldo)}.`;
  await shareWhatsApp(statementPdf(), statementFileName('pdf'), text, phone55(stmt.client.whats));
}

// ---------- Fechamento mensal ----------
function closingData(year, month) {
  const mm = ym(year, month), end = `${mm}-${lastDay(year, month)}`;
  const compras = fiados.filter(r => r.date.slice(0, 7) === mm);
  const pagamentos = [];
  fiados.forEach(r => r.payments.forEach(p => { if (p.date.slice(0, 7) === mm) pagamentos.push({ data: p.date, cliente: r.store, valor: p.value }); }));
  // saldo no último dia do mês: compras até o fim do mês menos pagamentos até o fim do mês
  const devedores = {};
  let saldoFim = 0, abertasFim = 0;
  fiados.filter(r => r.date <= end).forEach(r => {
    const pago = round2(r.payments.filter(p => p.date <= end).reduce((s, p) => s + p.value, 0));
    const rem = Math.max(0, round2(r.value - pago));
    if (rem > 0) {
      saldoFim = round2(saldoFim + rem); abertasFim++;
      devedores[norm(r.store)] = devedores[norm(r.store)] || { cliente: r.store, valor: 0 };
      devedores[norm(r.store)].valor = round2(devedores[norm(r.store)].valor + rem);
    }
  });
  return {
    year, month, label: `${MESES_LONGOS[month - 1]} de ${year}`,
    compras: { qtd: compras.length, total: round2(compras.reduce((s, r) => s + r.value, 0)) },
    clientesComCompra: new Set(compras.map(r => norm(r.store))).size,
    pagamentos: { qtd: pagamentos.length, total: round2(pagamentos.reduce((s, p) => s + p.valor, 0)), lista: pagamentos.sort((a, b) => a.data.localeCompare(b.data)) },
    saldo: { total: saldoFim, abertas: abertasFim, devedores: Object.values(devedores).sort((a, b) => b.valor - a.valor) },
  };
}
function fillClosingSelectors() {
  const sm = document.getElementById('cl-month'), sy = document.getElementById('cl-year');
  if (sm.options.length === 0) MESES_LONGOS.forEach((m, i) => sm.add(new Option(m, String(i + 1))));
  if (!sy.value) sy.value = String(new Date().getFullYear());
  if (!sm.value) sm.value = String(new Date().getMonth() + 1);
}
function renderClosing() {
  const year = parseInt(document.getElementById('cl-year').value, 10), month = parseInt(document.getElementById('cl-month').value, 10);
  const out = document.getElementById('cl-out');
  if (!year || year < 2000 || year > 2100 || !month) { closing = null; out.hidden = true; return; }
  closing = closingData(year, month);
  const d = closing;
  document.getElementById('cl-summary').innerHTML = `
    <div class="rep-box"><span>Compras registradas</span><b>${brl(d.compras.total)}</b><small>${d.compras.qtd} compra(s) de ${d.clientesComCompra} cliente(s)</small></div>
    <div class="rep-box"><span>Pagamentos recebidos</span><b class="pos">${brl(d.pagamentos.total)}</b><small>${d.pagamentos.qtd} pagamento(s)</small></div>
    <div class="rep-box"><span>Saldo devedor no fim do mês</span><b class="${d.saldo.total > 0 ? 'neg' : 'pos'}">${brl(d.saldo.total)}</b><small>${d.saldo.abertas} compra(s) em aberto</small></div>`;
  document.getElementById('cl-pay-body').innerHTML = d.pagamentos.lista.length ? d.pagamentos.lista.map(p =>
    `<tr><td>${fmtDate(p.data)}</td><td>${escHtml(p.cliente)}</td><td>${brl(p.valor)}</td></tr>`).join('')
    : emptyRow(3, 'Nenhum pagamento recebido neste mês.');
  document.getElementById('cl-debt-body').innerHTML = d.saldo.devedores.length ? d.saldo.devedores.map(x =>
    `<tr><td>${escHtml(x.cliente)}</td><td>${brl(x.valor)}</td></tr>`).join('')
    : emptyRow(2, 'Nenhuma dívida em aberto no fim deste mês.');
  out.hidden = false;
}
function closingPdf() {
  if (!closing) return null;
  const d = closing;
  return buildPdf({ title: 'Fechamento mensal - ' + d.label, blocks: [
    { type: 'title', text: 'Fechamento mensal', sub: `${d.label} · Acerto` },
    { type: 'h', text: 'Resumo' },
    { type: 'kv', items: [
      ['Compras registradas', `${brl(d.compras.total)} (${d.compras.qtd} compra(s))`],
      ['Clientes que compraram', String(d.clientesComCompra)],
      ['Pagamentos recebidos', `${brl(d.pagamentos.total)} (${d.pagamentos.qtd} pagamento(s))`],
      ['Saldo devedor no fim do mês', `${brl(d.saldo.total)} (${d.saldo.abertas} compra(s) em aberto)`] ] },
    { type: 'h', text: 'Entradas: pagamentos recebidos' },
    { type: 'table', head: ['Data', 'Cliente', 'Valor'], widths: [18, 56, 26], rows: d.pagamentos.lista.map(p => [fmtDate(p.data), p.cliente, brl(p.valor)]), empty: 'Nenhum pagamento recebido neste mês.' },
    { type: 'h', text: 'Dívidas em aberto no fim do mês' },
    { type: 'table', head: ['Cliente', 'Valor'], widths: [70, 30], rows: d.saldo.devedores.map(x => [x.cliente, brl(x.valor)]), empty: 'Nenhuma dívida em aberto.' },
    { type: 'p', text: 'Compras fiadas não são contadas como dinheiro recebido. Os pagamentos recebidos são as entradas do caixa.' },
  ] });
}
function closingXlsx() {
  if (!closing) return null;
  const d = closing;
  const resumo = [['Fechamento mensal', d.label], [],
    ['Compras registradas (R$)', d.compras.total], ['Quantidade de compras', d.compras.qtd], ['Clientes que compraram', d.clientesComCompra],
    ['Pagamentos recebidos (R$)', d.pagamentos.total], ['Quantidade de pagamentos', d.pagamentos.qtd],
    ['Saldo devedor no fim do mês (R$)', d.saldo.total], ['Compras em aberto no fim do mês', d.saldo.abertas]];
  const entradas = [['Data', 'Cliente', 'Valor (R$)'], ...d.pagamentos.lista.map(p => [fmtDate(p.data), p.cliente, p.valor])];
  const dividas = [['Cliente', 'Valor em aberto (R$)'], ...d.saldo.devedores.map(x => [x.cliente, x.valor])];
  return buildXlsx([
    { name: 'Resumo', rows: resumo, widths: [36, 20] },
    { name: 'Entradas', rows: entradas, widths: [14, 34, 16] },
    { name: 'Dividas em aberto', rows: dividas, widths: [34, 22] },
  ]);
}
function closingFileName(ext) { return `fechamento_${closing.year}-${String(closing.month).padStart(2, '0')}.${ext}`; }
function exportClosingPdf() { if (closing) downloadBytes(closingPdf(), closingFileName('pdf'), PDF_MIME); }
function exportClosingXlsx() { if (closing) downloadBytes(closingXlsx(), closingFileName('xlsx'), XLSX_MIME); }

// ---------- Atualização automática quando os dados mudam ----------
function renderOpenReport() {
  if (document.body.dataset.screen !== 'app') return;
  const page = document.querySelector('.page.active');
  if (!page) return;
  if (page.id === 'page-statement' && stmt) { stmt = statementData(stmt.client.key, stmt.from, stmt.to); renderStatement(); }
  if (page.id === 'page-closing' && closing) renderClosing();
}

// Ao abrir a tela de fechamento, preenche mês e ano atuais
const reportsPrevBeforeShow = beforeShow;
beforeShow = function (pageId) {
  if (pageId === 'closing') { fillClosingSelectors(); renderClosing(); }
  reportsPrevBeforeShow(pageId);
};
