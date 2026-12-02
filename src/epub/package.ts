import { enc, x } from '../odt/xml';
import type { Chapter, TocEntry } from './book';

export interface BookMeta {
  /** URN du livre : une liseuse reconnaît un nouvel export de la même pièce. */
  id:       string;
  title:    string;
  author:   string;
  modified: Date;
}

export const STYLESHEET = 'style.css';

export function mimetype(): Uint8Array {
  return enc.encode('application/epub+zip');
}

export function container(): Uint8Array {
  return enc.encode(`<?xml version="1.0" encoding="UTF-8"?>
<container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container">
  <rootfiles>
    <rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/>
  </rootfiles>
</container>`);
}

/** `dcterms:modified` exige des secondes entières. */
const stamp = (d: Date) => d.toISOString().replace(/\.\d+Z$/, 'Z');

export function opf(meta: BookMeta, list: Chapter[]): Uint8Array {
  const items = list.map((c, i) => `    <item id="p${i + 1}" href="${c.file}" media-type="application/xhtml+xml"/>`).join('\n');
  const spine = list.map((_, i) => `    <itemref idref="p${i + 1}"/>`).join('\n');
  return enc.encode(`<?xml version="1.0" encoding="UTF-8"?>
<package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="uid" xml:lang="fr">
  <metadata xmlns:dc="http://purl.org/dc/elements/1.1/">
    <dc:identifier id="uid">${x(meta.id)}</dc:identifier>
    <dc:title>${x(meta.title)}</dc:title>
${meta.author ? `    <dc:creator>${x(meta.author)}</dc:creator>\n` : ''}    <dc:language>fr</dc:language>
    <meta property="dcterms:modified">${stamp(meta.modified)}</meta>
  </metadata>
  <manifest>
    <item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav"/>
    <item id="ncx" href="toc.ncx" media-type="application/x-dtbncx+xml"/>
    <item id="css" href="${STYLESHEET}" media-type="text/css"/>
${items}
  </manifest>
  <spine toc="ncx">
${spine}
  </spine>
</package>`);
}

export function xhtml(title: string, body: string): Uint8Array {
  return enc.encode(`<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE html>
<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops" xml:lang="fr" lang="fr">
<head>
<meta charset="utf-8"/>
<title>${x(title)}</title>
<link rel="stylesheet" type="text/css" href="${STYLESHEET}"/>
</head>
<body>
${body}
</body>
</html>`);
}

export function nav(title: string, entries: TocEntry[]): Uint8Array {
  const list = (level: TocEntry[], depth: number): string => {
    const pad = '  '.repeat(depth);
    return `${pad}<ol>\n${level.map(e => `${pad}  <li><a href="${x(e.href)}">${x(e.label)}</a>`
      + (e.children.length ? `\n${list(e.children, depth + 2)}\n${pad}  ` : '') + '</li>').join('\n')}\n${pad}</ol>`;
  };
  return xhtml(title, `<nav epub:type="toc" id="toc">\n<h1>Table des matières</h1>\n${list(entries, 0)}\n</nav>`);
}

/** Table des matières d'EPUB 2, pour les liseuses qui ne lisent pas encore `nav.xhtml`. */
export function ncx(meta: BookMeta, entries: TocEntry[]): Uint8Array {
  let order = 0;
  const points = (level: TocEntry[], depth: number): string => level.map(e => {
    const pad = '  '.repeat(depth);
    const no  = ++order;
    return `${pad}<navPoint id="n${no}" playOrder="${no}"><navLabel><text>${x(e.label)}</text></navLabel><content src="${x(e.href)}"/>`
      + (e.children.length ? `\n${points(e.children, depth + 1)}\n${pad}` : '') + '</navPoint>';
  }).join('\n');
  const depth = entries.some(e => e.children.length) ? 2 : 1;
  return enc.encode(`<?xml version="1.0" encoding="UTF-8"?>
<ncx xmlns="http://www.daisy.org/z3986/2005/ncx/" version="2005-1" xml:lang="fr">
  <head>
    <meta name="dtb:uid" content="${x(meta.id)}"/>
    <meta name="dtb:depth" content="${depth}"/>
    <meta name="dtb:totalPageCount" content="0"/>
    <meta name="dtb:maxPageNumber" content="0"/>
  </head>
  <docTitle><text>${x(meta.title)}</text></docTitle>
  <navMap>
${points(entries, 2)}
  </navMap>
</ncx>`);
}
