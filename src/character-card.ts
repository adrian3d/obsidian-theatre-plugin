import { nameKey } from './cast';
import { ACT_RE, CHARACTER_RE, SCENE_RE, TITLE_RE, classifyLine, continuesReplique, frontmatterLineCount } from './parser';
import { characterLinks, rapportAt, timelineOf, type FixedLink, type RapportStep } from './relations';

export interface Reply {
  name:  string;
  line:  number;
  /** Texte de la réplique, vers par vers, didascalies collées comprises. */
  lines: string[];
}

/** Le personnage qui parle à la ligne `line` : la dernière réplique ouverte depuis le titre de la scène. */
export function speakerAt(lines: string[], line: number): { name: string; line: number } | null {
  return speakerAtLine(i => lines[i] ?? '', Math.min(line, lines.length - 1));
}

/** Variante par accès à la ligne, pour les éditeurs qui ne doivent pas être copiés en entier. */
export function speakerAtLine(lineAt: (index: number) => string, line: number): { name: string; line: number } | null {
  for (let i = line; i >= 0; i--) {
    const t = lineAt(i).trim();
    const m = t.match(CHARACTER_RE);
    if (m) return { name: m[1].trim(), line: i };
    if (SCENE_RE.test(t) || ACT_RE.test(t) || TITLE_RE.test(t)) return null;
  }
  return null;
}

/** Les répliques d'un texte avec leur ligne ; une réplique mise en commentaire `%% … %%` n'en est pas une. */
export function repliesIn(text: string): Reply[] {
  const lines   = text.split('\n');
  const replies: Reply[] = [];
  let current: Reply | null = null;
  let inReplique = false;
  let inComment  = false;
  for (let i = frontmatterLineCount(lines); i < lines.length; i++) {
    const t      = lines[i].trim();
    const hidden = inComment || t.startsWith('%%');
    if ((t.match(/%%/g)?.length ?? 0) % 2) inComment = !inComment;
    if (hidden) { current = null; inReplique = false; continue; }

    const kind = classifyLine(t, inReplique);
    inReplique = continuesReplique(kind, inReplique);
    if (kind === 'character') {
      const m = t.match(CHARACTER_RE)!;
      current = { name: m[1].trim(), line: i, lines: m[2].trim() ? [m[2].trim()] : [] };
      replies.push(current);
    } else if (current && inReplique) {
      current.lines.push(t);
    } else {
      current = null;
    }
  }
  return replies;
}

export interface SheetInfo {
  path:       string;
  properties: { label: string; value: string }[];
}

/** Une position dans la pièce : rang du fichier, ligne dans le fichier. */
export interface PlayPosition {
  order: number;
  line:  number;
}

export interface CardInput {
  rows:    { name: string; hue: number | null; replies: number[]; total: number }[];
  cast:    { name: string; description: string }[];
  links:   FixedLink[];
  steps:   RapportStep[];
  /** Par `nameKey` du personnage. */
  sheets:  Record<string, SheetInfo>;
  /** `line` null : la scène occupe tout son fichier (pièce découpée). */
  scenes:  { title: string; order: number; line: number | null }[];
  replies: (Reply & { order: number })[];
}

export interface CardRapport {
  partner: string;
  /** Son rapport envers le partenaire, en vigueur à la scène. */
  toward:  RapportStep | null;
  /** Celui du partenaire envers lui ; null s'il est mutuel (déjà dans `toward`). */
  from:    RapportStep | null;
}

export interface CharacterCard {
  name:        string;
  hue:         number | null;
  description: string;
  properties:  SheetInfo['properties'];
  sheet:       string | null;
  replies:     number;
  present:     number;
  sceneCount:  number;
  /** Scène du curseur ; null avant la première. */
  scene:       string | null;
  links:       { kind: string; label: string; names: string[] }[];
  rapports:    CardRapport[];
  recent:      { scene: string; lines: string[]; order: number; line: number }[];
}

/** Rang de la scène où se trouve `at` : la dernière ouverte avant lui dans son fichier, -1 avant la première. */
export function sceneAtPosition(scenes: CardInput['scenes'], at: PlayPosition): number {
  let index = -1;
  scenes.forEach((s, i) => {
    if (s.order !== at.order) return;
    if (s.line === null) { if (index < 0) index = i; return; }
    if (s.line <= at.line) index = i;
  });
  return index;
}

const before = (r: PlayPosition, at: PlayPosition) => r.order < at.order || (r.order === at.order && r.line < at.line);

/** Combien de ses répliques précédentes le panneau rappelle. */
const RECENT = 3;

/** Ce que le panneau montre du personnage `name`, la réplique sous le curseur commençant à `at`. */
export function characterCard(input: CardInput, name: string, at: PlayPosition): CharacterCard {
  const key     = nameKey(name);
  const row     = input.rows.find(r => nameKey(r.name) === key);
  const display = row?.name ?? name;
  const scene   = sceneAtPosition(input.scenes, at);
  const sheet   = input.sheets[key] ?? null;

  const rapports = timelineOf(input.steps, display).flatMap(({ partner }) => {
    const toward = rapportAt(input.steps, display, partner, scene);
    const back   = rapportAt(input.steps, partner, display, scene);
    const from   = back && back !== toward ? back : null;
    return toward || from ? [{ partner, toward, from }] : [];
  });

  const recent = input.replies
    .filter(r => nameKey(r.name) === key && before(r, at))
    .slice(-RECENT)
    .map(r => ({ scene: input.scenes[sceneAtPosition(input.scenes, r)]?.title ?? '', lines: r.lines, order: r.order, line: r.line }));

  return {
    name:        display,
    hue:         row?.hue ?? null,
    description: input.cast.find(m => nameKey(m.name) === key)?.description ?? '',
    properties:  sheet?.properties ?? [],
    sheet:       sheet?.path ?? null,
    replies:     row?.total ?? 0,
    present:     row?.replies.filter(n => n > 0).length ?? 0,
    sceneCount:  input.scenes.length,
    scene:       input.scenes[scene]?.title ?? null,
    links:       characterLinks(input.links, display),
    rapports,
    recent,
  };
}
