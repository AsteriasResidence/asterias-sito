/* Asterias – banner e preferenze cookie
 *
 * RICORDA_GIORNI decide quando il banner ricompare:
 *   0   = a ogni nuova visita (la scelta vale finché la scheda o il browser restano aperti)
 *   180 = la scelta viene ricordata per 6 mesi, come indicano le linee guida del Garante
 *
 * Per aggiungere in futuro statistiche o marketing (es. Google Analytics, Meta Pixel)
 * scrivere lo script così: <script type="text/plain" data-cookie-category="statistiche" src="..."></script>
 * Parte solo se il visitatore ha dato il consenso a quella categoria.
 */
(function () {
  var RICORDA_GIORNI = 0;
  var KEY = 'asterias_cookie_consent';
  var VERSIONE = 1;
  var CATEGORIE = [
    { id: 'necessari', nome: 'Necessari', testo: 'Fanno funzionare il sito e ricordano la tua scelta sui cookie. Non richiedono consenso.', fisso: true },
    { id: 'statistiche', nome: 'Statistiche', testo: 'Ci aiuterebbero a capire, in forma aggregata, come viene usato il sito. Al momento non sono attivi.' },
    { id: 'marketing', nome: 'Marketing', testo: 'Servirebbero a mostrarti le nostre offerte su altri siti e sui social. Al momento non sono attivi.' }
  ];

  function memoria() {
    try { return RICORDA_GIORNI > 0 ? window.localStorage : window.sessionStorage; } catch (e) { return null; }
  }
  function leggi() {
    try {
      var m = memoria(); if (!m) return null;
      var v = JSON.parse(m.getItem(KEY));
      if (!v || v.v !== VERSIONE) return null;
      if (RICORDA_GIORNI > 0 && Date.now() - v.t > RICORDA_GIORNI * 864e5) return null;
      return v;
    } catch (e) { return null; }
  }
  function attiva(v) {
    var ss = document.querySelectorAll('script[type="text/plain"][data-cookie-category]');
    Array.prototype.forEach.call(ss, function (s) {
      if (!v[s.getAttribute('data-cookie-category')]) return;
      var n = document.createElement('script');
      Array.prototype.forEach.call(s.attributes, function (a) { if (a.name !== 'type' && a.name !== 'data-cookie-category') n.setAttribute(a.name, a.value); });
      if (!s.src) n.text = s.text;
      s.parentNode.replaceChild(n, s);
    });
  }
  function salva(scelte) {
    var v = { v: VERSIONE, t: Date.now(), statistiche: !!scelte.statistiche, marketing: !!scelte.marketing };
    try { var m = memoria(); if (m) m.setItem(KEY, JSON.stringify(v)); } catch (e) {}
    attiva(v);
    try { window.dispatchEvent(new CustomEvent('asterias:cookie', { detail: v })); } catch (e) {}
    chiudi();
  }

  var css = '' +
    '.ck{position:fixed;left:0;right:0;bottom:0;z-index:400;display:flex;justify-content:center;padding:0 16px 16px;pointer-events:none;font-family:"Jost",system-ui,sans-serif}' +
    '.ck[hidden]{display:none}' +
    '.ck-box{pointer-events:auto;position:relative;width:100%;max-width:680px;max-height:calc(100vh - 32px);overflow:auto;box-sizing:border-box;background:#FBF8F3;color:#0F2A3A;border-top:3px solid #9A4E36;box-shadow:0 18px 60px rgba(15,42,58,.28),0 2px 8px rgba(15,42,58,.12);padding:26px 30px 24px;transform:translateY(0);opacity:1;transition:transform .45s cubic-bezier(.2,.7,.2,1),opacity .45s}' +
    '.ck.ck-in .ck-box{transform:translateY(24px);opacity:0}' +
    '.ck-cap{margin:0 0 6px;font-size:11px;letter-spacing:.22em;text-transform:uppercase;font-weight:500;color:#9A4E36}' +
    '.ck-title{margin:0 40px 10px 0;font-family:"Cormorant Garamond",Georgia,serif;font-weight:400;font-size:30px;line-height:1.1;color:#0F2A3A}' +
    '.ck-text{margin:0;font-size:15px;line-height:1.6;color:#3E4A50}' +
    '.ck-text a,.ck-link{color:#9A4E36;text-decoration:underline;text-underline-offset:3px}' +
    '.ck-x{position:absolute;top:14px;right:14px;width:40px;height:40px;display:flex;align-items:center;justify-content:center;background:transparent;border:0;color:#0F2A3A;cursor:pointer;border-radius:50%}' +
    '.ck-x:hover{background:#EFE7DB}' +
    '.ck-panel{margin:18px 0 0;border-top:1px solid #E6DED1}' +
    '.ck-row{display:flex;align-items:flex-start;justify-content:space-between;gap:18px;padding:14px 0;border-bottom:1px solid #E6DED1;cursor:pointer}' +
    '.ck-row b{display:block;font-weight:500;font-size:15px;color:#0F2A3A}' +
    '.ck-row small{display:block;margin-top:3px;font-size:13.5px;line-height:1.5;color:#5A6469}' +
    '.ck-fixed{flex:none;font-size:11px;letter-spacing:.16em;text-transform:uppercase;color:#6F522E;padding-top:3px}' +
    '.ck-sw{flex:none;appearance:none;-webkit-appearance:none;width:46px;height:26px;margin:0;border-radius:26px;background:#C9BCA7;position:relative;cursor:pointer;transition:background .2s}' +
    '.ck-sw::after{content:"";position:absolute;top:3px;left:3px;width:20px;height:20px;border-radius:50%;background:#fff;box-shadow:0 1px 3px rgba(0,0,0,.25);transition:transform .2s}' +
    '.ck-sw:checked{background:#0F2A3A}.ck-sw:checked::after{transform:translateX(20px)}' +
    '.ck-sw:focus-visible,.ck-btn:focus-visible,.ck-x:focus-visible{outline:2px solid #9A4E36;outline-offset:2px}' +
    '.ck-actions{display:flex;flex-wrap:wrap;gap:10px;margin-top:20px}' +
    '.ck-btn{flex:1 1 150px;min-height:48px;padding:0 18px;border:1px solid #0F2A3A;background:#0F2A3A;color:#F4EFE6;font:500 11.5px/1 "Jost",system-ui,sans-serif;letter-spacing:.2em;text-transform:uppercase;cursor:pointer;transition:background .2s,color .2s,border-color .2s}' +
    '.ck-btn:hover{background:#9A4E36;border-color:#9A4E36;color:#fff}' +
    '.ck-btn.ck-sec{background:transparent;color:#0F2A3A}' +
    '.ck-btn.ck-sec:hover{background:#0F2A3A;border-color:#0F2A3A;color:#F4EFE6}' +
    '.ck-open{background:none;border:0;padding:0;margin:0;font:inherit;color:inherit;cursor:pointer;text-decoration:underline;text-underline-offset:3px}' +
    '.flink.ck-open{color:#E8DCCB}.flink.ck-open:hover{color:#FFFFFF}' +
    '@media (max-width:600px){.ck{padding:0}.ck-box{max-width:none;max-height:88vh;padding:22px 20px calc(18px + env(safe-area-inset-bottom));box-shadow:0 -10px 40px rgba(15,42,58,.25)}.ck-title{font-size:26px}.ck-text{font-size:14.5px}.ck-btn{flex:1 1 40%}.ck-btn.ck-sec{flex-basis:100%;order:3}}' +
    '@media (prefers-reduced-motion:reduce){.ck-box{transition:none}}' +
    '@media print{.ck{display:none!important}}';

  var el, panel, bCustom, bSave, sw = {};
  var st = document.createElement('style'); st.textContent = css; document.head.appendChild(st);

  function costruisci() {
    el = document.createElement('div');
    el.className = 'ck'; el.hidden = true;
    el.setAttribute('role', 'dialog'); el.setAttribute('aria-labelledby', 'ck-t'); el.setAttribute('aria-describedby', 'ck-d');
    var righe = CATEGORIE.map(function (c) {
      return '<label class="ck-row"><span><b>' + c.nome + '</b><small>' + c.testo + '</small></span>' +
        (c.fisso ? '<span class="ck-fixed">Sempre attivi</span>' : '<input type="checkbox" role="switch" class="ck-sw" data-cat="' + c.id + '" aria-label="' + c.nome + '">') + '</label>';
    }).join('');
    el.innerHTML =
      '<div class="ck-box">' +
        '<button type="button" class="ck-x" data-ck="x" aria-label="Chiudi e continua senza accettare" title="Chiudi e continua senza accettare">' +
          '<svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true"><path d="M3 3l12 12M15 3L3 15" stroke="currentColor" stroke-width="1.6" fill="none"/></svg></button>' +
        '<p class="ck-cap">Cookie</p>' +
        '<h2 class="ck-title" id="ck-t">Rispettiamo la tua privacy</h2>' +
        '<p class="ck-text" id="ck-d">Usiamo cookie tecnici, necessari al funzionamento del sito. Solo con il tuo consenso useremmo anche cookie di statistica e di marketing. ' +
          'Chiudendo il banner con la X continui a navigare con le impostazioni predefinite, cioè senza cookie diversi da quelli tecnici. ' +
          '<a href="cookie-policy.html">Leggi la cookie policy</a></p>' +
        '<div class="ck-panel" hidden>' + righe + '</div>' +
        '<div class="ck-actions">' +
          '<button type="button" class="ck-btn ck-sec" data-ck="custom">Personalizza</button>' +
          '<button type="button" class="ck-btn ck-sec" data-ck="save" hidden>Salva le scelte</button>' +
          '<button type="button" class="ck-btn" data-ck="reject">Rifiuta</button>' +
          '<button type="button" class="ck-btn" data-ck="accept">Accetta tutti</button>' +
        '</div>' +
      '</div>';
    document.body.insertBefore(el, document.body.firstChild);
    panel = el.querySelector('.ck-panel');
    bCustom = el.querySelector('[data-ck="custom"]');
    bSave = el.querySelector('[data-ck="save"]');
    Array.prototype.forEach.call(el.querySelectorAll('.ck-sw'), function (i) { sw[i.getAttribute('data-cat')] = i; });
    el.addEventListener('click', function (e) {
      var b = e.target.closest('[data-ck]'); if (!b) return;
      var a = b.getAttribute('data-ck');
      if (a === 'accept') salva({ statistiche: true, marketing: true });
      else if (a === 'reject' || a === 'x') salva({ statistiche: false, marketing: false });
      else if (a === 'save') salva({ statistiche: sw.statistiche.checked, marketing: sw.marketing.checked });
      else if (a === 'custom') mostraPannello(true);
    });
  }
  function mostraPannello(focus) {
    panel.hidden = false; bCustom.hidden = true; bSave.hidden = false;
    if (focus) { var f = el.querySelector('.ck-sw'); if (f) f.focus(); }
  }
  function apri(conPannello) {
    if (!el) costruisci();
    var v = leggi() || {};
    sw.statistiche.checked = !!v.statistiche; sw.marketing.checked = !!v.marketing;
    if (conPannello) mostraPannello(false); else { panel.hidden = true; bCustom.hidden = false; bSave.hidden = true; }
    el.hidden = false; el.classList.add('ck-in');
    requestAnimationFrame(function () { requestAnimationFrame(function () { el.classList.remove('ck-in'); }); });
    if (conPannello) { var f = el.querySelector('.ck-sw'); if (f) f.focus(); }
  }
  function chiudi() { if (el) el.hidden = true; }

  document.addEventListener('click', function (e) {
    if (e.target.closest('[data-cookie-open]')) { e.preventDefault(); apri(true); }
  });
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && el && !el.hidden && !panel.hidden && leggi()) chiudi();
  });

  window.AsteriasCookie = { apri: function () { apri(true); }, consenso: leggi };

  var v = leggi();
  if (v) attiva(v); else apri(false);
})();
