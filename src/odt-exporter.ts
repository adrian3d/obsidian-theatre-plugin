import { exportDoneNotice } from './export-notice';
import type { ExportContext } from './export-context';
import { applyLayout, DEFAULT_LAYOUT } from './layout';
import { laidToOdtBody } from './odt/body';
import { content, manifest, meta, mimetype, settings } from './odt/package';
import { styles } from './odt/styles';
import { buildScript, type ExportOptions } from './script';
import { frenchTypography } from './typography';
import { createZip } from './zip-writer';

const DEFAULT_OPTIONS: ExportOptions = {
  includeCharacterList: false, characterListOrder: 'appearance', includeSceneCast: false, frenchTypography: false,
  layout: DEFAULT_LAYOUT,
};

/**
 * Le fichier ODT en mémoire : une archive ZIP dont `mimetype` est la première entrée, non compressée
 * (exigence d'OpenDocument pour reconnaître le format).
 */
export function odtArchive(ctx: ExportContext, author: string, options: ExportOptions = DEFAULT_OPTIONS): Uint8Array {
  const items   = applyLayout(buildScript(ctx.raw, ctx.cast, options, ctx.author), options.layout);
  const hasActs = items.some(item => item.kind === 'act');
  // Le titre des métadonnées suit la typographie du document, sinon LibreOffice afficherait deux graphies.
  const title   = options.frenchTypography ? frenchTypography(ctx.title) : ctx.title;
  return createZip([
    { name: 'mimetype',              data: mimetype(),                               compress: false },
    { name: 'META-INF/manifest.xml', data: manifest(),                               compress: true  },
    { name: 'meta.xml',              data: meta(title, author),                      compress: true  },
    { name: 'settings.xml',          data: settings(),                               compress: true  },
    { name: 'styles.xml',            data: styles(options.layout, hasActs),          compress: true  },
    { name: 'content.xml',           data: content(laidToOdtBody(items, options.layout)), compress: true },
  ]);
}

/** Écrit l'ODT sur le disque, hors du coffre si besoin ; l'extension .odt est ajoutée ou corrigée. */
export async function writeOdt(ctx: ExportContext, outputAbsPath: string, author: string, options: ExportOptions = DEFAULT_OPTIONS): Promise<void> {
  const fs   = require('fs') as typeof import('fs');
  const path = require('path') as typeof import('path');

  const finalPath = outputAbsPath.replace(/\.odt$/i, '') + '.odt';
  fs.mkdirSync(path.dirname(finalPath), { recursive: true });
  fs.writeFileSync(finalPath, Buffer.from(odtArchive(ctx, author, options)));
  exportDoneNotice('odt', finalPath);
}
