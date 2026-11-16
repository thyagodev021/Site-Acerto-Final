// ============================================================
// CARDS DA TELA INICIAL: atalhos para as telas correspondentes
// ============================================================
let clientFilter = 'all', keepClientFilter = false, highlightId = null;

function setClientFilter(f) {
  clientFilter = f;
  document.querySelectorAll('#page-clients .filter-btn').forEach(b => {
    const on = b.dataset.f === f;
    b.classList.toggle('active', on); b.setAttribute('aria-pressed', String(on));
  });
  renderClients();
}
// Ao abrir "Clientes" pelo menu, mostra todos; só mantém o filtro quando vem do card
function beforeShow(pageId) {
  if (pageId === 'clients' && !keepClientFilter) setClientFilter('all');
  keepClientFilter = false;
}


