export const enc = new TextEncoder();

/** Échappement XML d'un texte. */
export const x = (s: string) => s
  .replace(/&/g, '&amp;')
  .replace(/</g, '&lt;')
  .replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;');

export const cm = (mm: number) => `${(mm / 10).toFixed(2)}cm`;
