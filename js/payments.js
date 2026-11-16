// ============================================================
// PAGAMENTOS: parcial ou total ("dar baixa"). Abate dos fiados mais antigos primeiro.
// ============================================================
const modal = document.getElementById('pay-modal');
const payInput = document.getElementById('pay-value');
let payIds = [], payTotal = 0;

function openPay(ids, label) {
  const open = fiados.filter(r => ids.includes(r.id) && !isPaid(r));
  if (!open.length) return;
  payIds = open.map(r => r.id);
  payTotal = round2(open.reduce((s, r) => s + remaining(r), 0));
  document.getElementById('pay-info').innerHTML = `<strong>${escHtml(label)}</strong><br>Falta receber: <strong>${brl(payTotal)}</strong>`;
  payInput.value = ''; payInput.max = payTotal;
  modal.hidden = false; payInput.focus();
}
function closePay() { modal.hidden = true; }
function payFiado(id) { const r = fiados.find(x => x.id === id); if (r) openPay([id], `${r.store} — ${r.desc}`); }
function payClient(key) { const c = clientsList().find(x => x.key === key); if (c) openPay(c.ids, c.name); }

let payBusy = false;
function confirmPay(all) {
  if (payBusy) return;
  const v = all ? payTotal : round2(parseFloat(payInput.value));
  if (isNaN(v) || v <= 0) return showToast('Digite o valor recebido.', 'error');
  if (v > payTotal) return showToast(`O valor passa do que falta (${brl(payTotal)}).`, 'error');
  payBusy = true;
  let left = v;
  fiados.filter(r => payIds.includes(r.id) && !isPaid(r))
    .sort((a, b) => (a.due || a.date).localeCompare(b.due || b.date) || a.id - b.id)
    .forEach(r => {
      const pay = Math.min(left, remaining(r));
      if (pay > 0) { r.payments.push({ date: todayISO(), value: round2(pay) }); left = round2(left - pay); }
    });
  saveFiados(); closePay(); refreshAll();
  payBusy = false;
  showToast(v >= payTotal ? 'Fiado quitado! Baixa registrada.' : `Pagamento de ${brl(v)} registrado.`, 'success');
}
document.getElementById('pay-ok').addEventListener('click', () => confirmPay(false));
document.getElementById('pay-all').addEventListener('click', () => confirmPay(true));
document.getElementById('pay-cancel').addEventListener('click', closePay);
modal.addEventListener('click', e => { if (e.target === modal) closePay(); });
payInput.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); confirmPay(false); } });
document.addEventListener('keydown', e => { if (e.key === 'Escape' && !modal.hidden) closePay(); });


