(function () {
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };

  /* ---------- Menu mobile ---------- */
  var overlay = $('.menu-overlay');
  var bar = $('.mbar');
  var openBtn = $('button[aria-label="Apri il menu"]');
  if (overlay) document.body.appendChild(overlay);
  function setMenu(open) {
    if (!overlay) return;
    overlay.classList.toggle('js-closed', !open);
    if (bar) bar.classList.toggle('js-closed', open);
    if (openBtn) openBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
    document.documentElement.style.overflow = open ? 'hidden' : '';
  }
  document.addEventListener('click', function (e) {
    if (e.target.closest('button[aria-label="Apri il menu"]')) { setMenu(true); return; }
    if (e.target.closest('button[aria-label="Chiudi il menu"]')) { setMenu(false); return; }
  });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape') setMenu(false); });

  /* ---------- Barra di prenotazione ---------- */
  var form = $('form[aria-label="Verifica disponibilità"]');
  if (form) {
    var sels = $$('select', form);
    var struttura = sels[0], adults = sels[1], children = sels[2];
    var dates = $$('input[type="date"]', form);
    var from = dates[0], to = dates[1];
    var promo = $('input[type="text"]', form);
    var go = $('a.btn', form);
    var rows = $$(':scope > div', form);
    var lastRow = rows[rows.length - 1];
    var note = lastRow ? $(':scope > span', lastRow) : null;
    var perks = form.nextElementSibling && form.nextElementSibling.tagName === 'UL' ? form.nextElementSibling : null;
    var ages = [];
    var kids = document.createElement('div');
    kids.style.cssText = 'flex:1 1 100%;display:none;flex-wrap:wrap;gap:16px;padding:16px 24px;border-top:1px solid #E6DED1;background:#FBF8F3';
    if (lastRow) form.insertBefore(kids, lastRow);
    adults.value = '2';
    var iso = function (d) { return d.toISOString().slice(0, 10); };
    var tick = '<svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true"><path d="M3 8.5l3 3 7-7" stroke="#9A4E36" stroke-width="1.6"/></svg>';
    function render() {
      var today = iso(new Date());
      from.min = today;
      var minTo = today;
      if (from.value) { var d = new Date(from.value); d.setDate(d.getDate() + 1); minTo = iso(d); }
      to.min = minTo;
      var n = parseInt(children.value, 10) || 0;
      while (ages.length < n) ages.push('5');
      ages.length = n;
      kids.style.display = n > 0 ? 'flex' : 'none';
      if (kids.childElementCount !== n) {
        kids.innerHTML = '';
        ages.forEach(function (v, i) {
          var l = document.createElement('label');
          l.style.cssText = 'display:flex;align-items:center;gap:10px;font-size:14px;color:#3E4A50';
          l.appendChild(document.createTextNode('Età bambino ' + (i + 1) + ' '));
          var s = document.createElement('select');
          s.style.cssText = 'font:inherit;font-size:15px;min-height:40px;padding:0 10px;border:1px solid #C9BCA7;background:#FFFFFF;color:#0F2A3A';
          for (var k = 0; k <= 11; k++) { var o = document.createElement('option'); o.value = String(k); o.textContent = k === 0 ? '0 anni' : String(k); s.appendChild(o); }
          s.value = v;
          s.addEventListener('change', function () { ages[i] = s.value; render(); });
          l.appendChild(s);
          kids.appendChild(l);
        });
      }
      var palace = struttura.value === 'palace';
      var a = parseInt(adults.value, 10) || 2;
      var rooms = [];
      for (var j = 0; j < a; j++) rooms.push('A');
      rooms = rooms.concat(ages).join(',');
      var q = ['portal=asteriasresidence-pizzo', 'lang=it'];
      if (from.value && to.value) q.push('fromDate=' + from.value, 'toDate=' + to.value);
      q.push('rooms=' + encodeURIComponent(rooms));
      var p = (promo && promo.value || '').trim();
      if (p) q.push('promoCode=' + encodeURIComponent(p.toUpperCase()));
      go.href = palace
        ? 'https://wa.me/393337979883?text=' + encodeURIComponent('Buongiorno, vorrei prenotare all’Asterias Palace Suites' + (from.value && to.value ? ' dal ' + from.value + ' al ' + to.value : '') + ' per ' + adults.value + ' adulti' + (n ? ' e ' + n + ' bambini (' + ages.join(', ') + ' anni)' : '') + '.')
        : 'https://www.secure-reservation.cloud/booking-engine/?' + q.join('&');
      if (note) note.textContent = palace ? 'Per le Palace Suites ti rispondiamo su WhatsApp con disponibilità e prezzo' : 'Si apre la prenotazione sicura con date e ospiti già inseriti';
      if (perks) {
        var list = palace
          ? ['Miglior prezzo garantito', 'Palazzo storico sulla Marina', 'Camere fronte mare o vista castello', 'Risposta diretta su WhatsApp']
          : ['Miglior prezzo garantito', 'Piscina e spa privata', 'Colazione in giardino con la tariffa B&B', 'Parcheggio gratuito', '[Cancellazione gratuita fino a X giorni]'];
        perks.innerHTML = list.map(function (t) { return '<li style="display:flex;align-items:center;gap:8px">' + tick + t.replace(/&/g, '&amp;') + '</li>'; }).join('');
      }
    }
    [struttura, adults, children, from, to, promo].forEach(function (el) { if (el) { el.addEventListener('change', render); el.addEventListener('input', render); } });
    render();
  }

  /* ---------- Home: carosello "Una giornata" ---------- */
  var track = $('.track');
  var prev = $('button[aria-label="Momento precedente"]');
  var next = $('button[aria-label="Momento successivo"]');
  if (track && prev) prev.addEventListener('click', function () { track.scrollBy({ left: -424, behavior: 'smooth' }); });
  if (track && next) next.addEventListener('click', function () { track.scrollBy({ left: 424, behavior: 'smooth' }); });

  /* ---------- Home: mappa ---------- */
  var pins = $$('.pinbtn');
  var P = window.ASTERIAS_PINS;
  var aside = $('aside[aria-live="polite"]');
  if (pins.length && P && aside) {
    var img = $('img', aside);
    var box = img ? img.nextElementSibling : aside.firstElementChild;
    var spans = $$(':scope > span', box);
    var link = $(':scope > a', box);
    function pick(i) {
      var s = P[i];
      pins.forEach(function (b, k) {
        b.setAttribute('aria-pressed', k === i ? 'true' : 'false');
        var dot = b.firstElementChild;
        if (dot) dot.className = k === i ? 'pin' : '';
      });
      if (img) { img.style.display = s.img ? 'block' : 'none'; if (s.img) { img.src = s.img; img.alt = s.name; } }
      spans[0].textContent = s.kind; spans[1].textContent = s.name; spans[2].textContent = s.text;
      if (link) { link.style.display = s.href ? '' : 'none'; link.href = s.href || '#'; link.textContent = s.cta; }
    }
    pins.forEach(function (b, k) { b.addEventListener('click', function () { pick(k); }); });
  }

  /* ---------- Effetto tilt sulle card ---------- */
  $$('a.tilt').forEach(function (el) {
    el.addEventListener('mousemove', function (e) {
      var r = el.getBoundingClientRect();
      var x = (e.clientX - r.left) / r.width - 0.5, y = (e.clientY - r.top) / r.height - 0.5;
      el.style.transform = 'rotateY(' + (x * 12).toFixed(2) + 'deg) rotateX(' + (-y * 10).toFixed(2) + 'deg) scale(1.02)';
    });
    el.addEventListener('mouseleave', function () { el.style.transform = ''; });
  });
})();
