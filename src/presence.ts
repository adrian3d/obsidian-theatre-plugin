import { ACT_RE, SCENE_RE, frontmatterLineCount } from './parser';
import { nameKey } from './cast';
import { characterStats, characterStatsFromBlocks } from './stats';
import type { Block } from './types';

export interface SceneText {
  act: string | null;
  title: string;
  content: string;
}

export interface SplitScene extends SceneText {
  line: number;
}

export interface PresenceRow {
  name: string;
  replies: number[];
  words: number[];
  total: number;
}

export interface Presence {
  rows: PresenceRow[];
  maxWords: number;
}

/** Scènes (`###`) d'une pièce en un seul fichier ; le texte qui précède la première scène est ignoré. */
export function splitScenes(content: string): SplitScene[] {
  const lines  = content.split('\n');
  const scenes: SplitScene[] = [];
  let act: string | null = null;
  let current: { act: string | null; title: string; line: number; body: string[] } | null = null;
  const close = () => {
    if (current) scenes.push({ act: current.act, title: current.title, line: current.line, content: current.body.join('\n') });
    current = null;
  };

  for (let i = frontmatterLineCount(lines); i < lines.length; i++) {
    const t = lines[i].trim();
    if (/^#{1,2}\s/.test(t)) {
      close();
      const a = t.match(ACT_RE);
      if (a) act = a[1];
      continue;
    }
    const s = t.match(SCENE_RE);
    if (s) {
      close();
      current = { act, title: s[1], line: i, body: [] };
      continue;
    }
    current?.body.push(lines[i]);
  }
  close();
  return scenes;
}

/**
 * Répliques et mots de chaque personnage, scène par scène. La distribution vient en tête,
 * rôles muets compris, puis les autres personnages par nombre de répliques.
 */
export function buildPresence(scenes: SceneText[], cast: string[], parsedScenes?: readonly (Block[] | undefined)[]): Presence {
  const perScene = scenes.map((s, i) => {
    const blocks = parsedScenes?.[i];
    const stats = blocks !== undefined ? characterStatsFromBlocks(blocks) : characterStats(s.content);
    const byKey = new Map<string, { replies: number; words: number }>();
    for (const [name, st] of stats) {
      const cur = byKey.get(nameKey(name)) ?? { replies: 0, words: 0 };
      byKey.set(nameKey(name), { replies: cur.replies + st.replies, words: cur.words + st.words });
    }
    return { byKey, names: [...stats.keys()] };
  });

  const display = new Map<string, string>();
  for (const name of cast) display.set(nameKey(name), name);
  for (const s of perScene) for (const name of s.names) if (!display.has(nameKey(name))) display.set(nameKey(name), name);

  const rows: PresenceRow[] = [...display].map(([key, name]) => {
    const replies = perScene.map(s => s.byKey.get(key)?.replies ?? 0);
    const words   = perScene.map(s => s.byKey.get(key)?.words ?? 0);
    return { name, replies, words, total: replies.reduce((a, b) => a + b, 0) };
  });

  const castKeys = new Set(cast.map(nameKey));
  const declared = rows.filter(r => castKeys.has(nameKey(r.name)));
  const others   = rows.filter(r => !castKeys.has(nameKey(r.name))).sort((a, b) => b.total - a.total);

  return {
    rows:     [...declared, ...others],
    maxWords: Math.max(0, ...rows.flatMap(r => r.words)),
  };
}
