export type LineContext = 'text' | 'heading' | 'quote' | 'code' | `list:${number}`;

/** Ligne source reliée à une portion du Markdown rendu dans la relecture. */
export interface ReaderLine {
  /** Texte conservé après retrait des notes, utilisé pour retrouver la ligne rendue. */
  text: string;
  /** Ligne Markdown d’origine, commentaire compris. */
  rawText: string;
  /** Ligne dans le fichier ; null pour un en-tête généré par la relecture. */
  fileLine: number | null;
  /** Commentaire `%% … %%` déjà présent sur cette ligne. */
  note?: string | null;
  /** False pour un commentaire multiple ou multiligne que l’éditeur ne doit pas corrompre. */
  editable?: boolean;
  /** Contexte Markdown calculé sur le source complet, notamment pour les blocs de code. */
  context?: LineContext;
}

export interface ReaderLineOptions {
  /** Les notes sont masquées dans « Aperçu sans notes », mais restent modifiables. */
  showNotes?: boolean;
  onSave: (line: number, expectedText: string, note: string) => void | Promise<void>;
  onError?: (error: unknown) => void;
}
