// ============================================================
// CHECKOUT: assinatura dos planos BASIC, PLUS e PREMIUM.
//
// Estado atual: interface pronta, sem gateway conectado.
// - Nenhuma cobrança é criada enquanto CHECKOUT_CONFIG.endpoint for null.
// - Dados de cartão nunca são enviados ao servidor do Acerto nem guardados.
// - O plano só é liberado quando o BACKEND confirmar o pagamento (ver confirmPayment).
//
// Contrato esperado do backend (a implementar junto com o gateway):
//   POST {endpoint}            body: { plan, method, token? }   -> { id, status, pix?, boletoUrl? }
//   GET  {endpoint}/{id}       -> { status: 'pending' | 'approved' | 'declined' }
// O token do cartão deve vir do SDK do gateway (tokenização no navegador).
// ============================================================
const CHECKOUT_CONFIG = {
  endpoint: null,                                   // ex.: '/api/checkout' quando o backend existir
  methods: { pix: true, credit: true, debit: false, boleto: true },
  tokenizeCard: null,                               // função do SDK do gateway; obrigatória para cartão
};

const PLANS = {
  basic:   { name: 'BASIC',   price: 24.90, total: 24.90,  period: 'mês',   cycle: 'Cobrança mensal', note: 'Cobrado todo mês' },
  plus:    { name: 'PLUS',    price: 39.90, total: 39.90,  period: 'mês',   cycle: 'Cobrança mensal', note: 'Cobrado todo mês' },
  premium: { name: 'PREMIUM', price: 29.90, total: 358.80, period: 'ano',   cycle: 'Cobrança anual',  note: 'Cobrança anual de ' + brl(358.80) },
};

let coPlan = null;
let coBusy = false;

function coStatus(msg, kind = 'info') {
  const el = document.getElementById('co-status');
  el.className = 'co-status ' + kind;
  el.textContent = msg || '';
}
function coMethod() {
  const r = document.querySelector('input[name="co-method"]:checked');
  return r ? r.value : 'pix';
}

function coSelectMethod(method) {
  const radio = document.querySelector(`input[name="co-method"][value="${method}"]`);
  if (!radio || radio.disabled) return;
  radio.checked = true;
  const panel = method === 'boleto' ? 'boleto' : method === 'pix' ? 'pix' : 'card';
  document.querySelectorAll('.co-panel').forEach(p => { p.hidden = p.dataset.panel !== panel; });
  document.getElementById('co-card-title').textContent =
    method === 'debit' ? 'Dados do cartão de débito' : 'Dados do cartão de crédito';
  coStatus('');
}

function openCheckout(planId) {
  const plan = PLANS[planId];
  if (!plan) return;
  coPlan = planId;
  const card = document.querySelector(`.lp-plan[data-plan="${planId}"]`);

  document.getElementById('co-plan-tag').textContent = plan.name;
  document.getElementById('co-plan-name').textContent = plan.name;
  document.getElementById('co-plan-desc').textContent = card ? card.querySelector('p:not(.lp-price):not(.lp-billing)').textContent : '';
  document.getElementById('co-plan-ticks').innerHTML = card ? card.querySelector('.lp-ticks').innerHTML : '';
  document.getElementById('co-plan-price').textContent =
    planId === 'premium' ? brl(plan.price) + ' / mês' : brl(plan.price) + ' / ' + plan.period;
  document.getElementById('co-total').textContent = brl(plan.total);
  document.getElementById('co-total-note').textContent = plan.note;

  // métodos habilitados conforme a configuração do gateway
  const debitOpt = document.getElementById('co-debit-option');
  debitOpt.hidden = !CHECKOUT_CONFIG.methods.debit;
  document.querySelector('input[value="debit"]').disabled = !CHECKOUT_CONFIG.methods.debit;
  document.querySelector('input[value="pix"]').disabled = !CHECKOUT_CONFIG.methods.pix;
  document.querySelector('input[value="credit"]').disabled = !CHECKOUT_CONFIG.methods.credit;
  document.querySelector('input[value="boleto"]').disabled = !CHECKOUT_CONFIG.methods.boleto;
  coSelectMethod(['pix', 'credit', 'boleto'].find(m => CHECKOUT_CONFIG.methods[m]) || 'pix');

  coStatus('');
  showScreen('checkout');
  document.getElementById('screen-checkout').scrollTop = 0;
}

// ---------- Validação do cartão (só formato; nada é enviado ou guardado aqui) ----------
function coCardValid() {
  const num = document.getElementById('co-card-number');
  const name = document.getElementById('co-card-name');
  const exp = document.getElementById('co-card-exp');
  const cvv = document.getElementById('co-card-cvv');
  const digits = num.value.replace(/\D/g, '');
  const m = exp.value.match(/^(\d{2})\/(\d{2})$/);
  let ok = true;
  const mark = (el, good) => { el.classList.toggle('invalid', !good); if (!good) ok = false; };
  mark(num, digits.length >= 13 && digits.length <= 19);
  mark(name, name.value.trim().length >= 3);
  let expOk = false;
  if (m) {
    const mm = +m[1], yy = 2000 + +m[2], now = new Date();
    expOk = mm >= 1 && mm <= 12 && (yy > now.getFullYear() || (yy === now.getFullYear() && mm >= now.getMonth() + 1));
  }
  mark(exp, expOk);
  mark(cvv, /^\d{3,4}$/.test(cvv.value));
  return ok;
}

// Formatação leve dos campos do cartão
document.getElementById('co-card-number').addEventListener('input', e => {
  e.target.value = e.target.value.replace(/\D/g, '').slice(0, 19).replace(/(\d{4})(?=\d)/g, '$1 ');
});
document.getElementById('co-card-exp').addEventListener('input', e => {
  const d = e.target.value.replace(/\D/g, '').slice(0, 4);
  e.target.value = d.length > 2 ? d.slice(0, 2) + '/' + d.slice(2) : d;
});
document.getElementById('co-card-cvv').addEventListener('input', e => {
  e.target.value = e.target.value.replace(/\D/g, '').slice(0, 4);
});

// ---------- Finalizar ----------
async function coFinalize() {
  if (coBusy || !coPlan) return;
  const method = coMethod();
  const pay = document.getElementById('co-pay-btn');

  if (method === 'credit' || method === 'debit') {
    if (!coCardValid()) return coStatus('Confira os dados do cartão.', 'error');
  }
  if (!CHECKOUT_CONFIG.endpoint) {
    return coStatus('Os pagamentos ainda não estão ativos neste ambiente. Nenhuma cobrança foi criada e seu plano não foi alterado.', 'info');
  }
  if ((method === 'credit' || method === 'debit') && !CHECKOUT_CONFIG.tokenizeCard) {
    return coStatus('Pagamento com cartão depende da integração do gateway.', 'error');
  }

  coBusy = true; pay.disabled = true;
  try {
    const body = { plan: coPlan, method };
    if (method === 'credit' || method === 'debit') body.token = await CHECKOUT_CONFIG.tokenizeCard(); // só o token, nunca o número
    const res = await fetch(CHECKOUT_CONFIG.endpoint, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
    });
    if (!res.ok) throw new Error('falha ao criar cobrança');
    const charge = await res.json();
    if (charge.pix) coStatus('Pague com PIX para liberar o plano. Após o pagamento, a confirmação aparece aqui.', 'info');
    else if (charge.boletoUrl) coStatus('Boleto gerado. O plano é liberado após a compensação.', 'info');
    await confirmPayment(charge.id);
  } catch (e) {
    coStatus('Não foi possível concluir. Tente novamente em instantes.', 'error');
  } finally {
    coBusy = false; pay.disabled = false;
  }
}

// Só mostra sucesso quando o backend confirma. O plano é liberado no servidor, não aqui.
async function confirmPayment(chargeId) {
  for (let i = 0; i < 60; i++) {
    const res = await fetch(`${CHECKOUT_CONFIG.endpoint}/${encodeURIComponent(chargeId)}`);
    const { status } = await res.json();
    if (status === 'approved') return coStatus('Pagamento confirmado. Seu plano ' + PLANS[coPlan].name + ' está ativo.', 'success');
    if (status === 'declined') return coStatus('Pagamento não aprovado. Tente outro método.', 'error');
    await new Promise(r => setTimeout(r, 3000));
  }
  coStatus('Ainda aguardando a confirmação do pagamento. Você será avisado quando for aprovado.', 'info');
}

// ---------- Ligações ----------
document.querySelectorAll('[data-plan]').forEach(b => b.addEventListener('click', () => openCheckout(b.dataset.plan)));
document.querySelectorAll('input[name="co-method"]').forEach(r => r.addEventListener('change', () => coSelectMethod(r.value)));
document.getElementById('co-pay-btn').addEventListener('click', coFinalize);
document.getElementById('co-back').addEventListener('click', () => {
  showScreen('landing');
  setTimeout(() => { const t = document.getElementById('lp-planos'); if (t) t.scrollIntoView({ block: 'start' }); }, 0);
});
