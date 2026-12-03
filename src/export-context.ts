import { App, TFile } from 'obsidian';
import { parseDocument } from './parser';
import { assemblePlay, editorContent, playEntryFile, playTitle, resolvePlayFrom } from './assembler';
import { parseCast, type CastMember } from './cast';
import { saveOpenViews } from './play-ops';

// Retire les caractères interdits dans un nom de fichier
function sanitizeFilename(name: string): string {
  return name.replace(/[\\/:*?"<>|#\[\]]/g, '-').replace(/\s+/g, ' ').trim();
}

/** Contexte transmis à la modale d'export, puis à l'exporteur du format choisi (`PlayWriter`). */
export interface ExportContext {
  raw: string;
  title: string;
  cast: CastMember[];
  /** Propriété `auteur:` de la pièce ; '' si elle n'en a pas. */
  author: string;
  defaultFilename: string; // sans extension
  outputDir: string;       // chemin vault du dossier de destination
}

/**
 * Phase 1 — Collecte les données (pièce assemblée ou fichier seul)
 * et calcule le nom de fichier par défaut. Le texte est celui des éditeurs ouverts, comme pour
 * une version : les dernières secondes de frappe ne sont pas encore sur le disque.
 */
export async function prepareExport(app: App, from: TFile): Promise<ExportContext> {
  const file = playEntryFile(app, from);
  const play = resolvePlayFrom(app, file);
  const properties = play.castFile ? app.metadataCache.getFileCache(play.castFile)?.frontmatter : undefined;
  const cast   = parseCast(properties?.personnages);
  const author = typeof properties?.auteur === 'string' ? properties.auteur.trim() : '';

  if (play.root) {
    await saveOpenViews(app, play.files);
    const title = await playTitle(app, play.root);
    return {
      raw:             await assemblePlay(app, play.root),
      title,
      cast,
      author,
      defaultFilename: sanitizeFilename(title || play.root.name),
      outputDir:       play.root.path,
    };
  }

  const raw   = editorContent(app, file) ?? await app.vault.read(file);
  const title = parseDocument(raw).find(b => b.type === 'title')?.text ?? file.basename;
  return {
    raw,
    title,
    cast,
    author,
    defaultFilename: sanitizeFilename(title || file.basename),
    outputDir:       file.parent?.path ?? '',
  };
}
