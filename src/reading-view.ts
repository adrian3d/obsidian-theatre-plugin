import { NAME_LABEL_RE } from './parser';

export interface ReadingViewOptions {
  /** Teinte d'un personnage ; null quand les couleurs sont désactivées. */
  hue:       ((name: string) => number) | null;
  /** Fiche du personnage au Ctrl/⌘+clic ; null quand le rendu n'a pas de fichier source. */
  openSheet: ((name: string) => void) | null;
}

const isBlank = (n: Node) => n.nodeType === Node.TEXT_NODE && !n.textContent?.trim();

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
  for (const node of Array.from(p.childNodes)) {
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
  const content = Array.from(p.childNodes).filter(n => !isBlank(n));
  if (content.length === 1 && content[0].nodeName === 'EM') p.addClass('theatre-stage-direction');
}

/** Mode lecture, relecture et aperçus : l'éditeur, lui, est mis en forme par les extensions CodeMirror. */
export function formatReadingView(el: HTMLElement, options: ReadingViewOptions): void {
  el.querySelectorAll<HTMLParagraphElement>('p').forEach(p => {
    markReplies(p, options);
    markStageDirection(p);
  });
}
