import { shallowRef, type ShallowRef } from 'vue';

/**
 * Données d'une vue rechargées à la demande (frappe, fichier modifié, bouton « Actualiser »).
 * Les chargements peuvent se chevaucher : seul le dernier demandé est publié.
 */
export class LiveQuery<T> {
  readonly data: ShallowRef<T | null> = shallowRef(null);
  private generation = 0;

  constructor(private load: () => Promise<T>) {}

  async refresh(): Promise<void> {
    const mine = ++this.generation;
    const next = await this.load();
    if (mine === this.generation) this.data.value = next;
  }

  stop(): void {
    this.generation++;
  }
}
