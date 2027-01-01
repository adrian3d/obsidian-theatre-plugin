import type { App, TFile } from 'obsidian';
import { resolvePlayFrom, type PlayInfo } from './assembler';
import { nameKey, parseCast, rankSpeakers, speakerHistory, type CastMember } from './cast';
import { characterStatsFromBlocks, totals } from './stats';
import { collectStageDirections, collectStageDirectionsFromBlocks, mergeUsage, type StageUsage } from './stages';
import { stripNotes } from './notes';
import { parseDocument } from './parser';
import type { TheatreSettings } from './types';

interface FileScan {
  mtime: number;
  counts: Map<string, number>;
  replies: number;
  words: number;
  stages: StageUsage;
}

export interface PlayCast {
  play: PlayInfo;
  /** Noms proposés à la saisie, une seule forme par personnage. */
  names: string[];
  /** Nombre de répliques par forme exacte du nom, sur toute la pièce. */
  counts: Map<string, number>;
  cast: CastMember[];
  descriptions: Map<string, string>;
  replies: number;
  words: number;
  stages: StageUsage;
}

export interface CharacterChoice {
  name: string;
  description?: string;
  predicted: boolean;
}

function scanContent(content: string, mtime: number): FileScan {
  const stripped = stripNotes(content);
  const blocks = parseDocument(stripped);
  const stats = characterStatsFromBlocks(blocks);
  const counts = new Map([...stats].map(([name, s]) => [name, s.replies]));
  const stages = stripped === content ? collectStageDirectionsFromBlocks(blocks) : collectStageDirections(content);
  return { mtime, counts, ...totals(stats), stages };
}

/**
 * Personnages d'une pièce entière (toutes ses scènes), mis en cache par fichier.
 * Le fichier en cours d'édition est lu depuis l'éditeur, pas depuis le disque :
 * la sauvegarde automatique a quelques secondes de retard sur la frappe.
 */
export class CharacterIndex {
  private scans = new Map<string, FileScan>();

  constructor(private app: App, private settings: () => TheatreSettings) {}

  forget(path: string): void {
    this.scans.delete(path);
  }

  private async scan(file: TFile): Promise<FileScan> {
    const cached = this.scans.get(file.path);
    if (cached && cached.mtime === file.stat.mtime) return cached;
    const scan = scanContent(await this.app.vault.cachedRead(file), file.stat.mtime);
    this.scans.set(file.path, scan);
    return scan;
  }

  async playCast(file: TFile, liveContent?: string): Promise<PlayCast> {
    const play  = resolvePlayFrom(this.app, file);
    const scans = await Promise.all(play.files.map(f =>
      f.path === file.path && liveContent !== undefined ? scanContent(liveContent, 0) : this.scan(f),
    ));

    const counts = new Map<string, number>();
    const stages: StageUsage = { lines: new Map(), asides: new Map() };
    let replies = 0, words = 0;
    for (const s of scans) {
      for (const [name, c] of s.counts) counts.set(name, (counts.get(name) ?? 0) + c);
      mergeUsage(stages, s.stages);
      replies += s.replies;
      words   += s.words;
    }

    const cast = play.castFile
      ? parseCast(this.app.metadataCache.getFileCache(play.castFile)?.frontmatter?.personnages)
      : [];

    const byKey = new Map<string, { name: string; count: number }>();
    const offer = (name: string, count: number) => {
      const k = nameKey(name);
      const current = byKey.get(k);
      if (!current || count > current.count) byKey.set(k, { name, count });
    };
    const settings = this.settings();
    if (settings.autoDetectCharacters) for (const [name, c] of counts) offer(name, c);
    for (const m of cast) offer(m.name, 0);
    for (const name of settings.characters) offer(name, 0);

    return {
      play,
      names: [...byKey.values()].map(v => v.name).sort((a, b) => a.localeCompare(b, 'fr')),
      counts,
      cast,
      descriptions: new Map(cast.filter(m => m.description).map(m => [nameKey(m.name), m.description])),
      replies,
      words,
      stages,
    };
  }

  /** Les personnages de la pièce, quel que soit le fichier ouvert : scène, index, fiche ou page du carnet. */
  async castFrom(file: TFile, liveContent?: string): Promise<PlayCast> {
    const play   = resolvePlayFrom(this.app, file);
    const inPlay = play.files.includes(file);
    const anchor = inPlay ? file : play.castFile ?? play.files[0] ?? file;
    return this.playCast(anchor, inPlay ? liveContent : undefined);
  }

  /** Personnages dans l'ordre où ils ont le plus de chances de parler à la ligne `line`. */
  async choices(file: TFile, content: string, line: number): Promise<CharacterChoice[]> {
    const cast   = await this.playCast(file, content);
    const ranked = rankSpeakers(cast.names, speakerHistory(content.split('\n'), line));
    return ranked.names.map(name => ({
      name,
      description: cast.descriptions.get(nameKey(name)),
      predicted:   name === ranked.predicted,
    }));
  }
}
