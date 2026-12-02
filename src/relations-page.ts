import { nameKey } from './cast';
import type { RelationsData } from './relations-query';
import { characterLinks, type RelationStep } from './relations';

const HEADER = [
  '> [!info] Page tenue à jour par Théâtre Writer',
  '> Elle est réécrite à chaque mise à jour : écrivez dans les fiches (liens, rubrique « Relations ») et dans les scènes (repères `[!relation]`).',
];

function linksSection(data: RelationsData, sheetLink: (name: string) => string): string[] {
  const lines = data.characters.flatMap(name => {
    const kinds = characterLinks(data.links, name);
    if (kinds.length === 0) return [];
    return [`- ${sheetLink(name)} — ${kinds.map(k => `${k.label} : ${k.names.map(sheetLink).join(', ')}`).join(' · ')}`];
  });
  return lines.length ? ['## Liens', '', ...lines, ''] : [];
}

/** Les rapports groupés par paire de personnages, dans l'ordre où chaque paire apparaît. */
function pairs(steps: RelationStep[]): { a: string; b: string; steps: RelationStep[] }[] {
  const byPair = new Map<string, { a: string; b: string; steps: RelationStep[] }>();
  for (const s of steps) {
    const key = [nameKey(s.from), nameKey(s.to)].sort().join('\u0000');
    if (!byPair.has(key)) byPair.set(key, { a: s.from, b: s.to, steps: [] });
    byPair.get(key)!.steps.push(s);
  }
  return [...byPair.values()];
}

function stepLine(s: RelationStep, sceneLink: (path: string, label: string) => string): string {
  const where   = s.scene < 0 ? s.sceneTitle : sceneLink(s.file, s.sceneTitle);
  const note    = s.note ? ` — ${s.note}` : '';
  const warning = s.absent?.length ? ` ⚠ ${s.absent.join(', ')} ne parle pas dans cette scène` : '';
  return `- ${where} : ${s.from} ${s.mutual ? '↔' : '→'} ${s.to} : ${s.nature}${note}${warning}`;
}

/** Page « Relations » du carnet : une synthèse régénérée ; la source reste dans les fiches et les scènes. */
export function relationsPage(
  data: RelationsData,
  sceneLink: (path: string, label: string) => string,
  sheetLink: (name: string) => string,
): string {
  const links    = linksSection(data, sheetLink);
  const timeline = pairs(data.steps).flatMap(p => [`### ${p.a} et ${p.b}`, '', ...p.steps.map(s => stepLine(s, sceneLink)), '']);
  const body = links.length + timeline.length === 0
    ? ['Aucune relation pour l’instant.', '']
    : [...links, ...(timeline.length ? ['## Au fil de la pièce', '', ...timeline] : [])];
  return [`# Relations — ${data.title}`, '', ...HEADER, '', ...body].join('\n');
}
