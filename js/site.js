/* Asterias · comportamento del sito
 * Menu del telefono · modulo di prenotazione · carosello "Una giornata" · mappa · moduli · effetto 3D sulle schede
 * Nessuna libreria esterna. Ogni parte si attiva solo se nella pagina c'è l'elemento che le serve.
 */
(() => {
  'use strict';
  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const WHATSAPP = '393337979883';
  const EMAIL = 'appartamentopettinato@gmail.com';
  const BOOKING = 'https://www.secure-reservation.cloud/booking-engine/';
  const PORTAL = 'asteriasresidence-pizzo';

  /* ---------- Date (sempre nel fuso del visitatore) ---------- */
  const pad = (n) => String(n).padStart(2, '0');
  const todayISO = () => { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
  const addDays = (iso, days) => {
    const [y, m, d] = iso.split('-').map(Number);
    const t = new Date(Date.UTC(y, m - 1, d + days));
    return t.toISOString().slice(0, 10);
  };
  /* ---------- Lingua ----------
   * I testi qui sotto sono in italiano. Nelle altre lingue il generatore (src/build.py) mette le traduzioni in window.ASTERIAS_T. */
  const LANG = document.documentElement.lang || 'it';
  const T = window.ASTERIAS_T || {};
  const t = (s, v = {}) => (T[s] || s).replace(/\{(\w+)\}/g, (m, k) => (k in v ? v[k] : m));

  const niceDate = (iso) => {
    if (!iso) return '';
    const [y, m, d] = iso.split('-').map(Number);
    return LANG === 'it' ? `${pad(d)}/${pad(m)}/${y}`
      : new Date(y, m - 1, d).toLocaleDateString(LANG === 'en' ? 'en-GB' : LANG, { day: 'numeric', month: 'long', year: 'numeric' });
  };
  const waLink = (text) => `https://wa.me/${WHATSAPP}?text=${encodeURIComponent(text)}`;

  /* ---------- Tabella di confronto ----------
   * Sul telefono le righe diventano schede: i ruoli la fanno leggere comunque come tabella ai lettori di schermo. */
  $$('.versus').forEach((table) => {
    const role = (sel, name) => $$(sel, table).forEach((el) => el.setAttribute('role', name));
    table.setAttribute('role', 'table');
    role('thead, tbody, tfoot', 'rowgroup');
    role('tr', 'row');
    role('td', 'cell');
    role('th[scope="col"]', 'columnheader');
    role('th[scope="row"]', 'rowheader');
  });

  /* ---------- Menu del telefono ---------- */
  const menu = $('#menu');
  const openBtns = $$('[data-menu-open]');
  let lastFocus = null;
  const focusables = () => $$('a[href], button:not([disabled]), input, select, textarea, [tabindex]:not([tabindex="-1"])', menu)
    .filter((el) => el.offsetParent !== null);

  function setMenu(open) {
    if (!menu || open === !menu.hidden) return;
    menu.hidden = !open;
    document.documentElement.classList.toggle('no-scroll', open);
    openBtns.forEach((b) => b.setAttribute('aria-expanded', String(open)));
    if (open) {
      lastFocus = document.activeElement;
      const first = $('[data-menu-close]', menu);
      if (first) first.focus();
    } else if (lastFocus && document.contains(lastFocus)) {
      lastFocus.focus();
    }
  }
  if (menu) {
    openBtns.forEach((b) => b.addEventListener('click', () => setMenu(true)));
    $$('[data-menu-close]', menu).forEach((b) => b.addEventListener('click', () => setMenu(false)));
    menu.addEventListener('click', (e) => {
      const a = e.target.closest('a[href]');
      if (a && a.getAttribute('href').includes('#')) setMenu(false);
    });
    document.addEventListener('keydown', (e) => {
      if (menu.hidden) return;
      if (e.key === 'Escape') { e.preventDefault(); setMenu(false); return; }
      if (e.key !== 'Tab') return;
      const items = focusables();
      if (!items.length) return;
      const first = items[0];
      const last = items[items.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    });
    window.matchMedia('(min-width: 1200px)').addEventListener('change', (e) => { if (e.matches) setMenu(false); });
  }

  /* ---------- Modulo "Verifica disponibilità" ---------- */
  $$('[data-booking]').forEach((box) => {
    const f = (name) => $(`[data-bb="${name}"]`, box);
    const struttura = f('struttura');
    const from = f('from');
    const to = f('to');
    const adults = f('adults');
    const children = f('children');
    const promo = f('promo');
    const go = f('go');
    const note = f('note');
    const kids = f('kids');
    const perks = $$('[data-bb-perks]', box);
    const form = $('form', box);
    const ages = [];
    const NOTE = {
      residence: t('Si apre la prenotazione sicura con date e ospiti già inseriti'),
      palace: t('Per le Palace Suites ti rispondiamo su WhatsApp con disponibilità e prezzo'),
    };

    function renderKids() {
      const n = parseInt(children.value, 10) || 0;
      while (ages.length < n) ages.push('5');
      ages.length = n;
      kids.hidden = n === 0;
      if (kids.childElementCount === n) return;
      kids.textContent = '';
      ages.forEach((age, i) => {
        const label = document.createElement('label');
        label.append(t('Età bambino {n}', { n: i + 1 }));
        const sel = document.createElement('select');
        for (let k = 0; k <= 11; k++) {
          const o = document.createElement('option');
          o.value = String(k);
          o.textContent = k === 0 ? t('meno di 1 anno') : k === 1 ? t('1 anno') : t('{n} anni', { n: k });
          sel.append(o);
        }
        sel.value = age;
        sel.addEventListener('change', () => { ages[i] = sel.value; update(); });
        label.append(sel);
        kids.append(label);
      });
    }

    function problem() {
      if (!from.value && !to.value) return null;
      if (!from.value) return { field: from, text: t('Indica anche la data di arrivo') };
      if (!to.value) return { field: to, text: t('Indica anche la data di partenza') };
      if (from.value < todayISO()) return { field: from, text: t('La data di arrivo è già passata') };
      if (to.value <= from.value) return { field: to, text: t('La partenza deve essere dopo l’arrivo') };
      return null;
    }

    function update() {
      from.min = todayISO();
      to.min = from.value ? addDays(from.value, 1) : addDays(todayISO(), 1);
      renderKids();
      const palace = struttura.value === 'palace';
      const a = parseInt(adults.value, 10) || 2;
      const code = (promo.value || '').trim().toUpperCase();
      if (palace) {
        const n = ages.length;
        const parts = [t('Buongiorno, vorrei prenotare all’Asterias Palace Suites')];
        if (from.value && to.value) parts.push(t('dal {a} al {b}', { a: niceDate(from.value), b: niceDate(to.value) }));
        parts.push(a === 1 ? t('per 1 adulto') : t('per {n} adulti', { n: a }));
        if (n) parts.push(n === 1 ? t('e 1 bambino ({eta} anni)', { eta: ages[0] }) : t('e {n} bambini ({eta} anni)', { n, eta: ages.join(', ') }));
        let text = parts.join(' ') + '.';
        if (code) text += ' ' + t('Codice sconto: {codice}.', { codice: code });
        go.href = waLink(text);
      } else {
        const q = new URLSearchParams({ portal: PORTAL, lang: box.dataset.lang || 'it' });
        if (from.value && to.value && !problem()) { q.set('fromDate', from.value); q.set('toDate', to.value); }
        q.set('rooms', Array(a).fill('A').concat(ages).join(','));
        if (code) q.set('promoCode', code);
        go.href = `${BOOKING}?${q.toString()}`;
      }
      note.classList.remove('is-error');
      note.textContent = NOTE[palace ? 'palace' : 'residence'];
      [from, to].forEach((el) => { el.closest('.bb-field').removeAttribute('data-invalid'); el.removeAttribute('aria-invalid'); });
      perks.forEach((ul) => { ul.hidden = ul.dataset.bbPerks !== (palace ? 'palace' : 'residence'); });
    }

    from.addEventListener('change', () => {
      if (from.value && to.value && to.value <= from.value) to.value = addDays(from.value, 1);
      update();
    });
    [struttura, to, adults, children].forEach((el) => el.addEventListener('change', update));
    promo.addEventListener('input', update);
    go.addEventListener('click', (e) => {
      const p = problem();
      if (!p) return;
      e.preventDefault();
      note.textContent = p.text;
      note.classList.add('is-error');
      p.field.closest('.bb-field').setAttribute('data-invalid', '');
      p.field.setAttribute('aria-invalid', 'true');
      p.field.focus();
    });
    form.addEventListener('submit', (e) => e.preventDefault());
    update();
  });

  /* ---------- Home: carosello "Una giornata" ---------- */
  const track = $('[data-track]');
  if (track) {
    const prev = $('[data-track-prev]');
    const next = $('[data-track-next]');
    const step = () => {
      const card = track.firstElementChild;
      const gap = parseFloat(getComputedStyle(track).columnGap) || 24;
      return card ? card.getBoundingClientRect().width + gap : 424;
    };
    const go = (dir) => track.scrollBy({ left: dir * step(), behavior: reduceMotion.matches ? 'auto' : 'smooth' });
    let ticking = false;
    const edges = () => {
      ticking = false;
      const max = track.scrollWidth - track.clientWidth - 2;
      if (prev) prev.disabled = track.scrollLeft <= 2;
      if (next) next.disabled = track.scrollLeft >= max;
    };
    if (prev) prev.addEventListener('click', () => go(-1));
    if (next) next.addEventListener('click', () => go(1));
    track.addEventListener('scroll', () => { if (!ticking) { ticking = true; requestAnimationFrame(edges); } }, { passive: true });
    window.addEventListener('resize', edges);
    edges();
  }

  /* ---------- Home: mappa con i luoghi ---------- */
  const map = $('[data-map]');
  const placesData = $('#luoghi');
  if (map && placesData) {
    let places = [];
    try { places = JSON.parse(placesData.textContent); } catch (e) { places = []; }
    const pins = $$('[data-pin]', map);
    const img = $('[data-place-img]', map);
    const field = (k) => $(`[data-place="${k}"]`, map);
    const pick = (i) => {
      const p = places[i];
      if (!p) return;
      pins.forEach((b) => b.setAttribute('aria-pressed', String(Number(b.dataset.pin) === i)));
      if (img) {
        img.hidden = !p.src;
        if (p.src) {
          img.classList.add('is-loading');
          img.onload = () => img.classList.remove('is-loading');
          img.alt = p.name;
          img.width = p.w; img.height = p.h;
          img.srcset = p.srcset;
          img.src = p.src;
        }
      }
      field('kind').textContent = p.kind;
      field('name').textContent = p.name;
      field('text').textContent = p.text;
      const link = field('link');
      link.hidden = !p.href;
      if (p.href) { link.href = p.href; link.textContent = p.cta; }
    };
    pins.forEach((b) => b.addEventListener('click', () => pick(Number(b.dataset.pin))));
  }

  /* ---------- Virtual tour: il tour Matterport si carica solo al clic ---------- */
  $$('[data-vtour]').forEach((box) => {
    const play = $('[data-vtour-play]', box);
    const src = box.dataset.vtour;
    if (!play || !src) return;
    play.addEventListener('click', (e) => {
      e.preventDefault();
      const frame = document.createElement('iframe');
      frame.src = src;
      frame.title = t('Tour virtuale 3D');
      frame.allow = 'fullscreen; xr-spatial-tracking; autoplay';
      frame.setAttribute('allowfullscreen', '');
      box.append(frame);
      box.classList.add('is-live');
      frame.focus();
    });
  });

  /* ---------- Effetto 3D sulle schede (solo mouse, solo se il movimento è gradito) ---------- */
  if (window.matchMedia('(pointer: fine)').matches && !reduceMotion.matches) {
    $$('[data-tilt]').forEach((el) => {
      let frame = 0;
      el.addEventListener('mousemove', (e) => {
        cancelAnimationFrame(frame);
        frame = requestAnimationFrame(() => {
          const r = el.getBoundingClientRect();
          const x = (e.clientX - r.left) / r.width - 0.5;
          const y = (e.clientY - r.top) / r.height - 0.5;
          el.style.transform = `rotateY(${(x * 12).toFixed(2)}deg) rotateX(${(-y * 10).toFixed(2)}deg) scale(1.02)`;
        });
      });
      el.addEventListener('mouseleave', () => { cancelAnimationFrame(frame); el.style.transform = ''; });
    });
  }

  /* ---------- Moduli: richiesta informazioni e newsletter ----------
   * Il sito non ha un server: dopo il controllo dei campi il messaggio viene preparato
   * e il visitatore lo invia lui, con WhatsApp o con la posta.
   */
  const MSG = {
    valueMissing: t('Questo campo è obbligatorio'),
    typeMismatch: { email: t('Scrivi un indirizzo email valido, ad esempio nome@email.it') },
    privacy: t('Per continuare conferma di aver letto la privacy policy'),
    tel: t('Scrivi un numero di telefono valido'),
    past: t('La data di arrivo è già passata'),
    order: t('La partenza deve essere dopo l’arrivo'),
  };
  function showError(input, text) {
    const id = input.getAttribute('aria-describedby');
    const box = id && document.getElementById(id);
    input.setAttribute('aria-invalid', 'true');
    if (box) { box.textContent = text; box.hidden = false; }
  }
  function clearError(input) {
    const id = input.getAttribute('aria-describedby');
    const box = id && document.getElementById(id);
    input.removeAttribute('aria-invalid');
    if (box) { box.textContent = ''; box.hidden = true; }
  }
  function check(form) {
    let firstBad = null;
    $$('input, select, textarea', form).forEach((el) => {
      clearError(el);
      let text = '';
      if (el.type === 'checkbox') {
        if (el.required && !el.checked) text = el.name === 'privacy' ? MSG.privacy : MSG.valueMissing;
      } else if (el.required && !el.value.trim()) {
        text = MSG.valueMissing;
      } else if (el.type === 'email' && el.value && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(el.value.trim())) {
        text = MSG.typeMismatch.email;
      } else if (el.type === 'tel' && el.value && el.value.replace(/\D/g, '').length < 6) {
        text = MSG.tel;
      }
      if (!text && el.name === 'arrivo' && el.value && el.value < todayISO()) text = MSG.past;
      if (!text && el.name === 'partenza' && el.value) {
        const arr = form.elements.arrivo && form.elements.arrivo.value;
        if (arr && el.value <= arr) text = MSG.order;
      }
      if (text) { showError(el, text); if (!firstBad) firstBad = el; }
    });
    return firstBad;
  }
  function statusLinks(box, title, text, subject) {
    box.textContent = '';
    box.classList.remove('is-error');
    const p = document.createElement('p');
    p.textContent = title;
    const row = document.createElement('div');
    row.className = 'btn-row mt-s';
    const a1 = Object.assign(document.createElement('a'), { className: 'btn', href: waLink(text), target: '_blank', rel: 'noopener', textContent: t('Invia su WhatsApp') });
    const a2 = Object.assign(document.createElement('a'), {
      className: 'btn btn-outline',
      href: `mailto:${EMAIL}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(text)}`,
      textContent: t('Invia per email'),
    });
    row.append(a1, a2);
    box.append(p, row);
    box.hidden = false;
    a1.focus();
  }
  $$('form[data-form]').forEach((form) => {
    const status = $('[data-form-status]', form);
    form.setAttribute('novalidate', '');
    if (form.elements.arrivo) form.elements.arrivo.min = todayISO();
    if (form.elements.partenza) form.elements.partenza.min = todayISO();
    $$('input, select, textarea', form).forEach((el) => {
      el.addEventListener(el.type === 'checkbox' || el.tagName === 'SELECT' ? 'change' : 'input', () => {
        if (el.getAttribute('aria-invalid')) clearError(el);
      });
    });
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      const bad = check(form);
      if (bad) { bad.focus(); if (status) status.hidden = true; return; }
      const v = (name) => (form.elements[name] ? form.elements[name].value.trim() : '');
      if (form.dataset.form === 'newsletter') {
        statusLinks(status, t('Quasi fatto: invia la richiesta di iscrizione e ti mandiamo il codice sconto.'),
          t('Buongiorno, vorrei iscrivermi alla newsletter di Asterias e ricevere il codice sconto. La mia email è {email}.', { email: v('email') }),
          t('Iscrizione alla newsletter'));
        return;
      }
      const lines = [
        t('Buongiorno, vorrei informazioni per un soggiorno.'),
        t('Nome: {v}', { v: `${v('nome')} ${v('cognome')}` }),
        t('Email: {email} · Telefono: {tel}', { email: v('email'), tel: v('telefono') }),
        t('Struttura: {v}', { v: v('struttura') }),
        t('Date: dal {a} al {b}', { a: niceDate(v('arrivo')), b: niceDate(v('partenza')) }),
        v('bambini') !== '0' ? t('Ospiti: {a} adulti, {b} bambini', { a: v('adulti'), b: v('bambini') }) : t('Ospiti: {a} adulti', { a: v('adulti') }),
      ];
      if (v('richieste')) lines.push(t('Richieste: {v}', { v: v('richieste') }));
      if (form.elements.newsletter && form.elements.newsletter.checked) lines.push(t('Vorrei anche iscrivermi alla newsletter e ricevere il codice sconto.'));
      statusLinks(status, t('Richiesta pronta. Scegli come inviarcela: ti rispondiamo il prima possibile.'), lines.join('\n'), t('Richiesta informazioni dal sito'));
    });
  });
})();
