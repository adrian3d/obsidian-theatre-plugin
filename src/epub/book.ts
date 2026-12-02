import type { LaidItem } from '../layout';

export interface Section {
  id:    string;
  level: 'front' | 'act' | 'scene';
  label: string;
  items: LaidItem[];
}

export interface Chapter { file: string; sections: Section[] }

export interface TocEntry { label: string; href: string; children: TocEntry[] }

/** Le début (titre, auteur, personnages), puis une section par acte et par scène. */
export function sections(items: LaidItem[], title: string): Section[] {
  const out: Section[] = [{ id: 'debut', level: 'front', label: title, items: [] }];
  for (const item of items) {
    if (item.kind === 'act' || item.kind === 'scene') {
      out.push({ id: `s${out.length}`, level: item.kind, label: item.text, items: [] });
    }
    out[out.length - 1].items.push(item);
  }
  const filled = out.filter(s => s.items.length > 0);
  return filled.length > 0 ? filled : [out[0]];
}

/**
 * Un fichier par acte, et par scène si chaque scène doit commencer une page : la liseuse change de page
 * à chaque fichier. La première scène d'un acte reste avec son titre.
 */
export function chapters(list: Section[], sceneNewPage: boolean): Chapter[] {
  const out: Chapter[] = [];
  list.forEach((section, i) => {
    const opens = i === 0
      || section.level === 'act'
      || (section.level === 'scene' && sceneNewPage && list[i - 1].level !== 'act');
    if (opens) out.push({ file: `partie-${out.length + 1}.xhtml`, sections: [] });
    out[out.length - 1].sections.push(section);
  });
  return out;
}

/** Table des matières : les scènes sous leur acte. */
export function toc(list: Chapter[]): TocEntry[] {
  const top: TocEntry[] = [];
  let act: TocEntry | null = null;
  for (const chapter of list) {
    for (const section of chapter.sections) {
      const entry: TocEntry = { label: section.label, href: `${chapter.file}#${section.id}`, children: [] };
      if (section.level === 'scene' && act) act.children.push(entry);
      else top.push(entry);
      if (section.level === 'act') act = entry;
    }
  }
  return top;
}
