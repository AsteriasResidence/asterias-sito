#!/usr/bin/env python3
"""Costruisce il sito statico di Asterias a partire da src/.

    python3 src/build.py            # pagine + immagini + sitemap
    python3 src/build.py --check    # come sopra, poi controlla link e risorse

Cosa fa:
  1. immagini: da src/img/ crea in img/ le versioni WebP in più larghezze (solo se mancano)
  2. pagine:   da src/templates/pages/ (Jinja2) scrive gli .html nella cartella principale (italiano)
               e, con i dizionari di src/lingue/, le stesse pagine in en/, de/ e fr/
  3. sitemap.xml e robots.txt secondo src/data/site.json ("indexable")

Richiede: pip install jinja2 pillow
"""
from __future__ import annotations

import datetime as _dt
import hashlib
import html
import json
import math
import os
import re
import sys
from pathlib import Path
from urllib.parse import quote

from jinja2 import Environment, FileSystemLoader, StrictUndefined
from markupsafe import Markup, escape
from PIL import Image

sys.path.insert(0, str(Path(__file__).resolve().parent))
from lingue import Lingua  # noqa: E402

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / "src"
IMG_SRC = SRC / "img"
IMG_OUT = ROOT / "img"
WIDTHS = [480, 768, 1024, 1440, 1920, 2560]
# Tagli per i riquadri stretti: la foto si ritaglia sul riquadro, così tutti i pixel scaricati si vedono.
# 068: testate sul telefono · 080: schede verticali · 100: riquadri quadrati
TAGLI = {"068": 0.68, "080": 0.80, "100": 1.0}
TAGLI_W = [480, 800, 1200]
PHOTO_QUALITY = 76
LOGO_WIDTHS = [400, 640]                                              # la seconda per i telefoni con tre pixel per punto


def load(name: str):
    return json.loads((SRC / "data" / name).read_text(encoding="utf-8"))


SITE = load("site.json")
if os.environ.get("ASTERIAS_BASE_URL"):  # es. per provare in locale o per il dominio definitivo
    SITE["base_url"] = os.environ["ASTERIAS_BASE_URL"].rstrip("/") + "/"
PAGES = [{"theme": "", "plain": False, "hero": None, "crumbs": [], "css": [], "nav": "", "room": None, **p}
         for p in load("pages.json")]
IMAGES = load("images.json")
ROOMS = load("rooms.json")
HOME = load("home.json")

# ── Lingue ───────────────────────────────────────────────────────────────
LINGUE = SITE["lingue"]
SAME = json.loads((SRC / "lingue" / "_uguali.json").read_text(encoding="utf-8"))["testi"]
DIZIONARI = {code: Lingua(code, SRC / "lingue", SAME) for code in LINGUE}
CUR = DIZIONARI["it"]  # la lingua della pagina che si sta scrivendo


def t(text: str) -> str:
    """Per i pochi testi che i template devono spezzare in parole: li dà già nella lingua giusta."""
    return CUR.t(text, "template")


def page_url(out: str, code: str) -> str:
    """Indirizzo pubblico di una pagina in una lingua."""
    folder = "" if code == "it" else code + "/"
    return SITE["base_url"] + folder + ("" if out == "index.html" else out)


def lingue_pagina(page: dict) -> list[dict]:
    """Le versioni della stessa pagina, per il selettore della lingua e per i motori di ricerca."""
    up = "" if CUR.italian else "../"
    return [{"code": c, "nome": L["nome"], "url": page_url(page["out"], c), "current": c == CUR.code,
             "href": page["out"] if c == CUR.code else up + ("" if c == "it" else c + "/") + page["out"]}
            for c, L in LINGUE.items()]


JS_T = re.compile(r"\bt\('((?:[^'\\]|\\.)*)'")


def testi_js() -> Markup:
    """Traduzioni dei testi scritti negli script (moduli, messaggi, banner dei cookie)."""
    found = {}
    for f in ("js/cookie.js", "js/site.js"):
        for k in JS_T.findall((ROOT / f).read_text(encoding="utf-8")):
            k = k.replace("\\'", "'")
            found[k] = CUR.t(k, f)
    return Markup(json.dumps(found, ensure_ascii=False, separators=(",", ":")).replace("</", "<\\/"))


# ── Immagini ─────────────────────────────────────────────────────────────
REG: dict[str, dict] = {}


def _salva_webp(im: Image.Image, w: int, h: int, out: Path, src: Path, q: int) -> None:
    if not out.exists() or out.stat().st_mtime < src.stat().st_mtime:
        (im if im.size == (w, h) else im.resize((w, h), Image.LANCZOS)).save(out, "WEBP", quality=q, method=5)


def build_images() -> None:
    IMG_OUT.mkdir(exist_ok=True)
    for slug, meta in IMAGES.items():
        kind = meta.get("kind", "photo")
        grande = IMG_SRC / "grandi" / f"{slug}.webp"        # la stessa foto ingrandita, se c'è: serve agli schermi ad alta definizione
        src = grande if kind != "logo" and grande.exists() else IMG_SRC / meta["src"]
        im = Image.open(src)
        if kind == "logo":
            widths = sorted({min(w, im.width) for w in LOGO_WIDTHS})
        else:
            widths = sorted(set([w for w in WIDTHS if w < im.width] + [min(im.width, WIDTHS[-1])]))
        variants = [(w, round(im.height * w / im.width), f"img/{slug}-{w}.webp") for w in widths]
        REG[slug] = {"variants": variants, "w": variants[-1][0], "h": variants[-1][1], "kind": kind, "ar": im.width / im.height,
                     "alt": meta.get("alt", ""), "src": src, "tagli": {}, "fuoco": meta.get("fuoco", 0.5)}


USATE: set[str] = set()                                             # i file scritti o richiesti in questa costruzione


def versioni(slug: str) -> list[tuple[int, int, str]]:
    """Le versioni della foto intera, create la prima volta che una pagina le usa."""
    r = REG[slug]
    if slug not in USATE:
        USATE.update([slug] + [Path(p).name for _, _, p in r["variants"]])
        frame = None
        for w, h, p in r["variants"]:
            out = ROOT / p
            if not out.exists() or out.stat().st_mtime < r["src"].stat().st_mtime:
                frame = frame or Image.open(r["src"]).convert("RGBA" if r["kind"] == "logo" else "RGB")
                _salva_webp(frame, w, h, out, r["src"], 88 if r["kind"] == "logo" else PHOTO_QUALITY)
    return r["variants"]


def pulisci_immagini() -> int:
    """Toglie da img/ le versioni generate che nessuna pagina usa più (si ricreano da src/img quando servono)."""
    n = 0
    for p in IMG_OUT.glob("*.webp"):
        m = re.match(r"(.+?)(?:-r\d{3}(?:f\d\d)?)?-\d+\.webp$", p.name)
        if m and m[1] in IMAGES and p.name not in USATE:
            p.unlink()
            n += 1
    return n


def taglio(slug: str, nome: str) -> list[tuple[int, int, str]]:
    """Versioni della foto ritagliate alla proporzione del riquadro (create la prima volta che servono)."""
    r = REG[slug]
    if nome not in r["tagli"]:
        im = Image.open(r["src"])
        tw = min(im.width, round(im.height * TAGLI[nome]))
        x = round((im.width - tw) * r["fuoco"])
        widths = sorted(set([w for w in TAGLI_W if w < tw] + [min(tw, TAGLI_W[-1])]))
        frame = None
        out = []
        for w in widths:
            p = IMG_OUT / f"{slug}-r{nome}{'' if r['fuoco'] == 0.5 else 'f%02d' % round(r['fuoco'] * 100)}-{w}.webp"
            h = round(im.height * w / tw)
            if not p.exists() or p.stat().st_mtime < r["src"].stat().st_mtime:
                frame = frame or im.convert("RGB").crop((x, 0, x + tw, im.height))
                _salva_webp(frame, w, h, p, r["src"], PHOTO_QUALITY)
            out.append((w, h, f"img/{p.name}"))
        r["tagli"][nome] = out
        USATE.update(Path(p).name for _, _, p in out)
    return r["tagli"][nome]


def _fonte(slug: str, box: float | None) -> list[tuple[int, int, str]]:
    """Le versioni giuste per un riquadro largo `box` volte la sua altezza: foto intera, o già ritagliata se il riquadro è stretto."""
    r = REG[slug]
    if box and box < 1.2 and r["ar"] / box > 1.2:
        return taglio(slug, min(TAGLI, key=lambda n: abs(math.log(TAGLI[n] / box))))
    return versioni(slug)


def _misura(vs: list[tuple[int, int, str]], box: float | None, larghezza: str) -> str:
    """Quanto è larga la foto disegnata: il riquadro, più quello che sporge ai lati (object-fit: cover)."""
    k = vs[-1][0] / vs[-1][1] / box if box else 1
    return larghezza if k <= 1.02 else f"calc({larghezza} * {k:.2f})"


def _srcset(vs: list[tuple[int, int, str]]) -> str:
    return ", ".join(f"{p} {w}w" for w, _, p in vs)


def _attrs(d: dict) -> str:
    out = []
    for k, v in d.items():
        if v is None or v is False:
            continue
        out.append(k if v is True else f'{k}="{escape(v)}"')
    return " ".join(out)


def _misure(sizes: str) -> tuple[str, str]:
    """'(max-width: 900px) 100vw, 25vw' -> ('100vw', '25vw')"""
    m = re.match(r"\(max-width: 900px\) ([^,]+), (.+)$", sizes)
    return (m[1], m[2]) if m else (sizes, sizes)


def img(slug: str, alt: str | None = None, sizes: str = "100vw", cls: str | None = None, loading: str = "lazy",
        priority: bool = False, max_w: int | None = None, box=None, **extra) -> Markup:
    """<img> responsiva con srcset, dimensioni intrinseche (niente salti di layout) e lazy loading.

    box: proporzione (larghezza/altezza) del riquadro in cui la foto si vede, una sola o (telefono, tablet, computer).
    Con box si scaricano sempre abbastanza pixel per il riquadro; nei riquadri stretti si usa la foto già ritagliata."""
    r = REG[slug]
    if r["kind"] == "logo" and sizes == "100vw":
        sizes = "190px"
    stretto, largo = _misure(sizes)
    b_tel, b_tab, b_pc = box if isinstance(box, (tuple, list)) else (box, box, box)
    tel, vs = _fonte(slug, b_tel), _fonte(slug, b_pc)
    m_tel, m_tab, m_pc = _misura(tel, b_tel, stretto), _misura(vs, b_tab, stretto), _misura(vs, b_pc, largo)
    scelte = [v for v in vs if not max_w or v[0] <= max_w] or vs[:1]
    big = scelte[-1]
    mid = next((v for v in scelte if v[0] >= 1024), big)
    attrs = {"src": mid[2]}
    if len(scelte) > 1:
        attrs["srcset"] = _srcset(scelte)
        pezzi = [f"(max-width: 600px) {m_tel}"] if tel is vs and m_tel != m_tab else []
        pezzi += [f"(max-width: 900px) {m_tab}"] if m_tab != m_pc else []
        attrs["sizes"] = ", ".join(pezzi + [m_pc])
    fonte = "" if tel is vs else (f'<source media="(max-width: 600px)" srcset="{_srcset(tel)}" sizes="{m_tel}" '
                                  f'width="{tel[-1][0]}" height="{tel[-1][1]}">')
    attrs.update({"width": big[0], "height": big[1], "alt": r["alt"] if alt is None else alt, "class": cls,
                  "loading": None if priority else loading, "decoding": "async" if not priority else None,
                  "fetchpriority": "high" if priority else None})
    if r["fuoco"] != 0.5:                                               # dove sta il soggetto, se non è al centro
        attrs["style"] = f"object-position:{r['fuoco'] * 100:.0f}% 50%"
    for k, v in extra.items():
        if v is not None:
            attrs[k.replace("_", "-")] = v
    foto = f"<img {_attrs(attrs)}>"
    return Markup(f"<picture>{fonte}{foto}</picture>" if fonte else foto)


def hero_box(page: dict) -> tuple[float, float, float]:
    """Proporzione della foto in testa alla pagina: telefono, tablet, computer."""
    return (0.78, 1.6, 2.2) if page.get("volti") else (0.68, 1.25, 2.2)


def preload(slug: str, sizes: str = "100vw", box=(0.68, 1.25, 2.2)) -> Markup:
    """<link rel=preload> per l'immagine principale della pagina (la scarica subito), con le stesse versioni scelte da img()."""
    tel, vs = _fonte(slug, box[0]), _fonte(slug, box[2])
    m_tab, m_pc = _misura(vs, box[1], sizes), _misura(vs, box[2], sizes)
    pc = m_pc if m_tab == m_pc else f"(max-width: 900px) {m_tab}, {m_pc}"
    return Markup("\n".join(
        f'<link rel="preload" as="image" imagesrcset="{escape(_srcset(v))}" imagesizes="{escape(m)}" media="{q}" fetchpriority="high">'
        for v, m, q in ((tel, _misura(tel, box[0], sizes), "(max-width: 600px)"), (vs, pc, "(min-width: 600.02px)"))))


def img_url(slug: str, width: int = 1024) -> str:
    vs = versioni(slug)
    return next((p for w, _, p in vs if w >= width), vs[-1][2])


def og_image(slug: str) -> str:
    """Immagine 1200×630 per le anteprime nei social e in WhatsApp."""
    out = IMG_OUT / "og" / f"{slug}.jpg"
    out.parent.mkdir(exist_ok=True)
    src = REG[slug]["src"]
    if not out.exists() or out.stat().st_mtime < src.stat().st_mtime:
        im = Image.open(src).convert("RGB")
        target = 1200 / 630
        if im.width / im.height > target:
            w = round(im.height * target)
            x = (im.width - w) // 2
            im = im.crop((x, 0, x + w, im.height))
        else:
            h = round(im.width / target)
            y = (im.height - h) // 2
            im = im.crop((0, y, im.width, y + h))
        im.resize((1200, 630), Image.LANCZOS).save(out, "JPEG", quality=82, optimize=True, progressive=True)
    return SITE["base_url"] + f"img/og/{slug}.jpg"


# ── Helper per i testi ───────────────────────────────────────────────────
def wa(text: str = "") -> str:
    url = f"https://wa.me/{SITE['whatsapp']}"
    return url + ("?text=" + quote(text) if text else "")


def tel(number: str) -> str:
    return "tel:" + re.sub(r"[^+\d]", "", number)


def alt_of(slug: str) -> str:
    return REG[slug]["alt"] or SITE["name"]


def street_name(street: str) -> str:
    """"Viale Martiri d’Ungheria 1–5" → "Viale Martiri d’Ungheria"."""
    return re.sub(r"\s+\d[\d\s–-]*$", "", street)


def is_placeholder(value) -> bool:
    return isinstance(value, str) and "[" in value


def ok(value) -> bool:
    """Vero se il testo si può pubblicare: non è vuoto e non contiene parti da completare fra [parentesi]."""
    return bool(value) and (SITE.get("mostra_testi_mancanti", False) or not is_placeholder(value))


def pieno(items) -> list:
    """Solo gli elementi completi: un elemento con una parte fra [parentesi] resta nei dati ma non va online."""
    def full(x):
        vals = x.values() if isinstance(x, dict) else x if isinstance(x, (list, tuple)) else [x]
        return all(ok(v) or not is_placeholder(v) for v in vals)
    return [x for x in items if full(x)]


def da_completare() -> list[str]:
    """Elenco delle informazioni che mancano, scritto in src/da-completare.md a ogni costruzione."""
    out = []
    add = lambda cond, text: out.append(text) if cond else None
    add(not ok(SITE["palace"]["street"]), "Indirizzo di Palazzo Vacatello (site.json → palace.street): il ristorante La Ruota, al piano terra, è in Lungomare Cristoforo Colombo 36")
    add(not ok(SITE["cin_residence"]), "Codice CIN dell'Asterias Residence (site.json → cin_residence)")
    add(not ok(SITE["cin_palace"]), "Codice CIN dell'Asterias Palace Suites (site.json → cin_palace)")
    for r in ROOMS.values():
        add(not ok(r.get("price_from")), f"Prezzo di partenza: {r['name']} (rooms.json → price_from)")
    for r in HOME["palace_rooms"]:
        add(not ok(r.get("price_from")), f"Prezzo di partenza: Palace Suites, {r['name']} (home.json → palace_rooms → price_from)")
    add(not HOME.get("palace_story"), "Breve storia di Palazzo Vacatello (home.json → palace_story)")
    for label, res, pal in HOME["compare"]:
        add(not res or not pal, f"Confronto tra le strutture, riga \"{label}\": manca il testo di {'Residence' if not res else 'Palace Suites'} (home.json → compare)")
    for o in HOME["offers"]:
        add(bool(len(pieno([o])) == 0), f"Offerta \"{o['tag']}\": titolo, descrizione e validità (home.json → offers)")
    for f in HOME["faq"]:
        add(is_placeholder(f["a"]), f"Domanda frequente: {f['q']} (home.json → faq)")
    add(is_placeholder(SITE["cta"]["text"]), "Vantaggio per chi prenota in anticipo: data e vantaggio (site.json → cta.text)")
    out += ["Foto delle camere delle Palace Suites (ora ci sono le vedute: mare, castello, palazzo)"]
    return out


DA_CONFERMARE = [
    "CIN e CIR dell'Asterias Residence, ragione sociale, sede e P.IVA: presi dal sito attuale appartamentipizzocalabro.it",
    "Check-in 14:00–22:00 e check-out entro le 10:00, pagamenti accettati, animali non ammessi, piscina chiusa in inverno: presi dalla scheda su Booking.com",
    "Punteggi 9,2 su Booking.com e 4,7 su Tripadvisor: letti il 23 dicembre 2026",
    "Storia di Palazzo Vacatello: dall'articolo di Orlando Accetta pubblicato su pizzocalabro.it",
]


def pins_json() -> Markup:
    """Dati dei punti sulla mappa della home, letti da js/site.js."""
    out = []
    for p in HOME["pins"]:
        item = CUR.deep({k: p[k] for k in ("name", "kind", "text", "href", "cta")})
        if p.get("img"):
            vs = [v for v in versioni(p["img"]) if v[0] <= 1440] or versioni(p["img"])[:1]
            item.update(src=CUR.path(next((x for w, _, x in vs if w >= 768), vs[-1][2])),
                        srcset=CUR.srcset(", ".join(f"{x} {w}w" for w, _, x in vs)), w=vs[-1][0], h=vs[-1][1])
        out.append(item)
    return Markup(json.dumps(out, ensure_ascii=False).replace("</", "<\\/"))


def _ld(obj) -> str:
    return '<script type="application/ld+json">' + json.dumps(obj, ensure_ascii=False).replace("</", "<\\/") + "</script>"


def structured_data(page: dict) -> Markup:
    """Dati strutturati schema.org (Google li usa per capire strutture, percorsi e domande frequenti)."""
    base = page_url("index.html", CUR.code)
    blocks = []
    if page["out"] == "index.html":
        blocks.append({"@context": "https://schema.org", "@type": "WebSite", "name": SITE["name"], "url": base, "inLanguage": CUR.code})
        for key, out, img_slug in (("residence", "residence.html", "residence-piscina"), ("palace", "palace-suites.html", "pizzo-panorama")):
            s = SITE[key]
            addr = {"@type": "PostalAddress", "addressLocality": s["city"], "addressRegion": s["province"], "addressCountry": "IT"}
            if not is_placeholder(s.get("street")):
                addr["streetAddress"] = s["street"]
            if s.get("postal_code"):
                addr["postalCode"] = s["postal_code"]
            biz = {"@context": "https://schema.org", "@type": "LodgingBusiness", "name": s["name"], "url": base + out,
                   "image": og_image(img_slug), "telephone": re.sub(r"[^+\d]", "", SITE["phone"]), "email": SITE["email"],
                   "address": addr, "numberOfRooms": s["rooms"], "sameAs": [SITE["instagram"], SITE["facebook"]]}
            if key == "residence":
                biz["amenityFeature"] = [{"@type": "LocationFeatureSpecification", "name": n, "value": True}
                                         for n in ("Piscina esterna", "Spa privata", "Parcheggio gratuito", "Wi-Fi gratuito", "Giardino e bar")]
            blocks.append(biz)
    elif page.get("crumbs"):
        items = [{"@type": "ListItem", "position": 1, "name": "Home", "item": base}]
        for i, (label, href) in enumerate(page["crumbs"], start=2):
            items.append({"@type": "ListItem", "position": i, "name": label, "item": base + (href or page["out"])})
        blocks.append({"@context": "https://schema.org", "@type": "BreadcrumbList", "itemListElement": items})
    if page["out"] == "prenota.html":
        qa = [{"@type": "Question", "name": f["q"], "acceptedAnswer": {"@type": "Answer", "text": f["a"]}}
              for f in HOME["faq"] if not is_placeholder(f["a"])]
        if qa:
            blocks.append({"@context": "https://schema.org", "@type": "FAQPage", "mainEntity": qa})
    return Markup("\n".join(_ld(CUR.deep(b)) for b in blocks))


# ── Prenotazioni online (spa e barca) e virtual tour ─────────────────────
APPS = SITE["prenotazioni_online"]
API_RE = re.compile(r"^https://script\.google\.com/macros/s/[^/]+/exec$")


def online(key: str) -> dict:
    """Stato del pulsante "Prenota online": nascosta, prova o attiva (vedi site.json)."""
    a = APPS[key]
    stato = a.get("stato", "nascosta")
    if CUR.code not in a.get("lingue", ["it"]):  # l'app non parla questa lingua: si prenota su WhatsApp
        stato = "nascosta"
    return {"visible": stato in ("prova", "attiva"), "live": stato == "attiva", "test": stato == "prova",
            "url": a["cartella"], "nome": a["nome"]}


def tour(key: str) -> dict:
    """Virtual tour Matterport: pagina pubblica e indirizzo da incorporare nel sito."""
    url = SITE["virtual_tour"].get(key, "")
    m = re.search(r"(?:space/|[?&]m=)([A-Za-z0-9]+)", url)
    if not m:
        return {"url": "", "embed": ""}
    return {"url": url, "embed": f"https://my.matterport.com/show/?m={m.group(1)}&play=1&lang={CUR.code}&qs=1"}


def build_apps() -> list[str]:
    """Scrive nelle app di prenotazione l'indirizzo del Foglio Google, l'indirizzo pubblico e il noindex."""
    notes = []
    for key, a in APPS.items():
        if key.startswith("_"):
            continue
        path = ROOT / a["cartella"] / "index.html"
        text = path.read_text(encoding="utf-8")
        api = a.get("api_url", "").strip()
        if api and not API_RE.match(api):
            notes.append(f"{key}: api_url non valido (deve iniziare con https://script.google.com/macros/s/ e finire con /exec)")
            api = ""
        if a.get("stato") == "attiva" and not api:
            notes.append(f"{key}: è \"attiva\" ma manca api_url, quindi l'app resta in modalità prova")
        public = SITE["base_url"] + a["cartella"]
        new = re.sub(r'API_URL: "[^"]*"', f'API_URL: "{api}"', text, count=1)
        new = re.sub(r'PUBLIC_URL: "[^"]*"', f'PUBLIC_URL: "{public}"', new, count=1)
        robots = "index, follow" if SITE["indexable"] and a.get("stato") == "attiva" else "noindex, nofollow"
        new = re.sub(r'<meta name="robots" content="[^"]*">', f'<meta name="robots" content="{robots}">', new, count=1)
        if new != text:
            path.write_text(new, encoding="utf-8")
    return notes


def asset_version(path: str) -> str:
    p = ROOT / path
    return path + "?v=" + hashlib.sha1(p.read_bytes()).hexdigest()[:8]


def folder_version(folder: str) -> str:
    """Impronta di una cartella: cambia quando cambia un file, così il browser non usa copie vecchie."""
    h = hashlib.sha1()
    for p in sorted((ROOT / folder).iterdir()):
        h.update(p.name.encode() + p.read_bytes())
    return h.hexdigest()[:8]


# ── Pagine ───────────────────────────────────────────────────────────────
def build_pages() -> list[dict]:
    """Scrive tutte le pagine in tutte le lingue. Ogni elemento restituito ha anche "lang" e "path"."""
    global CUR
    env = Environment(loader=FileSystemLoader(SRC / "templates"), undefined=StrictUndefined,
                      autoescape=True, trim_blocks=True, lstrip_blocks=True)
    today = _dt.date.today()
    env.filters["street_name"] = street_name
    env.filters["senza"] = lambda x: re.sub(r"\s*\[[^\]]*\]", "", x).strip()  # toglie la parte da completare
    env.globals.update(rooms=ROOMS, home=HOME, img=img, preload=preload, hero_box=hero_box, img_url=img_url, t=t, lingue_pagina=lingue_pagina, testi_js=testi_js,
                       og_image=og_image, alt_of=alt_of, wa=wa, tel=tel, ok=ok, pieno=pieno, v=asset_version, year=today.year,
                       pins_json=pins_json, volo_v=folder_version("img/volo"), structured_data=structured_data, online=online, tour=tour,
                       pages={p["out"]: p for p in PAGES})
    built = []
    for code, L in LINGUE.items():
        CUR = DIZIONARI[code]
        site = {**SITE, "booking_url": SITE["booking_url"].replace("lang=it", "lang=" + L["prenotazione"])}
        folder = ROOT if code == "it" else ROOT / code
        folder.mkdir(exist_ok=True)
        for page in PAGES:
            if code != "it" and not page.get("lingue", True):
                continue
            tpl = env.get_template(page["template"])
            ctx = {"page": page, "site": site, "lang": code, "L": L, "canonical": page_url(page["out"], code)}
            if page.get("room"):
                ctx["room"] = ROOMS[page["room"]]
                ctx["room_key"] = page["room"]
            html_out = CUR.page(tpl.render(**ctx), page["out"])
            html_out = re.sub(r"\n\s*\n+", "\n", html_out)  # niente righe vuote ripetute
            (folder / page["out"]).write_text(html_out, encoding="utf-8")
            built.append({**page, "lang": code, "path": page["out"] if code == "it" else f"{code}/{page['out']}"})
    CUR = DIZIONARI["it"]
    return built


def build_meta(pages: list[dict]) -> None:
    base = SITE["base_url"]
    today = _dt.date.today().isoformat()
    sm = ['<?xml version="1.0" encoding="UTF-8"?>',
          '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">']
    for p in pages:
        if not p.get("sitemap", True):
            continue
        alt = "".join(f'<xhtml:link rel="alternate" hreflang="{c}" href="{html.escape(page_url(p["out"], c))}"/>' for c in LINGUE)
        sm.append(f"  <url><loc>{html.escape(page_url(p['out'], p['lang']))}</loc><lastmod>{today}</lastmod>{alt}</url>")
    for key, a in APPS.items():
        if not key.startswith("_") and a.get("stato") == "attiva":
            sm.append(f"  <url><loc>{html.escape(base + a['cartella'])}</loc><lastmod>{today}</lastmod></url>")
    sm.append("</urlset>")
    (ROOT / "sitemap.xml").write_text("\n".join(sm) + "\n", encoding="utf-8")
    robots = ("User-agent: *\nAllow: /\n\nSitemap: " + base + "sitemap.xml\n") if SITE["indexable"] \
        else "# Anteprima: il sito non va indicizzato finché non è online sul dominio definitivo\nUser-agent: *\nDisallow: /\n"
    (ROOT / "robots.txt").write_text(robots, encoding="utf-8")


# ── Controlli ────────────────────────────────────────────────────────────
def check(pages: list[dict]) -> int:
    errors = 0
    names = {p["path"] for p in pages}
    for p in pages:
        path = ROOT / p["path"]
        text = path.read_text(encoding="utf-8")
        refs = re.findall(r'(?:href|src)="([^"#?]+)', text) + [x for x in re.findall(r'srcset="([^"]+)"', text) if not x.startswith("data:")]
        for ref in refs:
            for part in [x.strip().split(" ")[0] for x in ref.split(",")]:
                if not part or re.match(r"^(https?:|mailto:|tel:|data:|//)", part):
                    continue
                if not (path.parent / part).exists():
                    print(f"  ✗ {p['path']}: risorsa mancante {part}")
                    errors += 1
        for anchor in re.findall(r'href="#([^"]+)"', text):
            if f'id="{anchor}"' not in text:
                print(f"  ✗ {p['path']}: ancora #{anchor} inesistente")
                errors += 1
        if text.count("<h1") != 1:
            print(f"  ✗ {p['path']}: ci sono {text.count('<h1')} titoli h1")
            errors += 1
        for m in re.findall(r"<img(?![^>]*\balt=)[^>]*>", text):
            print(f"  ✗ {p['path']}: immagine senza alt {m[:80]}")
            errors += 1
        for name in re.findall(r'href="([a-z0-9-]+\.html)"', text):
            if name not in names if p["lang"] == "it" else f"{p['lang']}/{name}" not in names:
                print(f"  ✗ {p['path']}: link a pagina inesistente {name}")
                errors += 1
    for code, d in DIZIONARI.items():
        for k, where in d.missing.items():
            print(f"  ✗ {code}: manca la traduzione di «{k[:110]}» ({where})")
            errors += 1
    print("Controlli:", "tutto a posto" if not errors else f"{errors} problemi")
    return errors


def main() -> int:
    build_images()
    pages = build_pages()
    build_meta(pages)
    todo = da_completare()
    (SRC / "da-completare.md").write_text("# Informazioni da completare\n\nQueste parti restano nascoste sul sito finché non ci sono i dati veri.\n\n"
                                          + "\n".join(f"- {x}" for x in todo)
                                          + "\n\n# Dati già online, da confermare\n\n" + "\n".join(f"- {x}" for x in DA_CONFERMARE) + "\n", encoding="utf-8")
    print(f"Da completare: {len(todo)} informazioni (src/da-completare.md)")
    for note in build_apps():
        print("  ! prenotazioni " + note)
    tolte = pulisci_immagini()
    if tolte:
        print(f"Tolte {tolte} immagini che nessuna pagina usa più")
    print(f"Costruite {len(pages)} pagine in {len(LINGUE)} lingue, {sum(n.endswith('.webp') for n in USATE)} immagini WebP.")
    for code, d in DIZIONARI.items():
        old = [k for k in d.words if k not in d.used and "€ 0" not in k]
        if d.missing or old:
            print(f"  {code}: {len(d.missing)} testi da tradurre, {len(old)} traduzioni non più usate")
    if "--check" in sys.argv:
        return 1 if check(pages) else 0
    return 0


if __name__ == "__main__":
    sys.exit(main())
