import { exportDoneNotice } from './export-notice';
import type { ExportContext } from './export-context';
import { applyLayout } from './layout';
import { laidToHtml } from './layout-html';
import { buildScript, type ExportOptions } from './script';
import { frenchTypography } from './typography';
import { createZip } from './zip-writer';
import { enc } from './odt/xml';
import { chapters, sections, toc } from './epub/book';
import { epubCss } from './epub/css';
import { container, mimetype, nav, ncx, opf, xhtml, STYLESHEET, type BookMeta } from './epub/package';

const crypto = require('crypto') as typeof import('crypto');

/** Même titre et même auteur, même identifiant : la liseuse remplace l'ancien export au lieu de l'ajouter. */
export function bookId(title: string, author: string): string {
  const hex = crypto.createHash('sha1').update(`${title}\n${author}`).digest('hex');
  return `urn:uuid:${hex.slice(0, 8)}-${hex.slice(8, 12)}-5${hex.slice(13, 16)}-${((parseInt(hex[16], 16) & 3) | 8).toString(16)}${hex.slice(17, 20)}-${hex.slice(20, 32)}`;
}

/**
 * Le livre en mémoire : une archive ZIP dont `mimetype` est la première entrée, non compressée,
 * comme pour l'ODT.
 */
export function epubArchive(ctx: ExportContext, author: string, options: ExportOptions, modified = new Date()): Uint8Array {
  const o     = options.layout;
  const items = applyLayout(buildScript(ctx.raw, ctx.cast, options, ctx.author), o);
  const title = options.frenchTypography ? frenchTypography(ctx.title) : ctx.title;
  const meta: BookMeta = { id: bookId(ctx.title, author), title, author, modified };
  const parts = chapters(sections(items, title), o.sceneNewPage);
  const entries = toc(parts);

  return createZip([
    { name: 'mimetype',               data: mimetype(),           compress: false },
    { name: 'META-INF/container.xml', data: container(),          compress: true },
    { name: 'OEBPS/content.opf',      data: opf(meta, parts),     compress: true },
    { name: 'OEBPS/nav.xhtml',        data: nav(title, entries),  compress: true },
    { name: 'OEBPS/toc.ncx',          data: ncx(meta, entries),   compress: true },
    { name: `OEBPS/${STYLESHEET}`,    data: enc.encode(epubCss(o)), compress: true },
    ...parts.map(part => ({
      name:     `OEBPS/${part.file}`,
      data:     xhtml(part.sections[0].label, part.sections
        .map(s => `<section id="${s.id}">\n${laidToHtml(s.items, o, false)}\n</section>`).join('\n')),
      compress: true,
    })),
  ]);
}

/** Écrit l'EPUB sur le disque, hors du coffre si besoin ; l'extension .epub est ajoutée ou corrigée. */
export async function writeEpub(ctx: ExportContext, outputAbsPath: string, author: string, options: ExportOptions): Promise<void> {
  const fs   = require('fs') as typeof import('fs');
  const path = require('path') as typeof import('path');

  const finalPath = outputAbsPath.replace(/\.epub$/i, '') + '.epub';
  fs.mkdirSync(path.dirname(finalPath), { recursive: true });
  fs.writeFileSync(finalPath, Buffer.from(epubArchive(ctx, author, options)));
  exportDoneNotice('epub', finalPath);
}
