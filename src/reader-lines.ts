import type { LineContext, ReaderLine, ReaderLineOptions } from './reader-line-types';
import { matchLines, type MatchSegment } from './reader-line-matcher';
import { addLineControls } from './reader-line-editor';

export type { LineContext, ReaderLine, ReaderLineOptions } from './reader-line-types';
export { sourceLineContexts } from './reader-line-matcher';

interface Segment extends MatchSegment {
  block: HTMLElement;
  nodes: Node[];
}

const BLOCK_SELECTOR = 'p, h1, h2, h3, h4, h5, h6, li';

function hasText(nodes: Node[]): boolean {
  return nodes.some(node => node.nodeType === Node.ELEMENT_NODE || (node.textContent ?? '').trim() !== '');
}

/** Découpe un paragraphe aux retours à la ligne Markdown, sans perdre son balisage inline. */
function splitNodes(block: HTMLElement): Node[][] {
  const parts: Node[][] = [[]];
  for (const node of Array.from(block.childNodes)) {
    if (node.nodeName === 'BR') {
      parts.push([]);
      continue;
    }
    if (node.nodeType === Node.TEXT_NODE && node.textContent?.includes('\n')) {
      const pieces = node.textContent.split('\n');
      pieces.forEach((piece, i) => {
        if (piece) parts[parts.length - 1].push(document.createTextNode(piece));
        if (i < pieces.length - 1) parts.push([]);
      });
      continue;
    }
    parts[parts.length - 1].push(node);
  }
  return parts.filter(hasText);
}

function segmentText(nodes: Node[]): string {
  return nodes.map(node => node.textContent ?? '').join('').replace(/\s+/g, ' ').trim();
}

function contextOfBlock(block: HTMLElement): LineContext {
  if (block.closest('blockquote')) return 'quote';
  if (/^H[1-6]$/.test(block.tagName)) return 'heading';
  if (block.tagName === 'LI' || block.parentElement?.closest('li')) {
    let depth = 0;
    for (let parent = block.parentElement; parent; parent = parent.parentElement) {
      if (parent.tagName === 'LI') depth++;
    }
    return `list:${depth}`;
  }
  return 'text';
}

function blocks(root: HTMLElement): HTMLElement[] {
  return Array.from(root.querySelectorAll<HTMLElement>(BLOCK_SELECTOR)).filter(block => {
    if (block.closest('blockquote, .callout, .callout-content, .theatre-line-note-editor')) return false;
    if (block.tagName === 'P' && block.parentElement?.closest('li')) return false;
    if (block.tagName === 'LI') {
      if (block.parentElement?.closest('li')) return false;
      // Ne pas envelopper des blocs dans un span : on laisse ces structures intactes.
      if (block.querySelector('ul, ol, p, div, blockquote, pre, table')) return false;
    }
    // Un <br> ou un saut de ligne dans un enfant imbriqué exige une autre stratégie.
    if (Array.from(block.querySelectorAll('br')).some(br => br.parentElement !== block)) return false;
    if (Array.from(block.childNodes).some(node => node.nodeType !== Node.TEXT_NODE && node.textContent?.includes('\n'))) return false;
    return true;
  });
}

/**
 * Ajoute le bouton + et le champ de note aux lignes d’une relecture.
 * Ce module coordonne le DOM ; l’analyse et l’éditeur sont délégués.
 */
export function decorateReaderLines(root: HTMLElement, lines: ReaderLine[], options: ReaderLineOptions): void {
  if (root.querySelector('.theatre-line-note-add')) return;
  const segments: Segment[] = [];
  for (const block of blocks(root)) {
    for (const nodes of splitNodes(block)) {
      segments.push({ block, nodes, text: segmentText(nodes), context: contextOfBlock(block), line: null });
    }
  }
  matchLines(segments, lines);
  if (!segments.some(segment => segment.line)) return;

  const byBlock = new Map<HTMLElement, Segment[]>();
  for (const segment of segments) {
    const list = byBlock.get(segment.block) ?? [];
    list.push(segment);
    byBlock.set(segment.block, list);
  }
  for (const [block, parts] of byBlock) {
    while (block.firstChild) block.removeChild(block.firstChild);
    for (const part of parts) {
      const wrapper = document.createElement('span');
      wrapper.className = 'theatre-reader-line';
      for (const node of part.nodes) wrapper.append(node);
      if (part.line) addLineControls(root, wrapper, part.line, options);
      block.append(wrapper);
    }
  }
}
