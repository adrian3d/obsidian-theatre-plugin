/** Nombre à la française : « 1 234 ». */
export function count(n: number): string {
  return n.toLocaleString('fr-FR');
}

/** « 0 réplique », « 1 réplique », « 2 répliques » ; `many` pour un pluriel qui n'est pas en « s ». */
export function plural(n: number, one: string, many = `${one}s`): string {
  return `${count(n)} ${n > 1 ? many : one}`;
}
