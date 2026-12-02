import { Notice } from 'obsidian';

/** Une notification est une phrase : elle finit par un point. */
export function sentence(text: string): string {
  const t = text.trim();
  return /[.!?…»]$/.test(t) ? t : `${t}.`;
}

/** Échec d'une action, toujours sous la même forme : « Export PDF impossible : raison. » ; le détail va dans la console. */
export function notifyFailure(action: string, error: unknown): void {
  console.error(`[Théâtre Writer] ${action} impossible :`, error);
  new Notice(`${action} impossible : ${sentence(error instanceof Error ? error.message : String(error))}`);
}

/** Lance l'action asynchrone d'une commande : son échec est signalé au lieu de se perdre dans la console. */
export function attempt(action: string, run: () => Promise<unknown>): void {
  run().catch(error => notifyFailure(action, error));
}
