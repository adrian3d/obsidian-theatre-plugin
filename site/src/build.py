import re
import struct
from pathlib import Path

SITE = Path(__file__).resolve().parent.parent
PAGES_DIR = SITE / 'src' / 'pages'

PAGES = [
    ('index', 'Accueil', ''),
    ('installer', 'Installer et régler', 'Mettre le plugin dans votre coffre, puis le régler à votre façon d’écrire.'),
    ('commencer', 'Commencer une pièce', 'Le format d’écriture, et une nouvelle pièce prête à remplir en quelques secondes.'),
    ('ecrire', 'Écrire au clavier', 'Répliques, vers et didascalies sans quitter le clavier : le plugin devine la suite.'),
    ('verifier', 'Relire et corriger', 'Les fautes de nom et les répliques mal formées sautent aux yeux, et se corrigent dans toute la pièce.'),
    ('structurer', 'Organiser la pièce', 'Un fichier par scène, des scènes ajoutées ou déplacées sans renuméroter à la main, et la pièce relue d’un seul tenant.'),
    ('personnages', 'Personnages et carnet', 'Une fiche par personnage, tenue à jour par la pièce elle-même, et un carnet pour tout le reste.'),
    ('relations', 'Relations entre personnages', 'Les liens qui ne changent pas, les rapports qui évoluent de scène en scène, et quatre façons de les voir.'),
    ('suivre', 'Notes et statistiques', 'Les notes de l’auteur, le temps de parole, la présence en scène et l’objectif d’écriture du jour.'),
    ('versions', 'Versions de la pièce', 'Figer la pièce avant une lecture, puis voir ce qui a changé depuis.'),
    ('exporter', 'Exporter en PDF et ODT', 'Un manuscrit, une édition, un tapuscrit ou un cahier de régie, à partir du même texte.'),
    ('reference', 'Aide-mémoire', 'Toutes les commandes, les raccourcis, les réglages, et les réponses aux questions fréquentes.'),
]


def webp_size(path: Path) -> tuple[int, int]:
    data = path.read_bytes()[:30]
    chunk = data[12:16]
    if chunk == b'VP8X':
        return 1 + int.from_bytes(data[24:27], 'little'), 1 + int.from_bytes(data[27:30], 'little')
    if chunk == b'VP8L':
        bits = int.from_bytes(data[21:25], 'little')
        return (bits & 0x3FFF) + 1, ((bits >> 14) & 0x3FFF) + 1
    w, h = struct.unpack('<HH', data[26:30])
    return w & 0x3FFF, h & 0x3FFF


def figure(match: re.Match) -> str:
    parts = [p.strip() for p in match.group(1).split('|')]
    name, caption = parts[0], parts[1] if len(parts) > 1 else ''
    cls = f' class="{parts[2]}"' if len(parts) > 2 and parts[2] else ''
    image = SITE / 'img' / f'{name}.webp'
    if not image.exists():
        raise SystemExit(f'Image absente : {image}')
    w, h = webp_size(image)
    alt = re.sub(r'<[^>]+>', '', caption).split('.')[0]
    cap = f'\n  <figcaption>{caption}</figcaption>' if caption else ''
    return (f'<figure{cls}>\n  <img src="img/{name}.webp" width="{w // 2}" height="{h // 2}" '
            f'alt="{alt}" loading="lazy">{cap}\n</figure>')


def headings(body: str) -> tuple[str, list[tuple[str, str]]]:
    toc = []

    def anchor(m: re.Match) -> str:
        level, ident, text = m.group(1), m.group(2), m.group(3)
        if level == '2':
            toc.append((ident, re.sub(r'<[^>]+>', '', text)))
        return f'<h{level} id="{ident}">{text}<a class="anchor" href="#{ident}" aria-label="Lien vers cette section">#</a></h{level}>'

    return re.sub(r'<h([23]) id="([^"]+)">(.*?)</h\1>', anchor, body), toc


def nav(current: str) -> str:
    items = '\n'.join(
        f'      <li><a href="{slug}.html"{" aria-current=\"page\"" if slug == current else ""}>{title}</a></li>'
        for slug, title, _ in PAGES)
    return f'''<nav class="site-nav" aria-label="Chapitres">
    <a class="brand" href="index.html">🎭 Théâtre Writer<small>Guide d’utilisation</small></a>
    <ol>
{items}
    </ol>
    <p class="nav-foot">Captures réalisées dans Obsidian avec la pièce de démonstration « La Dernière Lumière ».</p>
  </nav>'''


def pager(i: int) -> str:
    links = []
    if i > 0:
        slug, title, _ = PAGES[i - 1]
        links.append(f'<a class="prev" href="{slug}.html"><small>← Précédent</small>{title}</a>')
    if i < len(PAGES) - 1:
        slug, title, _ = PAGES[i + 1]
        links.append(f'<a class="next" href="{slug}.html"><small>Suivant →</small>{title}</a>')
    return '<div class="pager">' + ''.join(links) + '</div>'


def build() -> None:
    for i, (slug, title, lede) in enumerate(PAGES):
        body = (PAGES_DIR / f'{slug}.html').read_text()
        body = re.sub(r'\{\{img (.+?)\}\}', figure, body, flags=re.S)
        body, toc = headings(body)
        head = '' if slug == 'index' else f'<h1>{title}</h1>\n    <p class="lede">{lede}</p>\n    '
        toc_html = ''
        if len(toc) > 2:
            entries = ''.join(f'<li><a href="#{a}">{t}</a></li>' for a, t in toc)
            toc_html = f'<div class="toc"><strong>Dans ce chapitre</strong><ul>{entries}</ul></div>\n'
        page_title = 'Théâtre Writer — Guide d’utilisation' if slug == 'index' else f'{title} — Théâtre Writer'
        html = f'''<!doctype html>
<html lang="fr">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>{page_title}</title>
  <link rel="stylesheet" href="style.css">
</head>
<body>
  {nav(slug)}
  <main>
    {head}{toc_html}{body.strip()}
    {pager(i)}
  </main>
  <script src="site.js"></script>
</body>
</html>
'''
        (SITE / f'{slug}.html').write_text(html)
    print(f'{len(PAGES)} pages générées dans {SITE}')


build()
