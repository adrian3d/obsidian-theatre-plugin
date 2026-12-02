import type { ExportContext } from '../../../src/export-context';
import type { ExportOptions } from '../../../src/script';
import { DEFAULT_LAYOUT, LAYOUT_PRESETS, type LayoutOptions } from '../../../src/layout';
import type { CastMember } from '../../../src/cast';

export const SAMPLE_TITLE = "Le Château d'Elseneur";

export const SAMPLE_CAST: CastMember[] = [
  { name: 'HAMLET', description: 'prince de Danemark' },
  { name: 'OPHÉLIE', description: 'fille de Polonius' },
  { name: 'POLONIUS', description: '' },
  { name: 'LE FOSSOYEUR', description: 'personnage muet' },
];

export const SAMPLE_PLAY = [
  '---',
  'personnages:',
  '  - HAMLET, prince de Danemark',
  '  - OPHÉLIE, fille de Polonius',
  '  - POLONIUS',
  '  - LE FOSSOYEUR, personnage muet',
  '---',
  "# Le Château d'Elseneur",
  '',
  '## Acte I - La terrasse',
  '',
  '### Scène 1 - Minuit',
  '',
  '*La nuit. Une terrasse devant le château.*',
  '',
  "**HAMLET :** *(s'approchant)* Qui va là ? Répondez-moi.",
  '',
  "**POLONIUS :** Monseigneur, c'est moi.",
  '*(À part.)* Il ne me reconnaît pas.',
  '',
  '**HAMLET :** Être ou ne pas être, voilà la question :',
  "Est-il plus noble pour l'esprit de souffrir",
  'Les coups et les flèches de la fortune outrageante,',
  'Ou de prendre les armes contre une mer de tourments,',
  "Et, en leur faisant face, d'y mettre fin ?",
  'Mourir, dormir ;',
  'Rien de plus.',
  '',
  '**OPHÉLIE :** Monseigneur, *(à part)* comme il est pâle ! Vous sentez-vous bien ?',
  '',
  '### Scène 2 - Le spectre',
  '',
  '*Entre le SPECTRE.*',
  '',
  '**HAMLET :** "Parle"... je t\'écoute.',
  '',
  '**OPHÉLIE :** Je n\'ai rien vu.',
  'Rien entendu.',
  '*Elle sort.*',
  'Mais je reviendrai.',
  '',
  '## Acte II - Le cimetière',
  '',
  '### Scène 1 - La fosse',
  '',
  '**HAMLET :** Hélas, pauvre Yorick !',
  '',
  '**POLONIUS :** **Silence**, monseigneur.',
  '',
].join('\n');

export const NO_EXTRAS: Omit<ExportOptions, 'layout'> = {
  includeCharacterList: false,
  characterListOrder:   'appearance',
  includeSceneCast:     false,
  frenchTypography:     false,
};

export function presetOptions(id: string): LayoutOptions {
  const preset = LAYOUT_PRESETS.find(p => p.id === id);
  if (!preset) throw new Error(`modèle inconnu : ${id}`);
  return preset.options;
}

export function exportOptions(layout: Partial<LayoutOptions> = {}, extras: Partial<Omit<ExportOptions, 'layout'>> = {}): ExportOptions {
  return { ...NO_EXTRAS, ...extras, layout: { ...DEFAULT_LAYOUT, ...layout } };
}

export function sampleContext(raw = SAMPLE_PLAY): ExportContext {
  return { raw, title: SAMPLE_TITLE, cast: SAMPLE_CAST, author: '', defaultFilename: 'Le Château', outputDir: 'Le Château' };
}
