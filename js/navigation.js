// Acerto: script principal
// ============================================================
// NAVEGAÇÃO
// ============================================================
let currentPageId = null, prevPageId = null;
// Volta para a tela de onde o usuário veio (ou para o início)
function goBack() {
  goToPage(prevPageId && prevPageId !== currentPageId ? prevPageId : 'home');
}

function goToPage(pageId) {
  if (currentPageId !== pageId) { prevPageId = currentPageId; currentPageId = pageId; }
  if (currentUser && PAGES_OK.includes(pageId)) savePrefs({ lastPage: pageId });
  document.querySelectorAll('.page').forEach(p => p.classList.remove('active'));
  const target = document.getElementById('page-' + pageId);
  if (target) {
    target.classList.add('active');
    document.getElementById('main-content').scrollTop = 0;
  }
  // atualiza nav items
  document.querySelectorAll('.nav-item[data-page]').forEach(item => {
    item.classList.toggle('active', item.dataset.page === pageId);
  });
  // fecha sidebar no mobile
  if (window.innerWidth <= 768) closeSidebar();
  // callbacks por página
  if (typeof beforeShow === 'function') beforeShow(pageId);
  refreshAll();
}

// Event delegation para nav items
document.querySelectorAll('.nav-item[data-page]').forEach(item => {
  item.addEventListener('click', () => goToPage(item.dataset.page));
  item.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); goToPage(item.dataset.page); }});
});

function toggleSubmenu(id, el) {
  const sub = document.getElementById(id);
  const isOpen = sub.classList.toggle('open');
  el.classList.toggle('open', isOpen);
  el.setAttribute('aria-expanded', isOpen);
}

// ============================================================
// HAMBURGER / SIDEBAR MOBILE
// ============================================================
const hamburger = document.getElementById('hamburger');
const sidebar   = document.getElementById('sidebar');
const overlay   = document.getElementById('sidebar-overlay');

hamburger.addEventListener('click', () => {
  const open = sidebar.classList.toggle('open');
  overlay.classList.toggle('open', open);
  hamburger.setAttribute('aria-expanded', open);
});
overlay.addEventListener('click', closeSidebar);

function closeSidebar() {
  sidebar.classList.remove('open');
  overlay.classList.remove('open');
  hamburger.setAttribute('aria-expanded', false);
}

