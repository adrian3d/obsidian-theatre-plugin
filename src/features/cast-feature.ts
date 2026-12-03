import { Notice, debounce, type App, type TFile } from 'obsidian';
import type { PlayInfo } from '../assembler';
import { nameKey } from '../cast';
import { addToCast, speakersOutsideCast } from '../cast-file';
import { attempt } from '../ui/notify';
import type { Feature } from './feature';

/** Un nom ne se propose qu'une fois écrit pour de bon, pas au fil de la frappe. */
const QUIET_DELAY = 3000;
/** Le temps de lire les noms et de cliquer sur le bouton. */
const NOTICE_DURATION = 15000;

function listOf(names: string[]): string {
  return names.length > 1 ? `${names.slice(0, -1).join(', ')} et ${names[names.length - 1]}` : names[0];
}

function proposeNotice(app: App, play: PlayInfo, names: string[]): void {
  const fragment = createFragment(f => {
    f.createSpan({ text: `${listOf(names)} ${names.length > 1 ? 'parlent' : 'parle'} dans la pièce sans être dans la distribution.` });
    f.createEl('button', { text: 'Ajouter à la distribution', cls: 'theatre-notice-btn' }, btn => {
      btn.addEventListener('click', () => attempt('Ajout à la distribution', async () => {
        for (const name of names) await addToCast(app, play, name);
        new Notice(`${listOf(names)} ${names.length > 1 ? 'entrent' : 'entre'} dans la distribution.`);
      }));
    });
  });
  new Notice(fragment, NOTICE_DURATION);
}

/**
 * Distribution : un nom qui parle dans une scène sans y être déclaré est proposé, une seule fois par session.
 * L'ajout ne crée pas de fiche : un petit rôle (un garde, un messager) n'en a pas besoin. Une faute de frappe
 * sur un nom connu n'est pas proposée.
 */
export const castFeature: Feature = ({ plugin, app }) => {
  const proposed = new Set<string>();
  const pending  = new Map<string, TFile>();

  const propose = async (files: TFile[]) => {
    const byPlay = new Map<string, { play: PlayInfo; names: string[] }>();
    for (const file of files) {
      const found = await speakersOutsideCast(app, file);
      if (!found) continue;
      const castPath = found.play.castFile!.path;
      const entry    = byPlay.get(castPath) ?? { play: found.play, names: [] };
      for (const name of found.names) {
        const key = `${castPath}|${nameKey(name)}`;
        if (proposed.has(key)) continue;
        proposed.add(key);
        entry.names.push(name);
      }
      byPlay.set(castPath, entry);
    }
    for (const { play, names } of byPlay.values()) if (names.length) proposeNotice(app, play, names);
  };

  const check = debounce(() => {
    const files = [...pending.values()];
    pending.clear();
    void propose(files).catch(err => console.error('[Théâtre Writer] Distribution :', err));
  }, QUIET_DELAY, true);

  plugin.registerEvent(app.metadataCache.on('changed', file => {
    if (file.extension !== 'md') return;
    pending.set(file.path, file);
    check();
  }));
  plugin.register(() => check.cancel());
};
