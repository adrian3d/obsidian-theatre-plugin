/**
 * Structure de la pièce : actes et scènes, pour le panneau latéral de navigation.
 * Module pur, testable sous Node seul.
 */

import type { TFile } from 'obsidian';
import { ACT_RE, SCENE_RE, frontmatterLineCount } from './parser';

export interface StructureNode {
  /** Identifiant unique dans la structure. */
  id: string;
  /** Titre affiché (nom de l'acte ou de la scène). */
  label: string;
  /** true pour un acte (peut avoir des enfants), false pour une scène. */
  isAct: boolean;
  /** Chemin du fichier de la scène ; null pour un acte. */
  filePath: string | null;
  /** Ligne du titre dans une pièce en un seul fichier ; null pour une pièce découpée. */
  line: number | null;
  /** Enfants (scènes d'un acte). */
  children: StructureNode[];
}

/**
 * Extrait la structure (actes → scènes) d'une pièce en un seul fichier
 * à partir de son contenu Markdown.
 */
export function structureFromContent(content: string, filePath: string): StructureNode[] {
  const lines = content.split('\n');
  const nodes: StructureNode[] = [];
  let currentAct: StructureNode | null = null;

  for (let i = frontmatterLineCount(lines); i < lines.length; i++) {
    const t = lines[i].trim();
    const a = t.match(ACT_RE);
    if (a) {
      currentAct = {
        id: `act-${i}`,
        label: a[1],
        isAct: true,
        filePath: null,
        line: i,
        children: [],
      };
      nodes.push(currentAct);
      continue;
    }
    const s = t.match(SCENE_RE);
    if (s) {
      const node: StructureNode = {
        id: `scene-${i}`,
        label: s[1],
        isAct: false,
        filePath,
        line: i,
        children: [],
      };
      if (currentAct) currentAct.children.push(node);
      else nodes.push(node);
    }
  }
  return nodes;
}

/**
 * Construit la structure d'une pièce découpée à partir de ses fichiers.
 * Les actes sont déduits des dossiers parents.
 */
export function structureFromFiles(
  files: { file: TFile; actName: string | null }[],
): StructureNode[] {
  const actMap = new Map<string, StructureNode>();
  const nodes: StructureNode[] = [];

  for (const { file, actName } of files) {
    if (actName) {
      let act = actMap.get(actName);
      if (!act) {
        act = {
          id: `act-${actName}`,
          label: actName,
          isAct: true,
          filePath: null,
          line: null,
          children: [],
        };
        actMap.set(actName, act);
        nodes.push(act);
      }
      act.children.push({
        id: `scene-${file.path}`,
        label: file.basename,
        isAct: false,
        filePath: file.path,
        line: null,
        children: [],
      });
    } else {
      // Scène hors acte (prologue) : à la racine.
      nodes.push({
        id: `scene-${file.path}`,
        label: file.basename,
        isAct: false,
        filePath: file.path,
        line: null,
        children: [],
      });
    }
  }
  return nodes;
}

/**
 * Aplatit la structure en une liste ordonnée de scènes (pour la navigation
 * scène suivante/précédente depuis le panneau).
 */
export function flattenScenes(nodes: StructureNode[]): StructureNode[] {
  const result: StructureNode[] = [];
  for (const node of nodes) {
    if (node.isAct) result.push(...flattenScenes(node.children));
    else result.push(node);
  }
  return result;
}
