import type { NameIssue } from './cast';

export interface LineIssue {
  from: number;
  to: number;
  message: string;
}

const MALFORMED: { re: RegExp; message: string }[] = [
  {
    re: /^(\s*)(\*\*[^*:]+?\*\*\s*:)/,
    message: 'Réplique non reconnue : les deux-points doivent être dans le gras (**NOM :**).',
  },
  {
    re: /^(\s*)(\*\*[^*:]+?:\s+\*\*)/,
    message: 'Réplique non reconnue : pas d’espace avant les ** de fermeture (**NOM :**).',
  },
  {
    re: /^(\s*)(\p{Lu}[\p{Lu}\p{N}' \-.]*\p{Lu}\s*:)(?=\s|$)/u,
    message: 'Réplique non reconnue : le nom doit être en gras (**NOM :**).',
  },
];

export function malformedReplique(line: string): LineIssue | null {
  for (const { re, message } of MALFORMED) {
    const m = line.match(re);
    if (m) return { from: m[1].length, to: m[1].length + m[2].length, message };
  }
  return null;
}

export function nameIssueMessage(name: string, issue: NameIssue): string {
  if (issue.kind === 'typo') {
    return `Faute de frappe ? Personnage proche : ${issue.suggestion}. `
      + 'Clic droit → « Renommer le personnage » pour corriger dans toute la pièce.';
  }
  return `${name} n’est pas dans la distribution (personnages: dans l’en-tête de la pièce).`;
}
