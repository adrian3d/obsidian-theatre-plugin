import type { App, TFile } from 'obsidian';
import { safeFilename } from './assembler';
import { parseCast } from './cast';
import { toRoman } from './numbering';

export interface NewPlaySpec {
  title:  string;
  author: string;
  /** Une ligne par personnage, description après une virgule. */
  cast:   string[];
  /** 0 : scènes sans acte. */
  acts:   number;
  scenes: number;
}

/** Scalaire YAML : entre guillemets seulement si la syntaxe YAML l'exige. */
export function yamlScalar(s: string): string {
  return /^[-?:,\[\]{}#&*!|>'"%@`\s]|: | #|\s$/.test(s) ? JSON.stringify(s) : s;
}

function castFrontmatter(cast: { name: string; description?: string }[]): string {
  if (cast.length === 0) return '';
  const items = cast.map(m => `  - ${yamlScalar(m.description ? `${m.name}, ${m.description}` : m.name)}`);
  return `---\npersonnages:\n${items.join('\n')}\n---\n\n`;
}

function scenesMarkdown(count: number, stage: string, firstCharacter: string): string {
  let md = '';
  for (let s = 1; s <= count; s++) md += `### Scène ${s}\n\n*[${stage}]*\n\n**${firstCharacter} :** \n\n`;
  return md;
}

export function playMarkdown(spec: NewPlaySpec): string {
  const cast = parseCast(spec.cast).map(m => ({ ...m, name: m.name.toLocaleUpperCase('fr-FR') }));
  const firstCharacter = cast[0]?.name ?? 'PERSONNAGE';

  let md = castFrontmatter(cast) + `# ${spec.title}\n`;
  if (spec.author) md += `\n*par ${spec.author}*\n`;
  md += '\n---\n\n';

  if (spec.acts === 0) return md + scenesMarkdown(spec.scenes, 'Didascalie d’ouverture', firstCharacter);
  for (let a = 1; a <= spec.acts; a++) {
    md += `## Acte ${toRoman(a)}\n\n` + scenesMarkdown(spec.scenes, 'Didascalie d’ouverture', firstCharacter);
  }
  return md;
}

/** Chemin libre dans `folder` : le nom voulu, sinon suffixé « (nouveau) ». */
export function freeNotePath(app: App, folder: string, name: string): string {
  const path = folder ? `${folder}/${safeFilename(name)}.md` : `${safeFilename(name)}.md`;
  return app.vault.getAbstractFileByPath(path) ? path.replace(/\.md$/, ' (nouveau).md') : path;
}

export function createPlay(app: App, folder: string, spec: NewPlaySpec): Promise<TFile> {
  return app.vault.create(freeNotePath(app, folder, spec.title), playMarkdown(spec));
}
