// ============================================================
// EDITAR FIADO (descrição, valor, datas e observação)
// ============================================================
const editModal = document.getElementById('edit-modal');
let editId = null;

function openEdit(id) {
  const r = fiados.find(x => x.id === id);
  if (!r) return;
  editId = id;
  document.getElementById('edit-info').textContent = `${r.store}` + (paidOf(r) > 0 ? ` · já recebido: ${brl(paidOf(r))}` : '');
  document.getElementById('e-desc').value = r.desc;
  document.getElementById('e-value').value = r.value;
  document.getElementById('e-date').value = r.date;
  document.getElementById('e-due').value = r.due;
  document.getElementById('e-obs').value = r.obs;
  editModal.hidden = false;
  document.getElementById('e-due').focus();
}
function closeEdit() { editModal.hidden = true; editId = null; }

function saveEdit() {
  const r = fiados.find(x => x.id === editId);
  if (!r) return closeEdit();
  const val = (id, max) => clean(document.getElementById(id).value, max);
  const desc = val('e-desc', 120), date = val('e-date', 10), due = val('e-due', 10), obs = val('e-obs', 300);
  const value = round2(parseFloat(document.getElementById('e-value').value));
  if (desc.length < 2 || isNaN(value) || !date) return showToast('Preencha os campos obrigatórios (*)!', 'error');
  if (value <= 0 || value > 1e7) return showToast('Informe um valor válido, maior que zero.', 'error');
  if (value < paidOf(r)) return showToast(`O valor não pode ser menor que o já recebido (${brl(paidOf(r))}).`, 'error');
  if (!validISO(date) || (due && !validISO(due))) return showToast('Data inválida. Confira o ano.', 'error');
  if (due && due < date) return showToast('O vencimento não pode ser antes da data da compra.', 'error');
  Object.assign(r, { desc, value, date, due, obs });
  saveFiados(); closeEdit(); refreshAll();
  showToast('Fiado atualizado!', 'success');
}
document.getElementById('edit-ok').addEventListener('click', saveEdit);
document.getElementById('edit-cancel').addEventListener('click', closeEdit);
editModal.addEventListener('click', e => { if (e.target === editModal) closeEdit(); });
editModal.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.tagName === 'INPUT') { e.preventDefault(); saveEdit(); } });
document.addEventListener('keydown', e => { if (e.key === 'Escape' && !editModal.hidden) closeEdit(); });
