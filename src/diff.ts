export type DiffType = 'same' | 'add' | 'del';

export interface DiffLine {
  type: DiffType;
  text: string;
  oldNo: number | null;
  newNo: number | null;
}

export type DiffBlock =
  | { kind: 'lines'; lines: DiffLine[] }
  | { kind: 'skip'; count: number };

// Au-delà, la pièce a été réécrite de bout en bout : un diff fin coûterait trop de mémoire.
const MAX_EDITS = 4000;

/** Différence ligne à ligne (algorithme de Myers), préfixe et suffixe communs mis de côté. */
export function diffLines(a: string[], b: string[]): DiffLine[] {
  let start = 0;
  while (start < a.length && start < b.length && a[start] === b[start]) start++;
  let endA = a.length, endB = b.length;
  while (endA > start && endB > start && a[endA - 1] === b[endB - 1]) { endA--; endB--; }

  const head = a.slice(0, start).map((text, i): DiffLine => ({ type: 'same', text, oldNo: i + 1, newNo: i + 1 }));
  const tail = a.slice(endA).map((text, i): DiffLine => ({
    type: 'same', text, oldNo: endA + i + 1, newNo: endB + i + 1,
  }));
  const middle = myers(a.slice(start, endA), b.slice(start, endB))
    .map(l => ({
      ...l,
      oldNo: l.oldNo === null ? null : l.oldNo + start,
      newNo: l.newNo === null ? null : l.newNo + start,
    }));
  return [...head, ...middle, ...tail];
}

function myers(a: string[], b: string[]): DiffLine[] {
  const n = a.length, m = b.length;
  const max = Math.min(n + m, MAX_EDITS);
  const off = max + 1;
  const v = new Int32Array(2 * max + 3);
  const trace: Int32Array[] = [];

  for (let d = 0; d <= max; d++) {
    trace.push(v.slice(off - d - 1, off + d + 2));
    for (let k = -d; k <= d; k += 2) {
      let x = k === -d || (k !== d && v[off + k - 1] < v[off + k + 1]) ? v[off + k + 1] : v[off + k - 1] + 1;
      let y = x - k;
      while (x < n && y < m && a[x] === b[y]) { x++; y++; }
      v[off + k] = x;
      if (x >= n && y >= m) return backtrack(trace, a, b);
    }
  }
  return [
    ...a.map((text, i): DiffLine => ({ type: 'del', text, oldNo: i + 1, newNo: null })),
    ...b.map((text, i): DiffLine => ({ type: 'add', text, oldNo: null, newNo: i + 1 })),
  ];
}

function backtrack(trace: Int32Array[], a: string[], b: string[]): DiffLine[] {
  const out: DiffLine[] = [];
  let x = a.length, y = b.length;
  for (let d = trace.length - 1; d >= 0; d--) {
    const v  = trace[d];
    const at = (k: number) => v[k + d + 1];
    const k  = x - y;
    const prevK = k === -d || (k !== d && at(k - 1) < at(k + 1)) ? k + 1 : k - 1;
    const prevX = at(prevK);
    const prevY = prevX - prevK;
    while (x > prevX && y > prevY) {
      out.push({ type: 'same', text: a[x - 1], oldNo: x, newNo: y });
      x--; y--;
    }
    if (d > 0) {
      if (x === prevX) out.push({ type: 'add', text: b[y - 1], oldNo: null, newNo: y });
      else             out.push({ type: 'del', text: a[x - 1], oldNo: x, newNo: null });
    }
    x = prevX; y = prevY;
  }
  return out.reverse();
}

/** Ne garde que `context` lignes inchangées autour de chaque modification. */
export function toBlocks(lines: DiffLine[], context = 3): DiffBlock[] {
  const keep = lines.map(() => false);
  lines.forEach((l, i) => {
    if (l.type === 'same') return;
    for (let j = Math.max(0, i - context); j <= Math.min(lines.length - 1, i + context); j++) keep[j] = true;
  });

  const blocks: DiffBlock[] = [];
  for (let i = 0; i < lines.length; i++) {
    const last = blocks[blocks.length - 1];
    if (keep[i]) {
      if (last?.kind === 'lines') last.lines.push(lines[i]);
      else blocks.push({ kind: 'lines', lines: [lines[i]] });
    } else if (last?.kind === 'skip') {
      last.count++;
    } else {
      blocks.push({ kind: 'skip', count: 1 });
    }
  }
  return blocks;
}
