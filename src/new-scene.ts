import type { App, TFile, TFolder } from 'obsidian';
import { resolvePlay, sortedMdFiles } from './assembler';
import { sceneNumberOf, withSceneNumber } from './numbering';
import { makeRoomAfter, numberedScenes, syncPlayIndex } from './play-ops';
import { freeNotePath } from './new-play';

export interface NewSceneSpec {
  name:        string;
  stage:       string;
  /** Premier personnage à parler ; '' : aucun. */
  character:   string;
  insertAfter: boolean;
}

/** Scène active et numéro qu'aura la nouvelle scène si elle est insérée juste après. */
export interface SceneAnchor {
  file:   TFile;
  number: number;
}

/** Contenu d’un fichier de scène : le nom du fichier porte le titre, sans le dupliquer en `###`. */
export function sceneMarkdown(spec: Pick<NewSceneSpec, 'name' | 'stage' | 'character'>): string {
  let md = '';
  if (spec.stage) md += `*${spec.stage}*\n\n`;
  if (spec.character) md += `**${spec.character} :** `;
  return md;
}

export function suggestSceneName(folder: TFolder): string {
  const numbers = sortedMdFiles(folder).map(f => sceneNumberOf(f.basename) ?? 0).filter(n => n > 0);
  return `Scène ${numbers.length > 0 ? Math.max(...numbers) + 1 : 1}`;
}

/** Scène active de ce dossier, si d'autres scènes la suivent (sinon « après » = « à la fin »). */
export function sceneToFollow(app: App, folder: TFolder): SceneAnchor | null {
  const active = app.workspace.getActiveFile();
  if (!active || active.parent !== folder) return null;
  const scenes = numberedScenes(folder);
  const i = scenes.indexOf(active);
  return i === -1 || i === scenes.length - 1 ? null : { file: active, number: i + 2 };
}

export async function createScene(app: App, folder: TFolder, spec: NewSceneSpec, after: SceneAnchor | null): Promise<TFile> {
  let name = spec.name;
  if (spec.insertAfter && after) {
    const n = await makeRoomAfter(app, folder, after.file);
    name = sceneNumberOf(name) === null ? `Scène ${n} - ${name}` : withSceneNumber(name, n)!;
  }

  const file = await app.vault.create(freeNotePath(app, folder.path, name), sceneMarkdown({ ...spec, name }));
  const root = resolvePlay(app, file).root;
  if (root) await syncPlayIndex(app, root);
  return file;
}
