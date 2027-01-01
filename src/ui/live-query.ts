import { shallowRef, type ShallowRef } from 'vue';

interface PendingRequest {
  resolve: () => void;
  reject: (reason: unknown) => void;
}

/**
 * Données d'une vue rechargées à la demande (frappe, fichier modifié, bouton « Actualiser »).
 * Un seul chargement est actif : les demandes groupées partagent son résultat, et une demande
 * arrivée pendant un chargement en déclenche un autre. Seul le résultat le plus récent est publié.
 */
export class LiveQuery<T> {
  readonly data: ShallowRef<T | null> = shallowRef(null);
  private generation = 0;
  private pending: PendingRequest[] = [];
  private processing = false;

  constructor(private load: () => Promise<T>) {}

  refresh(): Promise<void> {
    this.generation++;
    const promise = new Promise<void>((resolve, reject) => {
      this.pending.push({ resolve, reject });
    });
    if (!this.processing) {
      this.processing = true;
      // Laisser les appels synchrones se regrouper avant de démarrer le premier chargement.
      void Promise.resolve().then(() => this.process());
    }
    return promise;
  }

  private async process(): Promise<void> {
    try {
      while (this.pending.length > 0) {
        const batch = this.pending.splice(0);
        const generation = this.generation;
        try {
          const next = await this.load();
          if (generation === this.generation) this.data.value = next;
          for (const request of batch) request.resolve();
        } catch (error) {
          for (const request of batch) request.reject(error);
        }
      }
    } finally {
      this.processing = false;
    }
  }

  stop(): void {
    this.generation++;
    // Les demandes pas encore lancées ne doivent pas faire de travail après la fermeture.
    const pending = this.pending.splice(0);
    for (const request of pending) request.resolve();
  }
}
