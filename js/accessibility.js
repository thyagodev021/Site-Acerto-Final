// ============================================================
// ACESSIBILIDADE: aumentar, diminuir e tamanho padrão.
// Disponível em todas as telas (landing, login, cadastro, checkout e painel).
// A escolha é salva neste navegador e vale para todas as contas.
// ============================================================
const ACCESS_KEY = 'acerto_access';
const ZOOM_LEVELS = [80, 90, 100, 110, 125, 150];   // porcentagens
const ZOOM_DEFAULT_INDEX = 2;                        // 100%

let access = Object.assign({ zoom: 100, theme: 'light' }, Store.read(ACCESS_KEY, {}) || {});

// Botão único: ao clicar, abre um menu pequeno com as opções.
function accessBarHTML(kind) {
  const cls = kind === 'float' ? 'a11y-bar a11y-menu a11y-float' : 'a11y-bar a11y-menu';
  return `<div class="${cls}">
    <button type="button" class="a11y-trigger" data-a11y="toggle" aria-haspopup="true" aria-expanded="false" title="Acessibilidade" aria-label="Acessibilidade">
      <i class="ic ic-accessibility" aria-hidden="true"></i></button>
    <div class="a11y-panel" role="menu" hidden>
      <div class="a11y-head">Tamanho do texto <span class="a11y-pct" data-a11y="pct" aria-live="polite">100%</span></div>
      <button type="button" role="menuitem" data-a11y="in"><i class="ic ic-zoom-in" aria-hidden="true"></i> Aumentar</button>
      <button type="button" role="menuitem" data-a11y="out"><i class="ic ic-zoom-out" aria-hidden="true"></i> Diminuir</button>
      <button type="button" role="menuitem" data-a11y="reset"><i class="ic ic-rotate-ccw" aria-hidden="true"></i> Tamanho padrão</button>
      <button type="button" role="menuitem" data-a11y="theme" aria-pressed="false"><i class="ic ic-moon" aria-hidden="true"></i> <span data-a11y="theme-label">Cores: tema escuro</span></button>
    </div>
  </div>`;
}
document.querySelectorAll('[data-a11y-slot]').forEach(slot => {
  slot.innerHTML = accessBarHTML(slot.dataset.a11ySlot);
});

function applyAccess() {
  const idx = ZOOM_LEVELS.indexOf(access.zoom);
  document.body.style.zoom = String(access.zoom / 100);
  setThemeAttr(access.theme);
  document.querySelectorAll('.a11y-bar').forEach(bar => {
    bar.querySelector('[data-a11y="pct"]').textContent = access.zoom + '%';
    bar.querySelector('[data-a11y="out"]').disabled = idx <= 0;
    bar.querySelector('[data-a11y="in"]').disabled = idx >= ZOOM_LEVELS.length - 1;
    const r = bar.querySelector('[data-a11y="reset"]');
    r.disabled = access.zoom === 100;
  });
}
function accessSave() { Store.write(ACCESS_KEY, access); }

// Tema claro ou escuro: vale para o aparelho inteiro (todas as telas e contas).
function setThemeAttr(theme) {
  if (theme === 'dark') document.body.dataset.theme = 'dark';
  else delete document.body.dataset.theme;
  document.querySelectorAll('.a11y-bar').forEach(bar => {
    const t = bar.querySelector('[data-a11y="theme"]');
    if (!t) return;
    const dark = theme === 'dark';
    t.setAttribute('aria-pressed', String(dark));
    t.querySelector('[data-a11y="theme-label"]').textContent = dark ? 'Cores: tema claro' : 'Cores: tema escuro';
  });
  const sel = document.getElementById('pref-theme');
  if (sel) sel.value = theme === 'dark' ? 'dark' : 'light';
}
function setTheme(theme) { access.theme = theme === 'dark' ? 'dark' : 'light'; accessSave(); applyAccess(); }
function toggleTheme() { setTheme(access.theme === 'dark' ? 'light' : 'dark'); }
function changeZoom(step) {
  const i = ZOOM_LEVELS.indexOf(access.zoom);
  const base = i < 0 ? ZOOM_DEFAULT_INDEX : i;
  const next = Math.min(ZOOM_LEVELS.length - 1, Math.max(0, base + step));
  access.zoom = ZOOM_LEVELS[next];
  accessSave(); applyAccess();
}
function resetZoom() { access.zoom = 100; accessSave(); applyAccess(); }

function setMenu(menu, open) {
  const panel = menu.querySelector('.a11y-panel');
  const trigger = menu.querySelector('.a11y-trigger');
  panel.hidden = !open;
  trigger.setAttribute('aria-expanded', String(open));
}
document.addEventListener('click', e => {
  const b = e.target.closest('[data-a11y]');
  const menu = e.target.closest('.a11y-menu');
  // clicar fora de um menu aberto fecha todos
  if (!menu) document.querySelectorAll('.a11y-menu').forEach(m => setMenu(m, false));
  if (!b || b.disabled) return;
  const a = b.dataset.a11y;
  if (a === 'toggle') {
    const open = menu.querySelector('.a11y-panel').hidden;
    document.querySelectorAll('.a11y-menu').forEach(m => setMenu(m, false));
    setMenu(menu, open);
    return;
  }
  if (a === 'in') changeZoom(1);
  else if (a === 'out') changeZoom(-1);
  else if (a === 'reset') resetZoom();
  else if (a === 'theme') toggleTheme();
});

applyAccess();
document.addEventListener('keydown', e => {
  if (e.key === 'Escape') document.querySelectorAll('.a11y-menu').forEach(m => setMenu(m, false));
});
