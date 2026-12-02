import type { Band, BandToken } from './layout';

export interface PaginateConfig {
  head:         Band;
  foot:         Band;
  title:        string;
  separator:    string;
  pageStyle:    'page' | 'act-scene-page';
  notes:        boolean;
  sceneNewPage: boolean;
}

/**
 * Mise en pages exécutée dans la fenêtre cachée de l'export PDF, sérialisée par `toString()` :
 * la fonction ne doit rien référencer en dehors d'elle-même.
 *
 * Chromium sait imprimer un numéro de page dans la marge, mais pas un texte qui change d'une
 * page à l'autre (`string-set` n'est pas pris en charge) : on découpe donc soi-même la pièce
 * en pages pour écrire sur chacune l'acte et la scène en cours.
 */
export async function paginate(cfg: PaginateConfig): Promise<number> {
  await document.fonts.ready;
  const flow  = document.getElementById('flow') as HTMLElement;
  const pages = document.getElementById('pages') as HTMLElement;
  let body = document.createElement('div');

  type Point = { node: Node; offset: number };

  const newPage = () => {
    const page = document.createElement('section');
    page.className = 'page';
    body = document.createElement('div');
    body.className = 'page-body';
    page.appendChild(body);
    pages.appendChild(page);
  };
  const fits = () => body.scrollHeight <= body.clientHeight + 1;
  const keepWithNext = (el: Element | null) => !!el && el.matches('.act, .scene, .scene-cast, .character, .aside, .cast-heading, .cue');
  const splittable   = (el: Element) => el.matches('.dialogue, .reply, .text, .stage');

  // Coupures possibles : après chaque espace et après chaque <br> (fin de vers).
  const breakPoints = (root: Node): Point[] => {
    const points: Point[] = [];
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT);
    for (let n = walker.nextNode(); n; n = walker.nextNode()) {
      if (n.nodeType === Node.TEXT_NODE) {
        const re = /\s+/g;
        let m: RegExpExecArray | null;
        while ((m = re.exec(n.textContent || ''))) points.push({ node: n, offset: m.index + m[0].length });
      } else if (n.nodeName === 'BR' && n.parentNode) {
        points.push({ node: n.parentNode, offset: Array.prototype.indexOf.call(n.parentNode.childNodes, n) + 1 });
      }
    }
    return points;
  };
  const slice = (root: Node, from: Point | null, to: Point | null) => {
    const r = document.createRange();
    if (from) r.setStart(from.node, from.offset); else r.setStart(root, 0);
    if (to) r.setEnd(to.node, to.offset); else r.setEnd(root, root.childNodes.length);
    return r.cloneContents();
  };

  // Garde dans `el` la plus longue tête qui tient sur la page ; renvoie la suite, ou null si rien ne tient.
  const split = (el: HTMLElement): HTMLElement | null => {
    const full   = el.cloneNode(true) as HTMLElement;
    const points = breakPoints(full);
    let lo = 0, hi = points.length - 1, best = -1;
    while (lo <= hi) {
      const mid = (lo + hi) >> 1;
      el.replaceChildren(slice(full, null, points[mid]));
      if (fits()) { best = mid; lo = mid + 1; } else { hi = mid - 1; }
    }
    if (best < 0) {
      el.replaceChildren(slice(full, null, null));
      return null;
    }
    el.replaceChildren(slice(full, null, points[best]));
    const rest = el.cloneNode(false) as HTMLElement;
    rest.classList.add('cont');
    rest.appendChild(slice(full, points[best], null));
    while (rest.firstChild && (rest.firstChild.nodeName === 'BR'
      || (rest.firstChild.nodeType === Node.TEXT_NODE && !(rest.firstChild.textContent || '').trim()))) {
      rest.removeChild(rest.firstChild);
    }
    return rest;
  };

  const place = (block: HTMLElement) => {
    let b = block;
    let moved = false;
    const opensPage = b.classList.contains('act')
      || (cfg.sceneNewPage && b.classList.contains('scene') && !body.lastElementChild?.classList.contains('act'));
    if (opensPage && body.childElementCount > 0) newPage();
    body.appendChild(b);
    while (!fits()) {
      if (splittable(b)) {
        const rest = split(b);
        if (rest) {
          newPage();
          body.appendChild(rest);
          b = rest;
          continue;
        }
      }
      // Trop grand et insécable même sur une page neuve : on le laisse déborder plutôt que boucler.
      if (body.childElementCount === 1 || moved) return;
      const group = [b];
      b.remove();
      while (body.childElementCount > 1 && keepWithNext(body.lastElementChild)) {
        const prev = body.lastElementChild as HTMLElement;
        prev.remove();
        group.unshift(prev);
      }
      newPage();
      group.forEach(g => body.appendChild(g));
      moved = true;
    }
  };

  newPage();
  for (const block of Array.from(flow.children) as HTMLElement[]) place(block);
  flow.remove();

  const all = Array.from(pages.children) as HTMLElement[];
  let sceneKey = '';
  let pageInScene = 0;
  all.forEach((page, i) => {
    const blocks = Array.from(page.querySelector('.page-body')!.children) as HTMLElement[];
    const first  = blocks[0];
    if (!first || first.classList.contains('title')) return;
    // Page qui s'ouvre sur un acte : la scène, pour le numéro acte-scène-page, est celle qui commence plus bas.
    const at = first.dataset.scene ? first : blocks.find(b => b.classList.contains('scene')) ?? first;
    const key = `${at.dataset.actNo}-${at.dataset.sceneNo}`;
    pageInScene = key === sceneKey ? pageInScene + 1 : 1;
    sceneKey = key;

    const actNo   = Number(at.dataset.actNo || 0);
    // Page qui ouvre un acte : pas de titre courant, le numéro seul, comme dans l'ODT.
    const opening = first.classList.contains('act');
    const value = (t: BandToken): string => {
      if (opening && t !== 'page') return '';
      switch (t) {
        case 'title': return cfg.title;
        case 'act':   return first.dataset.act || '';
        case 'scene': return at.dataset.scene || '';
        case 'page':  return cfg.pageStyle === 'page' ? String(i + 1)
          : `${actNo ? `${actNo}-` : ''}${at.dataset.sceneNo || 0}-${pageInScene}.`;
      }
    };
    const band = (cls: string, b: Band) => {
      const slots = [b.left, b.center, b.right].map(tokens => tokens.map(value).filter(Boolean).join(cfg.separator));
      if (slots.every(x => !x)) return;
      const el = document.createElement('div');
      el.className = cls;
      ['l', 'c', 'r'].forEach((c, k) => {
        const span = document.createElement('span');
        span.className = c;
        span.textContent = slots[k];
        el.appendChild(span);
      });
      page.appendChild(el);
    };
    band('page-head', cfg.head);
    band('page-foot', cfg.foot);
    if (cfg.notes) {
      const notes = document.createElement('div');
      notes.className = 'page-notes';
      page.appendChild(notes);
    }
  });
  return all.length;
}
