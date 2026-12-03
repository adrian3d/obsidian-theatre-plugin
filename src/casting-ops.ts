import { TFile, normalizePath, type App } from 'obsidian';
import { ensureFolder, resolvePlayFrom, sideFolderPath, type PlayInfo } from './assembler';
import { nameKey } from './cast';
import { playCast } from './cast-file';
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
  const page = await app.vault.create(normalizePath(`${carnet}/${CASTING_PAGE}.md`), castingPageMarkdown());
  await addMissingRoles(app, page, playCast(app, play).map(m => m.name));
  return page;
}

/** Une ligne vide par rôle de la distribution qui manque à la page ; les comédiens déjà inscrits ne bougent pas. */
async function addMissingRoles(app: App, page: TFile, roles: string[]): Promise<boolean> {
  const fm      = app.metadataCache.getFileCache(page)?.frontmatter ?? {};
  const missing = roles.filter(role => !roleKeys(fm, role).length);
  if (!missing.length) return false;
  await app.fileManager.processFrontMatter(page, data => {
    for (const role of missing) if (!roleKeys(data, role).length) data[nameKey(role)] = null;
  });
  return true;
}

/** Chaque hypothèse reçoit les rôles entrés dans la distribution depuis. Renvoie les pages complétées. */
export async function syncCastingPages(app: App, from: TFile): Promise<TFile[]> {
  const play  = resolvePlayFrom(app, from);
  const roles = playCast(app, play).map(m => m.name);
  const done: TFile[] = [];
  for (const page of castingPages(app, play)) if (await addMissingRoles(app, page, roles)) done.push(page);
  return done;
}

/** Écrit le comédien du rôle dans la page de l'hypothèse, créée au premier rôle attribué ; un nom vide laisse le rôle sans comédien. */
export async function assignRole(app: App, from: TFile, pagePath: string | null, role: string, actor: string): Promise<TFile> {
  const page = await pageOrNew(app, from, pagePath);
  const name = actor.trim().replace(/\s+/g, ' ');
  await app.fileManager.processFrontMatter(page, fm => {
    const [key, ...doubles] = roleKeys(fm, role);
    for (const double of doubles) delete fm[double];
    fm[key ?? nameKey(role)] = name || null;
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
      const [target] = roleKeys(data, to);
      const kept = target !== undefined && typeof data[target] === 'string' && (data[target] as string).trim();
      if (!kept) data[target ?? nameKey(to)] = actor ?? null;
    });
  }
}
