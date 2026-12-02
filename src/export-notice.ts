import { Notice } from 'obsidian';
import { notifyFailure } from './ui/notify';

const nodePath = require('path') as typeof import('path');

function electronShell(): { openPath(p: string): Promise<string> } | null {
  try { return require('electron').shell ?? null; } catch { /* hors Electron */ }
  try { return require('@electron/remote').shell ?? null; } catch { return null; }
}

/** Le temps de lire le nom du fichier et de cliquer sur le bouton. */
const DURATION = 12000;

export function exportDoneNotice(format: string, finalPath: string): void {
  const shell = electronShell();
  const fragment = createFragment(f => {
    f.createSpan({ text: `Export ${format.toUpperCase()} terminé : ${nodePath.basename(finalPath)}.` });
    if (!shell) return;
    f.createEl('button', { text: 'Ouvrir', cls: 'theatre-notice-btn' }, btn => {
      btn.addEventListener('click', () => {
        void shell.openPath(finalPath).then(error => {
          if (error) notifyFailure(`Ouverture de ${nodePath.basename(finalPath)}`, error);
        });
      });
    });
  });
  new Notice(fragment, DURATION);
}
