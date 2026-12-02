import { frontmatterLineCount } from './parser';

const ROMAN: [number, string][] = [
  [1000, 'M'], [900, 'CM'], [500, 'D'], [400, 'CD'], [100, 'C'], [90, 'XC'],
  [50, 'L'], [40, 'XL'], [10, 'X'], [9, 'IX'], [5, 'V'], [4, 'IV'], [1, 'I'],
];
const ROMAN_RE = /^M{0,3}(CM|CD|D?C{0,3})(XC|XL|L?X{0,3})(IX|IV|V?I{0,3})$/;

const ACT_HEADING_RE   = /^(##\s+)(acte)(\s+)([0-9]+|[ivxlcdm]+)(?![\p{L}\p{N}])(.*)$/iu;
// Le suffixe (« 2b », « 2 bis ») marque une scène intercalée : il disparaît à la renumérotation.
const SCENE_RE         = /^(sc[eè]ne)(\s+)([0-9]+|[ivxlcdm]+)([a-z]|\s+(?:bis|ter))?(?![\p{L}\p{N}])(.*)$/iu;
const SCENE_HEADING_RE = /^(###\s+)(.*)$/;

interface NumberToken { value: number; roman: boolean; lower: boolean }

export interface LineEdit { line: number; text: string }

export function toRoman(n: number): string {
  let r = '', rem = n;
  for (const [v, s] of ROMAN) { while (rem >= v) { r += s; rem -= v; } }
  return r || String(n);
}

function fromRoman(s: string): number {
  let total = 0;
  for (let i = 0; i < s.length; i++) {
    const v    = ROMAN.find(([, sym]) => sym === s[i])![0];
    const next = i + 1 < s.length ? ROMAN.find(([, sym]) => sym === s[i + 1])![0] : 0;
    total += v < next ? -v : v;
  }
  return total;
}

/**
 * Chiffres, ou romains en capitales (« IV », « MCM »), ou en minuscules limités à i, v, x, l (« iv ») :
 * en minuscules, c, d et m font surtout des mots (« dix », « mi ») que l'on prendrait pour des numéros.
 */
function parseToken(token: string): NumberToken | null {
  if (/^\d+$/.test(token)) return { value: parseInt(token, 10), roman: false, lower: false };
  const upper = token.toUpperCase();
  const lower = token === token.toLowerCase();
  if (!upper || !ROMAN_RE.test(upper)) return null;
  if (token !== upper && !(lower && /^[ivxl]+$/.test(token))) return null;
  return { value: fromRoman(upper), roman: true, lower };
}

function formatNumber(n: number, like: NumberToken): string {
  if (!like.roman) return String(n);
  const r = toRoman(n);
  return like.lower ? r.toLowerCase() : r;
}

function matchScene(name: string): { m: RegExpMatchArray; token: NumberToken } | null {
  const m = name.match(SCENE_RE);
  const token = m && parseToken(m[3]);
  return m && token ? { m, token } : null;
}

/** Numéro d'une scène d'après son titre ou son nom de fichier (« Scène 3 - Le bal » → 3). */
export function sceneNumberOf(name: string): number | null {
  return matchScene(name.trim())?.token.value ?? null;
}

/** « Scène » et son numéro dans le style de `name`, sans sous-titre : le titre d'une scène nouvelle. */
function bareSceneName(name: string, n: number): string | null {
  const found = matchScene(name.trim());
  return found ? `${found.m[1]}${found.m[2]}${formatNumber(n, found.token)}` : null;
}

/** Remplace le numéro d'une scène en gardant son style (chiffres ou romains), sans suffixe intercalaire. */
export function withSceneNumber(name: string, n: number): string | null {
  const found = matchScene(name.trim());
  if (!found) return null;
  const { m, token } = found;
  const rest = m[5].replace(/\s*\(nouveau\)/g, '');
  return `${m[1]}${m[2]}${formatNumber(n, token)}${rest}`;
}

export function setFirstSceneNumber(content: string, n: number): string {
  const lines = content.split('\n');
  for (let i = frontmatterLineCount(lines); i < lines.length; i++) {
    const h = lines[i].trimEnd().match(SCENE_HEADING_RE);
    if (!h) continue;
    const renamed = withSceneNumber(h[2], n);
    if (renamed === null) return content;
    lines[i] = `${h[1]}${renamed}`;
    return lines.join('\n');
  }
  return content;
}

/** Vrai si le premier acte après le premier ne recommence pas à la scène 1. */
export function usesContinuousNumbering(lines: string[]): boolean {
  let acts = 0, firstInAct = true;
  for (let i = frontmatterLineCount(lines); i < lines.length; i++) {
    const t = lines[i].trimEnd();
    if (/^#{1,2}\s/.test(t)) {
      if (/^##\s/.test(t)) acts++;
      firstInAct = true;
      continue;
    }
    const h = t.match(SCENE_HEADING_RE);
    const n = h ? sceneNumberOf(h[2]) : null;
    if (n === null) continue;
    if (firstInAct && acts > 1) return n > 1;
    firstInAct = false;
  }
  return false;
}

/**
 * Numérote les actes à la suite et les scènes à partir de 1 dans chaque acte,
 * ou à la suite d'un acte à l'autre si la pièce est numérotée ainsi.
 */
export function renumberHeadings(lines: string[], continuous = usesContinuousNumbering(lines), firstScene = 1): LineEdit[] {
  const edits: LineEdit[] = [];
  let act = 0, scene = firstScene - 1;

  for (let i = frontmatterLineCount(lines); i < lines.length; i++) {
    const t = lines[i].trimEnd();

    if (/^#{1,2}\s/.test(t)) {
      if (!continuous) scene = /^##\s/.test(t) ? 0 : firstScene - 1;
      const m = t.match(ACT_HEADING_RE);
      const token = m && parseToken(m[4]);
      if (m && token) {
        act++;
        const next = `${m[1]}${m[2]}${m[3]}${formatNumber(act, token)}${m[5]}`;
        if (next !== lines[i]) edits.push({ line: i, text: next });
      }
      continue;
    }

    const h = t.match(SCENE_HEADING_RE);
    if (!h || sceneNumberOf(h[2]) === null) continue;
    scene++;
    const next = `${h[1]}${withSceneNumber(h[2], scene)}`;
    if (next !== lines[i]) edits.push({ line: i, text: next });
  }
  return edits;
}

export function applyLineEdits(lines: string[], edits: LineEdit[]): string[] {
  const out = [...lines];
  for (const e of edits) out[e.line] = e.text;
  return out;
}

/** Titre de la scène à insérer avant `at`, dans le style de la scène précédente (ou suivante). */
export function nextSceneHeading(lines: string[], at: number): string {
  const nearest = (from: number, step: number): string | null => {
    for (let i = from; i >= 0 && i < lines.length; i += step) {
      const t = lines[i].trimEnd();
      if (step < 0 && /^#{1,2}\s/.test(t)) return null;
      const h = t.match(SCENE_HEADING_RE);
      if (h && sceneNumberOf(h[2]) !== null) return h[2];
    }
    return null;
  };
  const previous = nearest(at - 1, -1);
  if (previous) return `### ${bareSceneName(previous, sceneNumberOf(previous)! + 1)}`;
  const following = nearest(at, 1);
  if (following) return `### ${bareSceneName(following, 1)}`;
  return '### Scène 1';
}

/**
 * Numéro de la première scène d'un fichier sans actes, d'où partir pour renuméroter : le fichier
 * « Scène 4 » d'une pièce découpée commence à 4. Un fichier avec actes repart à 1 dans chaque acte.
 */
export function firstSceneNumber(lines: string[]): number {
  let first: number | null = null;
  for (let i = frontmatterLineCount(lines); i < lines.length; i++) {
    const t = lines[i].trimEnd();
    if (/^##\s/.test(t)) return 1;
    const h = t.match(SCENE_HEADING_RE);
    if (first === null && h) first = sceneNumberOf(h[2]);
  }
  return first ?? 1;
}
