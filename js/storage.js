// ============================================================
// ARMAZENAMENTO LOCAL (localStorage) + PREFERÊNCIAS POR CONTA
// Carregado logo após storage-fallback.js (antes dos demais scripts).
// ============================================================

// Leitura e gravação com JSON. Nunca lança erro para o restante do site.
const Store = {
  read(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      return raw === null ? fallback : JSON.parse(raw);
    } catch (e) { return fallback; }
  },
  write(key, value) {
    try { localStorage.setItem(key, JSON.stringify(value)); return true; }
    catch (e) { return false; }
  },
  remove(key) {
    try { localStorage.removeItem(key); } catch (e) {}
  },
};

// ---------- Preferências do usuário (uma chave por conta) ----------
const PREF_DEFAULTS = { lastPage: 'home' };
const PAGES_OK = ['home', 'profile', 'new-client', 'new-reminder', 'clients', 'next-payments',
                  'receivables', 'history', 'statement', 'closing', 'help'];

function prefsKey() {
  return (typeof currentUser !== 'undefined' && currentUser) ? 'acerto_prefs_u_' + currentUser.id : null;
}
function loadPrefs() {
  const k = prefsKey();
  if (!k) return { ...PREF_DEFAULTS };
  return { ...PREF_DEFAULTS, ...(Store.read(k, {}) || {}) };
}
function savePrefs(patch) {
  const k = prefsKey();
  if (!k) return;                       // sem conta logada, nada é salvo
  Store.write(k, { ...loadPrefs(), ...patch });
}
