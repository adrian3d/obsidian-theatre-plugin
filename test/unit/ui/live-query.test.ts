import { describe, expect, it, vi } from 'vitest';
import { LiveQuery } from '../../../src/ui/live-query';

function deferred<T>() {
  let resolve!: (v: T) => void;
  const promise = new Promise<T>(r => { resolve = r; });
  return { promise, resolve };
}

describe('LiveQuery', () => {
  it('ne contient rien avant le premier chargement', () => {
    expect(new LiveQuery(async () => 1).data.value).toBeNull();
  });

  it('refresh charge et publie le résultat', async () => {
    const query = new LiveQuery(async () => 'Hamlet');
    await query.refresh();
    expect(query.data.value).toBe('Hamlet');
  });

  it('regroupe les demandes synchrones en un seul chargement', async () => {
    const pending = deferred<string>();
    const load = vi.fn(() => pending.promise);
    const query = new LiveQuery<string>(load);

    const first = query.refresh();
    const second = query.refresh();
    await Promise.resolve();
    expect(load).toHaveBeenCalledTimes(1);

    pending.resolve('récent');
    await Promise.all([first, second]);
    expect(query.data.value).toBe('récent');
  });

  it('rejoue une demande arrivée pendant un chargement et garde le résultat le plus récent', async () => {
    const slow = deferred<string>();
    const fast = deferred<string>();
    const load = vi.fn().mockReturnValueOnce(slow.promise).mockReturnValueOnce(fast.promise);
    const query = new LiveQuery<string>(load);

    const first = query.refresh();
    await Promise.resolve();
    const second = query.refresh();
    slow.resolve('ancien');
    await first;

    expect(load).toHaveBeenCalledTimes(2);
    expect(query.data.value).toBeNull();
    fast.resolve('récent');
    await second;
    expect(query.data.value).toBe('récent');
  });

  it('ignore un chargement terminé après stop()', async () => {
    const pending = deferred<string>();
    const query = new LiveQuery(() => pending.promise);

    const loading = query.refresh();
    query.stop();
    pending.resolve('trop tard');
    await loading;

    expect(query.data.value).toBeNull();
  });
});
