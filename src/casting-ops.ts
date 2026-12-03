import { TFile, normalizePath, type App } from 'obsidian';
import { ensureFolder, resolvePlayFrom, sideFolderPath, type PlayInfo } from './assembler';
import { nameKey } from './cast';
import { CASTING_PAGE, castingPageMarkdown, isRoleKey } from './casting';
import { castingPages } from './casting-query';

function roleKeys(fm: Record<string, unknown>, role: string): string[] {
  return Object.keys(fm).filter(key => isRoleKey(key) && nameKey(key) === nameKey(role));
}

async function pageOrNew(app: App, from: TFile, pagePath: string | null): Promise<TFile> {
  const existing = pagePath ? app.vault.getAbstractFileByPath(pagePath) : null;
  if (existing instanceof TFile) return existing;
  const play   = resolvePlayFrom(app, from);
  const first  = castingPages(app, play)[0];
  if (first) return first;
  const carnet = sideFolderPath(play, 'Carnet');
  await ensureFolder(app, carnet);
  return app.vault.create(normalizePath(`${carnet}/${CASTING_PAGE}.md`), castingPageMarkdown());
}

/** Écrit le comédien du rôle dans la page de l'hypothèse, créée au premier rôle attribué ; un nom vide retire le rôle. */
export async function assignRole(app: App, from: TFile, pagePath: string | null, role: string, actor: string): Promise<TFile> {
  const page = await pageOrNew(app, from, pagePath);
  const name = actor.trim().replace(/\s+/g, ' ');
  await app.fileManager.processFrontMatter(page, fm => {
    for (const key of roleKeys(fm, role)) delete fm[key];
    if (name) fm[nameKey(role)] = name;
  });
  return page;
}

/** Nouvelle hypothèse : une copie de celle affichée, sous le premier nom libre « Répartition des rôles 2 »… */
export async function copyCasting(app: App, from: TFile, pagePath: string | null): Promise<TFile> {
  const source = await pageOrNew(app, from, pagePath);
  const folder = source.parent?.path ?? '';
  let n = 2;
  while (app.vault.getAbstractFileByPath(normalizePath(`${folder}/${CASTING_PAGE} ${n}.md`))) n++;
  return app.vault.create(normalizePath(`${folder}/${CASTING_PAGE} ${n}.md`), await app.vault.read(source));
}

/** Le rôle renommé garde son comédien dans chaque hypothèse ; si le nouveau nom en avait déjà un, il le garde. */
export async function renameRoleInCastings(app: App, play: PlayInfo, from: string, to: string): Promise<void> {
  for (const page of castingPages(app, play)) {
    const fm = app.metadataCache.getFileCache(page)?.frontmatter ?? {};
    if (!roleKeys(fm, from).length) continue;
    await app.fileManager.processFrontMatter(page, data => {
      const actor = roleKeys(data, from).map(key => data[key]).find(v => typeof v === 'string' && v.trim());
      for (const key of roleKeys(data, from)) delete data[key];
      const kept = roleKeys(data, to).some(key => typeof data[key] === 'string' && (data[key] as string).trim());
      if (actor && !kept) data[nameKey(to)] = actor;
    });
  }
}
