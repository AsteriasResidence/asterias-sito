"""Le altre lingue del sito.

Le pagine si scrivono solo in italiano. Per ogni lingua c'è un dizionario in src/lingue/<codice>.json
("testo italiano": "traduzione") e il generatore ricava da lì /en/, /de/ e /fr/.

  • Un testo è un titolo, un paragrafo, la voce di un menu, il nome di un'immagine…
  • Le parti in corsivo restano scritte come <em>…</em>. I link e gli altri elementi dentro una frase
    diventano numeri: "Leggi la <1>cookie policy</1>". Nella traduzione i numeri si possono spostare, non togliere.
  • Se cambia un testo italiano, la sua traduzione va aggiornata: finché manca, sulla pagina resta l'italiano
    e `python3 src/build.py --check` lo segnala.
"""
from __future__ import annotations

import html
import json
import re
from pathlib import Path
from urllib.parse import quote, unquote

TOKEN = re.compile(r"<!--.*?-->|<script\b.*?</script>|<style\b.*?</style>|<svg\b.*?</svg>|<!DOCTYPE[^>]*>|<[^>]+>|[^<]+", re.S)
TAG = re.compile(r"<(/?)([a-zA-Z][a-zA-Z0-9]*)\b(.*?)(/?)>$", re.S)
# elementi che stanno dentro una frase: tutto il resto separa un testo dall'altro
INLINE = {"a", "abbr", "b", "bdi", "cite", "code", "em", "i", "img", "small", "span", "strong", "sub", "sup", "time", "br"}
VOID = {"img", "br"}
LITERAL = {"em", "strong", "b", "i", "small", "br", "sup", "sub"}  # senza attributi restano leggibili nella chiave
ATTRS = ("alt", "title", "aria-label", "placeholder")
META = re.compile(r'(?:name="description"|property="og:(?:title|description|image:alt)")')
LETTER = re.compile(r"[^\W\d_]")
ATTR = re.compile(r'([a-zA-Z_:][-\w:.]*)(?:="([^"]*)")?')


NUM = re.compile(r"\d+(?:[.,]\d+)*")


def squash(text: str) -> str:
    return re.sub(r"[ \t\r\n]+", " ", text).strip()


class Lingua:
    """Dizionario di una lingua, con il registro di quello che manca."""

    def __init__(self, code: str, folder: Path, same: list[str]):
        self.code = code
        self.italian = code == "it"
        self.root = "" if self.italian else "../"
        self.words: dict[str, str] = {}
        self.missing: dict[str, str] = {}
        self.used: set[str] = set()
        self.same = [re.compile(p) for p in same]
        path = folder / f"{code}.json"
        if not self.italian and path.exists():
            self.words = json.loads(path.read_text(encoding="utf-8"))
        self.shapes = {}  # stesse frasi con # al posto dei numeri
        for k in self.words:
            if NUM.search(k):
                self.shapes.setdefault(NUM.sub("#", k), k)

    def find(self, key: str) -> str | None:
        """La traduzione di una chiave. Se è cambiato solo un numero (prezzo, anno, quantità) riusa la stessa frase."""
        if key in self.words:
            self.used.add(key)
            return self.words[key]
        twin = self.shapes.get(NUM.sub("#", key)) if NUM.search(key) else None
        if not twin:
            return None
        old, new, out = NUM.findall(twin), NUM.findall(key), self.words[twin]
        if any(n not in old for n in NUM.findall(re.sub(r"</?\d+/?>", "", out))):
            return None
        self.used.add(twin)
        return re.sub(r"(</?\d+/?>)|" + NUM.pattern, lambda m: m[1] or new[old.index(m[0])], out)

    # ── testi ──────────────────────────────────────────────────────────
    def t(self, text: str, where: str = "") -> str:
        """Traduce un testo semplice (anche dai template e dai dati)."""
        key = squash(str(text))
        if self.italian or not LETTER.search(key):
            return text
        done = self.find(key)
        if done is not None:
            return done
        if any(p.fullmatch(key) for p in self.same):
            return text
        self.missing.setdefault(key, where)
        return text

    def deep(self, obj, skip=("href", "src", "srcset", "url", "@type", "@context", "item", "image", "telephone", "email", "sameAs",
                             "streetAddress", "addressLocality", "addressRegion", "addressCountry", "postalCode", "inLanguage")):
        """Traduce tutti i testi dentro un oggetto (dati strutturati, luoghi della mappa)."""
        if isinstance(obj, str):
            return self.t(obj, "dati")
        if isinstance(obj, list):
            return [self.deep(x, skip) for x in obj]
        if isinstance(obj, dict):
            return {k: v if k in skip else self.deep(v, skip) for k, v in obj.items()}
        return obj

    # ── pagine ─────────────────────────────────────────────────────────
    def page(self, source: str, name: str) -> str:
        """Traduce una pagina intera: testi, attributi, messaggi WhatsApp e percorsi dei file."""
        if self.italian:
            return source.replace(" data-tradotto", "")
        out: list[str] = []
        run: list[str] = []
        skip_tag, depth = "", 0  # dentro un elemento con data-tradotto (già nella lingua giusta)

        def flush():
            if run:
                out.append(self._run(run, name))
                run.clear()

        for tok in TOKEN.findall(source):
            m = TAG.match(tok) if tok.startswith("<") else None
            if skip_tag:
                if m and m[2].lower() == skip_tag:
                    depth += -1 if m[1] else 1
                out.append(tok)
                if depth == 0:
                    skip_tag = ""
                continue
            if m and not m[1]:
                tok = self._attrs(tok, name)
            if m and not m[1] and "data-tradotto" in m[3]:
                flush()
                out.append(tok.replace(" data-tradotto", ""))
                skip_tag, depth = m[2].lower(), 1
                continue
            inline = m and m[2].lower() in INLINE
            if inline or not tok.startswith("<") or tok.startswith("<svg"):
                run.append(tok)
            else:
                flush()
                out.append(tok)
        flush()
        page = "".join(out)
        if self.code in ("de", "fr"):  # in tedesco e in francese il simbolo va dopo: 70 €
            page = TOKEN.sub(lambda m: m[0] if m[0].startswith("<") else re.sub(r"€\s?(\d[\d.,]*)", "\\1\u00a0€", m[0]), page)
        return page

    def _run(self, toks: list[str], name: str) -> str:
        """Una sequenza di testo ed elementi in linea: la divide in frasi e le traduce."""
        # 1. coppie di elementi aperti e chiusi; quelli spaiati fanno da confine
        pair: dict[int, int] = {}
        stack: list[tuple[str, int]] = []
        for i, k in enumerate(toks):
            m = TAG.match(k) if k.startswith("<") and not k.startswith("<svg") else None
            if not m or m[2].lower() in VOID:
                continue
            tag = m[2].lower()
            if not m[1]:
                stack.append((tag, i))
            elif stack and stack[-1][0] == tag:
                j = stack.pop()[1]
                pair[j], pair[i] = i, j
        lone = [i for i, k in enumerate(toks) if self._is_tag(k) and i not in pair]
        out, a = [], 0
        for i in lone + [len(toks)]:
            out.append(self._phrase(toks, a, i, pair, name))
            if i < len(toks):
                out.append(toks[i])
            a = i + 1
        return "".join(out)

    @staticmethod
    def _is_tag(k: str) -> bool:
        m = TAG.match(k) if k.startswith("<") and not k.startswith("<svg") else None
        return bool(m) and m[2].lower() not in VOID

    def _phrase(self, toks, a, b, pair, name) -> str:
        """Traduce toks[a:b] togliendo prima gli involucri e le icone ai bordi."""
        text = lambda i: not toks[i].startswith("<")
        blank = lambda i: text(i) and not toks[i].strip()
        head, tail = [], []
        while a < b:
            if blank(a) or toks[a].startswith("<svg") or toks[a].startswith("<img"):
                head.append(toks[a]); a += 1
            elif blank(b - 1) or toks[b - 1].startswith("<svg") or toks[b - 1].startswith("<img"):
                b -= 1; tail.insert(0, toks[b])
            elif pair.get(a) == b - 1:
                head.append(toks[a]); a += 1; b -= 1; tail.insert(0, toks[b])
            else:
                break
        if a >= b:
            return "".join(head + tail)
        # elementi affiancati senza testo in mezzo (due pulsanti, tre recapiti): ognuno è un testo a sé
        i, parts, loose = a, [], False
        while i < b:
            if i in pair and pair[i] > i:
                parts.append((i, pair[i] + 1)); i = pair[i] + 1
            else:
                if text(i) and toks[i].strip():
                    loose = True
                parts.append((i, i + 1)); i += 1
        if not loose and len([p for p in parts if p[1] - p[0] > 1]) > 1:
            return "".join(head + [self._phrase(toks, x, y, pair, name) if y - x > 1 else toks[x] for x, y in parts] + tail)
        # 2. chiave leggibile, con i numeri al posto degli elementi che hanno attributi
        key, table, num, n = [], {}, {}, 0
        def lit(i):  # la chiusura segue l'apertura: <em class="x"> diventa <1>, e così </em>
            m = TAG.match(toks[min(i, pair.get(i, i))])
            return m and not m[3].strip() and m[2].lower() in LITERAL
        for i in range(a, b):
            k = toks[i]
            if text(i):
                key.append(html.unescape(k))
            elif lit(i):
                key.append(k)
            elif i in pair:
                if pair[i] > i:
                    n += 1
                    num[pair[i]] = n
                    table[f"<{n}>"], table[f"</{n}>"] = k, toks[pair[i]]
                    key.append(f"<{n}>")
                else:
                    key.append(f"</{num[i]}>")
            else:
                n += 1
                table[f"<{n}/>"] = k
                key.append(f"<{n}/>")
        source = "".join(key)
        lead = source[: len(source) - len(source.lstrip())]
        trail = source[len(source.rstrip()):]
        k = squash(source)
        plain = re.sub(r"</?\w+/?>", "", k)
        done = self.find(k) if LETTER.search(plain) else None
        if done is None:
            if LETTER.search(plain) and not any(p.fullmatch(squash(plain)) for p in self.same):
                self.missing.setdefault(k, name)
            return "".join(head + toks[a:b] + tail)
        left = [x for x in table if x not in done]
        if left:
            raise ValueError(f"{self.code}: nella traduzione di «{k}» mancano {' '.join(left)}")
        pieces = re.split(r"(</?\w+/?>)", done)
        body = "".join(table.get(p, p) if p.startswith("<") else html.escape(p, quote=False) for p in pieces)
        return "".join(head) + lead + body + trail + "".join(tail)

    def _attrs(self, tok: str, name: str) -> str:
        """Attributi visibili o letti ad alta voce, messaggi WhatsApp e percorsi relativi."""
        meta = tok.startswith("<meta") and META.search(tok)

        def one(m):
            key, val = m[1], m[2]
            if val is None:
                return m[0]
            if key in ATTRS or (meta and key == "content"):
                return f'{key}="{html.escape(self.t(html.unescape(val), name), quote=True)}"'
            if key in ("href", "action") and "wa.me/" in val and "?text=" in val:
                base, text = html.unescape(val).split("?text=", 1)
                return f'{key}="{html.escape(base + "?text=" + quote(self._keep_edge(unquote(text), name)), quote=True)}"'
            if key in ("href", "action") and val.startswith("mailto:") and "subject=" in val:
                base, text = html.unescape(val).split("subject=", 1)
                return f'{key}="{html.escape(base + "subject=" + quote(self.t(unquote(text), name)), quote=True)}"'
            if key in ("href", "src", "poster"):
                return f'{key}="{self.path(val)}"'
            if key in ("srcset", "imagesrcset"):
                return f'{key}="{self.srcset(val)}"'
            return m[0]

        head = re.match(r"<[a-zA-Z][a-zA-Z0-9]*", tok)[0]
        return head + ATTR.sub(one, tok[len(head):])

    def _keep_edge(self, text: str, name: str) -> str:
        """I messaggi finiscono spesso con uno spazio, dove l'ospite scrive le date: va conservato."""
        return self.t(text, name).rstrip() + text[len(text.rstrip()):]

    def path(self, p: str) -> str:
        """I file (img/, css/, js/…) stanno nella cartella principale; le pagine nella cartella della lingua."""
        if not p or re.match(r"^(?:[a-z][a-z0-9+.-]*:|//|#|/|\.\./)", p) or re.match(r"^[\w-]+\.html(?:[#?].*)?$", p):
            return p
        return self.root + p

    def srcset(self, value: str) -> str:
        return ", ".join(" ".join([self.path(x.split()[0])] + x.split()[1:]) for x in value.split(",") if x.strip())
