// Tema chiaro/scuro. Non è un modulo: deve agire prima che la pagina venga disegnata, per evitare lampi di colore.
globalThis.Theme = (function () {
  var KEY = 'tema', root = document.documentElement;
  var read = function () { try { return localStorage.getItem(KEY) || 'auto'; } catch (e) { return 'auto'; } };
  var apply = function (v) { if (v === 'auto') delete root.dataset.theme; else root.dataset.theme = v; };
  apply(read());
  return {
    options: [['auto', 'Automatico'], ['light', 'Chiaro'], ['dark', 'Scuro']],
    get: read,
    set: function (v) {
      apply(v);
      try { if (v === 'auto') localStorage.removeItem(KEY); else localStorage.setItem(KEY, v); } catch (e) { /* vale fino alla chiusura */ }
    },
  };
})();
