import { NAME_LABEL_RE } from './parser';

export interface ReadingViewOptions {
  /** Teinte d'un personnage ; null quand les couleurs sont désactivées. */
  hue:       ((name: string) => number) | null;
  /** Fiche du personnage au Ctrl/⌘+clic ; null quand le rendu n'a pas de fichier source. */
  openSheet: ((name: string) => void) | null;
}

const isBlank = (n: Node) => n.nodeType === Node.TEXT_NODE && !n.textContent?.trim();

function isNoteControl(node: Node): boolean {
  if (node.nodeType !== Node.ELEMENT_NODE) return false;
  const el = node as HTMLElement;
  return el.classList.contains('theatre-line-note-add')
    || el.classList.contains('theatre-line-note-text')
    || el.classList.contains('theatre-line-note-editor');
}

/** Ignore les contrôles de note et conserve une frontière entre les lignes enveloppées. */
function readableNodes(p: HTMLElement): Node[] {
  const out: Node[] = [];
  const children = Array.from(p.childNodes);
  children.forEach((node, index) => {
    if (isNoteControl(node)) return;
    if (node.nodeType === Node.ELEMENT_NODE && (node as HTMLElement).classList.contains('theatre-reader-line')) {
      out.push(...Array.from(node.childNodes).filter(child => !isNoteControl(child)));
      if (index < children.length - 1) out.push(p.ownerDocument.createElement('br'));
    } else out.push(node);
  });
  return out;
}

function markCharacterName(strong: HTMLElement, name: string, options: ReadingViewOptions): void {
  strong.addClass('theatre-character-name');
  const { openSheet } = options;
  if (openSheet) {
    strong.setAttr('title', 'Ctrl/⌘+clic : fiche du personnage');
    strong.addEventListener('click', e => { if (e.ctrlKey || e.metaKey) openSheet(name); });
  }
  if (options.hue) {
    strong.addClass('theatre-colored');
    strong.style.setProperty('--theatre-hue', String(options.hue(name)));
  }
}

/**
 * Plusieurs répliques sans ligne vide entre elles forment un seul paragraphe :
 * chaque nom en gras en début de ligne (après un <br>) est une étiquette de réplique.
 */
function markReplies(p: HTMLParagraphElement, options: ReadingViewOptions): void {
  let atLineStart = true;
  let reply       = false;
  for (const node of readableNodes(p)) {
    if (isBlank(node)) continue;
    if (node.nodeName === 'BR') { atLineStart = true; continue; }
    const m = atLineStart && node.nodeName === 'STRONG' ? (node.textContent ?? '').trim().match(NAME_LABEL_RE) : null;
    if (m) {
      markCharacterName(node as HTMLElement, m[1].trim(), options);
      reply = true;
    }
    atLineStart = false;
  }
  if (reply) p.addClass('theatre-character-line');
}

function markStageDirection(p: HTMLParagraphElement): void {
  const content = readableNodes(p).filter(n => !isBlank(n));
  if (content.length === 1 && content[0].nodeName === 'EM') p.addClass('theatre-stage-direction');
}

/** Mode lecture, relecture et aperçus : l'éditeur, lui, est mis en forme par les extensions CodeMirror. */
export function formatReadingView(el: HTMLElement, options: ReadingViewOptions): void {
  el.querySelectorAll<HTMLParagraphElement>('p').forEach(p => {
    markReplies(p, options);
    markStageDirection(p);
  });
}
