import type { ExportContext } from './export-context';
import type { ExportOptions } from './script';

export type ExportFormat = 'odt' | 'pdf' | 'epub';

/** Écrit la pièce dans un fichier ; l'extension du format est ajoutée si besoin. */
export type PlayWriter = (ctx: ExportContext, absolutePath: string, options: ExportOptions) => Promise<void>;
