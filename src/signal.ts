/** Un événement auquel plusieurs modules s'abonnent sans se connaître (le curseur de l'éditeur a bougé…). */
export class Signal {
  private listeners = new Set<() => void>();

  /** Renvoie de quoi se désabonner. */
  on(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  emit(): void {
    for (const listener of this.listeners) listener();
  }
}
