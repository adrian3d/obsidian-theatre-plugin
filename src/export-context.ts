import { App, TFile } from 'obsidian';
import { parseDocument } from './parser';
import { assemblePlay, playTitle, resolvePlay } from './assembler';
import { parseCast, type CastMember } from './cast';

// Retire les caractères interdits dans un nom de fichier
function sanitizeFilename(name: string): string {
  return name.replace(/[\\/:*?"<>|#\[\]]/g, '-').replace(/\s+/g, ' ').trim();
}

/** Contexte transmis à la modale d'export, puis à writeOdt() ou writePdf(). */
export interface ExportContext {
  raw: string;
  title: string;
  cast: CastMember[];
  defaultFilename: string; // sans extension
  outputDir: string;       // chemin vault du dossier de destination
}

/**
 * Phase 1 — Collecte les données (pièce assemblée ou fichier seul)
 * et calcule le nom de fichier par défaut.
 * N'écrit rien sur disque.
 */
export async function prepareExport(app: App, file: TFile): Promise<ExportContext> {
  const play = resolvePlay(app, file);
  const cast = play.castFile
    ? parseCast(app.metadataCache.getFileCache(play.castFile)?.frontmatter?.personnages)
    : [];

  if (play.root) {
    const title = await playTitle(app, play.root);
    return {
      raw:             await assemblePlay(app, play.root),
      title,
      cast,
      defaultFilename: sanitizeFilename(title || play.root.name),
      outputDir:       play.root.path,
    };
  }

  const raw   = await app.vault.read(file);
  const title = parseDocument(raw).find(b => b.type === 'title')?.text ?? file.basename;
  return {
    raw,
    title,
    cast,
    defaultFilename: sanitizeFilename(title || file.basename),
    outputDir:       file.parent?.path ?? '',
  };
}
