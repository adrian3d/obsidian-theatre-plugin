import { TFile, type App } from 'obsidian';
import { resolvePlayFrom, sideFolderPath, type PlayInfo } from './assembler';
import { hueFor, nameKey, parseCast } from './cast';
import { groupBlocks, groupHues, type GroupHues } from './groups';
import { playSheets, sheetGroups, type PlaySheet } from './play-sheets';
import { Signal } from './signal';

/** Teintes des groupes d'une pièce, dans l'ordre de la distribution, puis des fiches hors distribution. */
export function playGroupHues(app: App, play: PlayInfo, sheets: PlaySheet[] = playSheets(app, play)): GroupHues {
  const groupOf  = sheetGroups(sheets);
  const declared = play.castFile ? parseCast(app.metadataCache.getFileCache(play.castFile)?.frontmatter?.personnages).map(m => m.name) : [];
  const keys     = new Set(declared.map(nameKey));
  const names    = [...declared, ...sheets.map(s => s.character).filter(n => !keys.has(nameKey(n)))];
  return groupHues(groupBlocks(names, n => groupOf.get(nameKey(n)) ?? null));
}

interface PlayHues {
  play:  PlayInfo;
  hues:  GroupHues;
  /** Pour savoir si une fiche modifiée change les couleurs. */
  print: string;
}

const fingerprint = (h: GroupHues) => JSON.stringify([...h.members]);

/**
 * Teinte de chaque personnage selon son groupe, gardée par pièce : l'éditeur la demande à chaque ligne affichée.
 * `changed` prévient quand une fiche ou la distribution change les couleurs d'une pièce déjà vue.
 */
export class CharacterHues {
  readonly changed = new Signal();
  private playOf = new Map<string, string>();
  private plays  = new Map<string, PlayHues>();

  constructor(private app: App) {}

  hueOf(file: TFile | null, name: string): number {
    return (file && this.huesOf(file).members.get(nameKey(name))) ?? hueFor(name);
  }

  huesOf(file: TFile): GroupHues {
    let key = this.playOf.get(file.path);
    if (key === undefined || !this.plays.has(key)) {
      const play = resolvePlayFrom(this.app, file);
      key = play.castFile?.path ?? play.files[0]?.path ?? file.path;
      this.playOf.set(file.path, key);
      if (!this.plays.has(key)) this.plays.set(key, this.compute(play));
    }
    return this.plays.get(key)!.hues;
  }

  /** Fichiers ajoutés, déplacés ou supprimés : une scène peut avoir changé de pièce, une fiche disparu. */
  reset(): void {
    this.playOf.clear();
    this.plays.clear();
    this.changed.emit();
  }

  /** Une fiche ou une distribution modifiée : seules les pièces dont les couleurs changent sont signalées. */
  fileChanged(file: TFile): void {
    let changed = false;
    for (const [key, entry] of this.plays) {
      const sheets = sideFolderPath(entry.play, 'Personnages');
      if (file !== entry.play.castFile && !file.path.startsWith(`${sheets}/`)) continue;
      const next = this.compute(entry.play);
      if (next.print === entry.print) continue;
      this.plays.set(key, next);
      changed = true;
    }
    if (changed) this.changed.emit();
  }

  private compute(play: PlayInfo): PlayHues {
    const hues = playGroupHues(this.app, play);
    return { play, hues, print: fingerprint(hues) };
  }
}
