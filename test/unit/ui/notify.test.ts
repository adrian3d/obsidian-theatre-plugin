import { describe, expect, it, vi } from 'vitest';
import { notices } from '../../obsidian/index';
import { attempt, notifyFailure, sentence } from '../../../src/ui/notify';

describe('notify', () => {
  it('termine une notification par un point, sauf ponctuation déjà présente', () => {
    expect(sentence('disque plein')).toBe('disque plein.');
    expect(sentence('Vraiment ?')).toBe('Vraiment ?');
    expect(sentence('« fin »')).toBe('« fin »');
  });

  it('signale un échec sous une seule forme : « Action impossible : raison. »', () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);

    notifyFailure('Ouverture du carnet', new Error('Carnet introuvable'));

    expect(notices.at(-1)?.message).toBe('Ouverture du carnet impossible : Carnet introuvable.');
  });

  it('signale l’échec d’une action asynchrone au lieu de le laisser dans la console', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);

    attempt('Création de la carte', async () => { throw new Error('Canvas inactif'); });

    await vi.waitFor(() => expect(notices.at(-1)?.message).toBe('Création de la carte impossible : Canvas inactif.'));
  });
});
