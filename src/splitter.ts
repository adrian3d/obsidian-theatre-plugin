/**
 * Découpe une pièce de théâtre (un seul fichier Markdown)
 * en une arborescence dossiers/fichiers dans le vault.
 *
 * Structure générée :
 *
 *   Titre de la pièce/
 *     index.md              ← UN seul index, à la racine de la pièce
 *     Acte I - Titre/
 *       Scène 1 - La chambre.md
 *       Scène 2 - Le couloir.md
 *     Acte II - Le dénouement/
 *       Scène 1 - La salle du trône.md
 */

import { App, Notice, TFile, TFolder, normalizePath } from 'obsidian';
import { parseDocument, splitFrontmatter } from './parser';
import { syncPlayIndex } from './play-ops';
import type { Block } from './types';

interface SceneSection { title: string; blocks: Block[] }
interface ActSection   { title: string; preamble: Block[]; scenes: SceneSection[] }

function sanitize(name: string): string {
  return name.replace(/[\\/:*?"<>|#\[\]]/g, '-').trim();
}

function renderBlocks(blocks: Block[]): string {
  return blocks.map(b => b.raw).join('\n').trim();
}

async function ensureFolder(app: App, path: string): Promise<void> {
  const existing = app.vault.getAbstractFileByPath(path);
  if (existing instanceof TFolder) return;
  if (existing) throw new Error(`${path} existe déjà en tant que fichier.`);
  await app.vault.createFolder(path);
}

async function writeFile(app: App, path: string, content: string): Promise<void> {
  const existing = app.vault.getAbstractFileByPath(path);
  if (existing instanceof TFile) await app.vault.modify(existing, content);
  else                           await app.vault.create(path, content);
}

export async function splitPlayIntoFiles(app: App, file: TFile): Promise<void> {
  const { frontmatter, body } = splitFrontmatter(await app.vault.read(file));
  const blocks  = parseDocument(body);

  const hasActs   = blocks.some(b => b.type === 'act');
  const hasScenes = blocks.some(b => b.type === 'scene');

  if (!hasActs && !hasScenes) {
    new Notice('Aucun acte (##) ni scène (###) trouvé dans le document.');
    return;
  }

  // ---- Parse structure ------------------------------------------------
  const titleBlock = blocks.find(b => b.type === 'title');
  const playTitle  = sanitize(titleBlock?.text ?? file.basename);
  const displayTitle = titleBlock?.text ?? playTitle;

  const preamble: Block[] = [];
  const acts: ActSection[] = [];
  const rootScenes: SceneSection[] = [];
  let curAct:   ActSection   | null = null;
  let curScene: SceneSection | null = null;

  const flushScene = () => {
    if (!curScene) return;
    (curAct ? curAct.scenes : rootScenes).push(curScene);
    curScene = null;
  };
  const flushAct = () => {
    flushScene();
    if (curAct) { acts.push(curAct); curAct = null; }
  };

  for (const block of blocks) {
    if (block.type === 'title') { preamble.push(block); continue; }
    if (block.type === 'act')   { flushAct(); curAct = { title: sanitize(block.text), preamble: [], scenes: [] }; continue; }
    if (block.type === 'scene') { flushScene(); curScene = { title: sanitize(block.text), blocks: [block] }; continue; }
    if (curScene)    { curScene.blocks.push(block); }
    else if (curAct) { curAct.preamble.push(block); }
    else             { preamble.push(block); }
  }
  flushAct();

  // ---- Create folder structure ----------------------------------------
  const base       = file.parent?.path ? file.parent.path + '/' : '';
  const playFolder = normalizePath(`${base}${playTitle}`);

  await ensureFolder(app, playFolder);

  // ---- index.md (racine uniquement) : le frontmatter de la pièce y est reporté
  let indexMd = frontmatter ? `${frontmatter}\n\n# ${displayTitle}\n\n` : `# ${displayTitle}\n\n`;
  const preContent = renderBlocks(preamble.filter(b => b.type !== 'title'));
  if (preContent) indexMd += preContent + '\n\n';

  for (const act of acts) {
    const actFolder = normalizePath(`${playFolder}/${act.title}`);
    await ensureFolder(app, actFolder);

    // Titre de l'acte dans l'index : syncPlayIndex y ajoute ensuite les liens des scènes
    indexMd += `## ${act.title}\n\n`;

    // Preamble de l'acte (texte entre ## et la première ###) inclus dans l'index
    const actPre = renderBlocks(act.preamble);
    if (actPre) indexMd += actPre + '\n\n';

    if (act.scenes.length > 0) {
      for (const scene of act.scenes) {
        const scenePath = normalizePath(`${actFolder}/${scene.title}.md`);
        await writeFile(app, scenePath, renderBlocks(scene.blocks));
      }
    } else {
      // Acte sans scènes : son texte reste dans son dossier, que l'assemblage lit à la place des scènes.
      await writeFile(app, normalizePath(`${actFolder}/index.md`), `## ${act.title}\n\n${actPre}`.trim());
    }

    indexMd += '\n';
  }

  // Scènes hors acte (pièce sans actes, ou scènes avant le premier acte) : à la racine
  for (const scene of rootScenes) {
    await writeFile(app, normalizePath(`${playFolder}/${scene.title}.md`), renderBlocks(scene.blocks));
  }

  await writeFile(app, normalizePath(`${playFolder}/index.md`), indexMd.trim());
  const folder = app.vault.getAbstractFileByPath(playFolder);
  if (folder instanceof TFolder) await syncPlayIndex(app, folder);

  const sceneCount = rootScenes.length + acts.reduce((n, a) => n + a.scenes.length, 0);
  new Notice(`✅ Pièce découpée dans « ${playTitle}/ » (${acts.length} acte(s), ${sceneCount} scène(s))`);
}
