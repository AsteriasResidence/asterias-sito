/* Asterias – banner e preferenze cookie (gli stili sono in css/site.css, sezione 13)
 *
 * RICORDA_GIORNI decide quando il banner ricompare:
 *   0   = a ogni nuova visita (la scelta vale finché la scheda o il browser restano aperti)
 *   180 = la scelta viene ricordata per 6 mesi, come indicano le linee guida del Garante
 *
 * Per aggiungere in futuro statistiche o marketing (es. Google Analytics, Meta Pixel)
 * scrivere lo script così: <script type="text/plain" data-cookie-category="statistiche" src="..."></script>
 * Parte solo se il visitatore ha dato il consenso a quella categoria.
 */
(() => {
  'use strict';
  const RICORDA_GIORNI = 0;
  const KEY = 'asterias_cookie_consent';
  const VERSIONE = 1;
  const T = window.ASTERIAS_T || {}; // traduzioni preparate da src/build.py per le altre lingue
  const t = (s) => T[s] || s;
  const CATEGORIE = [
    { id: 'necessari', nome: t('Necessari'), testo: t('Fanno funzionare il sito e ricordano la tua scelta sui cookie. Non richiedono consenso.'), fisso: true },
    { id: 'statistiche', nome: t('Statistiche'), testo: t('Ci aiuterebbero a capire, in forma aggregata, come viene usato il sito. Al momento non sono attivi.') },
    { id: 'marketing', nome: t('Marketing'), testo: t('Servirebbero a mostrarti le nostre offerte su altri siti e sui social. Al momento non sono attivi.') },
  ];

  const memoria = () => {
    try { return RICORDA_GIORNI > 0 ? window.localStorage : window.sessionStorage; } catch (e) { return null; }
  };
  function leggi() {
    try {
      const m = memoria();
      if (!m) return null;
      const v = JSON.parse(m.getItem(KEY));
      if (!v || v.v !== VERSIONE) return null;
      if (RICORDA_GIORNI > 0 && Date.now() - v.t > RICORDA_GIORNI * 864e5) return null;
      return v;
    } catch (e) { return null; }
  }
  function attiva(v) {
    document.querySelectorAll('script[type="text/plain"][data-cookie-category]').forEach((s) => {
      if (!v[s.getAttribute('data-cookie-category')]) return;
      const n = document.createElement('script');
      Array.from(s.attributes).forEach((a) => { if (a.name !== 'type' && a.name !== 'data-cookie-category') n.setAttribute(a.name, a.value); });
      if (!s.src) n.text = s.text;
      s.replaceWith(n);
    });
  }

  let el; let panel; let bCustom; let bSave; let ritorno = null;
  const sw = {};

  function salva(scelte) {
    const v = { v: VERSIONE, t: Date.now(), statistiche: !!scelte.statistiche, marketing: !!scelte.marketing };
    try { const m = memoria(); if (m) m.setItem(KEY, JSON.stringify(v)); } catch (e) { /* memoria non disponibile */ }
    attiva(v);
    try { window.dispatchEvent(new CustomEvent('asterias:cookie', { detail: v })); } catch (e) { /* vecchi browser */ }
    chiudi();
  }

  function costruisci() {
    el = document.createElement('div');
    el.className = 'ck';
    el.hidden = true;
    el.setAttribute('role', 'dialog');
    el.setAttribute('aria-modal', 'false');
    el.setAttribute('aria-labelledby', 'ck-t');
    el.setAttribute('aria-describedby', 'ck-d');
    const righe = CATEGORIE.map((c) => `<label class="ck-row"><span><b>${c.nome}</b><small>${c.testo}</small></span>${
      c.fisso ? '<span class="ck-fixed">' + t('Sempre attivi') + '</span>' : `<input type="checkbox" role="switch" class="ck-sw" data-cat="${c.id}" aria-label="${c.nome}">`}</label>`).join('');
    el.innerHTML = `
      <div class="ck-box">
        <button type="button" class="ck-x" data-ck="x" aria-label="${t('Chiudi e continua senza accettare')}" title="${t('Chiudi e continua senza accettare')}">
          <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true"><path d="M3 3l12 12M15 3L3 15" stroke="currentColor" stroke-width="1.6" fill="none"/></svg>
        </button>
        <p class="ck-cap">Cookie</p>
        <h2 class="ck-title" id="ck-t">${t('Rispettiamo la tua privacy')}</h2>
        <p class="ck-text" id="ck-d">${t('Usiamo cookie tecnici, necessari al funzionamento del sito. Solo con il tuo consenso useremmo anche cookie di statistica e di marketing.')}
          ${t('Chiudendo il banner con la X continui a navigare con le impostazioni predefinite, cioè senza cookie diversi da quelli tecnici.')}
          <a href="cookie-policy.html">${t('Leggi la cookie policy')}</a></p>
        <div class="ck-panel" hidden>${righe}</div>
        <div class="ck-actions">
          <button type="button" class="btn btn-outline" data-ck="custom">${t('Personalizza')}</button>
          <button type="button" class="btn btn-outline" data-ck="save" hidden>${t('Salva le scelte')}</button>
          <button type="button" class="btn" data-ck="reject">${t('Rifiuta')}</button>
          <button type="button" class="btn" data-ck="accept">${t('Accetta tutti')}</button>
        </div>
      </div>`;
    document.body.prepend(el);
    panel = el.querySelector('.ck-panel');
    bCustom = el.querySelector('[data-ck="custom"]');
    bSave = el.querySelector('[data-ck="save"]');
    el.querySelectorAll('.ck-sw').forEach((i) => { sw[i.dataset.cat] = i; });
    el.addEventListener('click', (e) => {
      const b = e.target.closest('[data-ck]');
      if (!b) return;
      const a = b.dataset.ck;
      if (a === 'accept') salva({ statistiche: true, marketing: true });
      else if (a === 'reject' || a === 'x') salva({ statistiche: false, marketing: false });
      else if (a === 'save') salva({ statistiche: sw.statistiche.checked, marketing: sw.marketing.checked });
      else if (a === 'custom') mostraPannello(true);
    });
  }
  function mostraPannello(focus) {
    panel.hidden = false;
    bCustom.hidden = true;
    bSave.hidden = false;
    if (focus) { const f = el.querySelector('.ck-sw'); if (f) f.focus(); }
  }
  function apri(conPannello) {
    if (!el) costruisci();
    const v = leggi() || {};
    sw.statistiche.checked = !!v.statistiche;
    sw.marketing.checked = !!v.marketing;
    if (conPannello) mostraPannello(false);
    else { panel.hidden = true; bCustom.hidden = false; bSave.hidden = true; }
    el.hidden = false;
    el.classList.add('ck-in');
    requestAnimationFrame(() => requestAnimationFrame(() => el.classList.remove('ck-in')));
    if (conPannello) { const f = el.querySelector('.ck-sw'); if (f) f.focus(); }
  }
  function chiudi() {
    if (!el) return;
    el.hidden = true;
    if (ritorno && document.contains(ritorno)) ritorno.focus();
    ritorno = null;
  }

  document.addEventListener('click', (e) => {
    const b = e.target.closest('[data-cookie-open]');
    if (!b) return;
    e.preventDefault();
    ritorno = b;
    apri(true);
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && el && !el.hidden && !panel.hidden && leggi()) chiudi();
  });

  window.AsteriasCookie = { apri: () => apri(true), consenso: leggi };

  const avvia = () => { const v = leggi(); if (v) attiva(v); else apri(false); };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', avvia);
  else avvia();
})();
