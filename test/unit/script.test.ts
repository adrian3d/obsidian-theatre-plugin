import { describe, expect, it } from 'vitest';
import { buildScript, roleChoices, type ScriptItem } from '../../src/script';
import { NO_EXTRAS, SAMPLE_CAST, SAMPLE_PLAY } from './helpers/sample-play';

const NBSP  = '\u00A0';
const NNBSP = '\u202F';

const kinds = (items: ScriptItem[]) => items.map(i => i.kind);
const texts = (items: ScriptItem[], kind: ScriptItem['kind']) =>
  items.flatMap(i => (i.kind === kind && 'text' in i ? [i.text] : []));

describe('buildScript : structure de la pièce', () => {
  it('produit titre, actes, scènes, didascalies, noms et répliques dans l’ordre du texte', () => {
    const items = buildScript(SAMPLE_PLAY, SAMPLE_CAST, NO_EXTRAS);

    expect(kinds(items)).toEqual([
      'title',
      'act', 'scene', 'stage',
      'character', 'dialogue',
      'character', 'dialogue',
      'character', 'dialogue',
      'character', 'dialogue',
      'scene', 'stage',
      'character', 'dialogue',
      'character', 'dialogue', 'stage', 'dialogue',
      'act', 'scene',
      'character', 'dialogue',
      'character', 'dialogue',
    ]);
    expect(items[0]).toEqual({ kind: 'title', text: "Le Château d'Elseneur" });
    expect(texts(items, 'act')).toEqual(['Acte I - La terrasse', 'Acte II - Le cimetière']);
    expect(texts(items, 'scene')).toEqual(['Scène 1 - Minuit', 'Scène 2 - Le spectre', 'Scène 1 - La fosse']);
  });

  it('ignore le frontmatter : « personnages: » n’apparaît pas dans la pièce', () => {
    const items = buildScript(SAMPLE_PLAY, SAMPLE_CAST, NO_EXTRAS);

    expect(JSON.stringify(items)).not.toContain('personnages');
  });

  it('garde une ligne de vers par élément, avec l’italique et le gras Markdown bruts', () => {
    const items = buildScript(SAMPLE_PLAY, SAMPLE_CAST, NO_EXTRAS);
    const dialogues = items.filter(i => i.kind === 'dialogue');

    expect(dialogues[0]).toEqual({ kind: 'dialogue', lines: ["*(s'approchant)* Qui va là ? Répondez-moi."] });
    expect(dialogues[1]).toEqual({ kind: 'dialogue', lines: ["Monseigneur, c'est moi.", '*(À part.)* Il ne me reconnaît pas.'] });
    expect(dialogues[2]).toMatchObject({ lines: { length: 7 } });
    expect(dialogues[3]).toEqual({
      kind: 'dialogue', lines: ['Monseigneur, *(à part)* comme il est pâle ! Vous sentez-vous bien ?'],
    });
    expect(dialogues[dialogues.length - 1]).toEqual({ kind: 'dialogue', lines: ['**Silence**, monseigneur.'] });
  });

  it('coupe la réplique d’Ophélie en deux autour de la didascalie « Elle sort. » collée au texte', () => {
    const items = buildScript(SAMPLE_PLAY, SAMPLE_CAST, NO_EXTRAS);
    const i = items.findIndex(it => it.kind === 'stage' && it.text === 'Elle sort.');

    expect(items.slice(i - 2, i + 2)).toEqual([
      { kind: 'character', text: 'OPHÉLIE' },
      { kind: 'dialogue', lines: ["Je n'ai rien vu.", 'Rien entendu.'] },
      { kind: 'stage', text: 'Elle sort.' },
      { kind: 'dialogue', lines: ['Mais je reviendrai.'] },
    ]);
  });

  it('ne produit pas de texte de réplique pour un nom sans texte', () => {
    const items = buildScript('**HAMLET :**\n\n**OPHÉLIE :** Monseigneur ?', [], NO_EXTRAS);

    expect(items).toEqual([
      { kind: 'character', text: 'HAMLET' },
      { kind: 'character', text: 'OPHÉLIE' },
      { kind: 'dialogue', lines: ['Monseigneur ?'] },
    ]);
  });

  it('rattache au nom les vers écrits sous une réplique vide « **HAMLET :** »', () => {
    const items = buildScript('**HAMLET :**\nMourir, dormir ;\nRien de plus.', [], NO_EXTRAS);

    expect(items).toEqual([
      { kind: 'character', text: 'HAMLET' },
      { kind: 'dialogue', lines: ['Mourir, dormir ;', 'Rien de plus.'] },
    ]);
  });

  it('garde un paragraphe libre en « text » et ignore les filets « --- »', () => {
    const items = buildScript('Un prologue en prose.\n\n***\n\n*Rideau.*', [], NO_EXTRAS);

    expect(items).toEqual([
      { kind: 'text', text: 'Un prologue en prose.' },
      { kind: 'stage', text: 'Rideau.' },
    ]);
  });
});

describe('buildScript : liste des personnages', () => {
  const withList = (order: 'cast' | 'appearance' | 'lines') =>
    buildScript(SAMPLE_PLAY, SAMPLE_CAST, { ...NO_EXTRAS, includeCharacterList: true, characterListOrder: order });

  it('place la liste juste après le titre, sous l’intitulé « Personnages »', () => {
    const items = withList('cast');

    expect(items.slice(0, 6)).toEqual([
      { kind: 'title', text: "Le Château d'Elseneur" },
      { kind: 'charListHeading', text: 'Personnages' },
      { kind: 'charListItem', text: 'HAMLET, prince de Danemark' },
      { kind: 'charListItem', text: 'OPHÉLIE, fille de Polonius' },
      { kind: 'charListItem', text: 'POLONIUS' },
      { kind: 'charListItem', text: 'LE FOSSOYEUR, personnage muet' },
    ]);
  });

  it('place l’auteur sous le titre, avant la liste', () => {
    const items = buildScript(SAMPLE_PLAY, SAMPLE_CAST, { ...NO_EXTRAS, includeCharacterList: true }, 'William Shakespeare');

    expect(items.slice(0, 3)).toEqual([
      { kind: 'title', text: "Le Château d'Elseneur" },
      { kind: 'author', text: 'William Shakespeare' },
      { kind: 'charListHeading', text: 'Personnages' },
    ]);
  });

  it('suit l’ordre d’apparition, puis les rôles muets de la distribution', () => {
    expect(texts(withList('appearance'), 'charListItem')).toEqual([
      'HAMLET, prince de Danemark', 'POLONIUS', 'OPHÉLIE, fille de Polonius', 'LE FOSSOYEUR, personnage muet',
    ]);
  });

  it('suit le nombre de répliques (Hamlet 4, Polonius 2, Ophélie 2), à égalité dans l’ordre d’apparition', () => {
    expect(texts(withList('lines'), 'charListItem')).toEqual([
      'HAMLET, prince de Danemark', 'POLONIUS', 'OPHÉLIE, fille de Polonius', 'LE FOSSOYEUR, personnage muet',
    ]);
  });

  it('en ordre de distribution, reprend la graphie des répliques et ajoute les personnages non déclarés', () => {
    const raw = '# Pièce\n\n**Hamlet :** Oui.\n\n**HORATIO :** Non.';
    const items = buildScript(raw, [{ name: 'HAMLET', description: 'prince' }], {
      ...NO_EXTRAS, includeCharacterList: true, characterListOrder: 'cast',
    });

    expect(texts(items, 'charListItem')).toEqual(['Hamlet, prince', 'HORATIO']);
  });

  it('n’ajoute aucune liste quand la distribution et les répliques sont vides', () => {
    const items = buildScript('# Pièce\n\n*Rideau.*', [], { ...NO_EXTRAS, includeCharacterList: true });

    expect(kinds(items)).toEqual(['title', 'stage']);
  });

  it('place la liste en tête quand la pièce n’a pas de titre « # »', () => {
    const items = buildScript('**HAMLET :** Oui.', SAMPLE_CAST, { ...NO_EXTRAS, includeCharacterList: true });

    expect(kinds(items).slice(0, 2)).toEqual(['charListHeading', 'charListItem']);
    expect(kinds(items).slice(-2)).toEqual(['character', 'dialogue']);
  });
});

describe('buildScript : personnages présents dans chaque scène', () => {
  it('liste après chaque titre de scène les personnages qui y parlent, dans l’ordre d’apparition', () => {
    const items = buildScript(SAMPLE_PLAY, SAMPLE_CAST, { ...NO_EXTRAS, includeSceneCast: true });

    expect(texts(items, 'sceneCast')).toEqual(['HAMLET, POLONIUS, OPHÉLIE', 'HAMLET, OPHÉLIE', 'HAMLET, POLONIUS']);
    const scene = items.findIndex(i => i.kind === 'scene');
    expect(items[scene + 1]).toEqual({ kind: 'sceneCast', text: 'HAMLET, POLONIUS, OPHÉLIE' });
  });

  it('n’écrit rien sous une scène muette', () => {
    const items = buildScript('### Scène 1\n\n*Personne.*\n\n### Scène 2\n\n**HAMLET :** Enfin.', [], {
      ...NO_EXTRAS, includeSceneCast: true,
    });

    expect(kinds(items)).toEqual(['scene', 'stage', 'scene', 'sceneCast', 'character', 'dialogue']);
  });
});

describe('buildScript : typographie française', () => {
  const typo = buildScript(SAMPLE_PLAY, SAMPLE_CAST, { ...NO_EXTRAS, frenchTypography: true });

  it('convertit guillemets droits, points de suspension et apostrophes dans les répliques', () => {
    const hamlet = typo.filter(i => i.kind === 'dialogue')[4];

    expect(hamlet).toEqual({ kind: 'dialogue', lines: [`«${NBSP}Parle${NBSP}»… je t’écoute.`] });
  });

  it('met une espace fine avant « ? » et « ! », une insécable avant « : »', () => {
    const lines = typo.flatMap(i => (i.kind === 'dialogue' ? i.lines : []));

    expect(lines).toContain(`*(s’approchant)* Qui va là${NNBSP}? Répondez-moi.`);
    expect(lines).toContain(`Être ou ne pas être, voilà la question${NBSP}:`);
    expect(lines).toContain(`Mourir, dormir${NNBSP};`);
  });

  it('s’applique aussi au titre et aux didascalies, pas aux noms des personnages', () => {
    expect(typo[0]).toEqual({ kind: 'title', text: 'Le Château d’Elseneur' });
    expect(texts(typo, 'character')).toEqual(['HAMLET', 'POLONIUS', 'HAMLET', 'OPHÉLIE', 'HAMLET', 'OPHÉLIE', 'HAMLET', 'POLONIUS']);
  });

  it('laisse le texte intact sans l’option', () => {
    const plain = buildScript(SAMPLE_PLAY, SAMPLE_CAST, NO_EXTRAS);

    expect(plain.filter(i => i.kind === 'dialogue')[4]).toEqual({ kind: 'dialogue', lines: ['"Parle"... je t\'écoute.'] });
  });
});

describe('buildScript : texte d’un rôle', () => {
  const PLAY = [
    '# Hamlet', '',
    '## Acte I', '',
    '### Scène 1', '',
    '**BERNARDO :** Qui est là ?', '',
    '### Scène 2', '',
    '*Entre HAMLET, en noir.*', '',
    '**CLAUDIUS :** Mais maintenant, Hamlet, mon cousin et mon fils, *(il s’approche)* pourquoi ces nuages ?', '',
    '**HAMLET :** *(à part)* Un peu plus que cousin,',
    'et moins que fils.', '',
    '*Il se détourne.*', '',
    '**HAMLET :** Non, monseigneur.', '',
    '**GERTRUDE :** Quitte cette couleur de nuit.', '',
    '*Sortent les autres.*', '',
    '## Acte II', '',
    '### Scène 1', '',
    '**POLONIUS :** Donne-lui cet argent.',
  ].join('\n');
  const cast = [{ name: 'HAMLET', description: 'prince de Danemark' }];
  const role = (name: string) => buildScript(PLAY, cast, { ...NO_EXTRAS, includeCharacterList: true, role: name });

  it('garde le titre, le rôle, les actes et scènes où il est, ses répliques précédées de leur réplique d’appel', () => {
    expect(role('HAMLET')).toEqual([
      { kind: 'title', text: 'Hamlet' },
      { kind: 'charListHeading', text: 'Texte du rôle' },
      { kind: 'charListItem', text: 'HAMLET, prince de Danemark' },
      { kind: 'act', text: 'Acte I' },
      { kind: 'scene', text: 'Scène 2' },
      { kind: 'stage', text: 'Entre HAMLET, en noir.' },
      { kind: 'cue', name: 'CLAUDIUS', text: '… cousin et mon fils, pourquoi ces nuages ?' },
      { kind: 'character', text: 'HAMLET' },
      { kind: 'dialogue', lines: ['*(à part)* Un peu plus que cousin,', 'et moins que fils.'] },
      { kind: 'stage', text: 'Il se détourne.' },
      { kind: 'character', text: 'HAMLET' },
      { kind: 'dialogue', lines: ['Non, monseigneur.'] },
    ]);
  });

  it('garde l’auteur sous le titre, avant l’en-tête du rôle', () => {
    const items = buildScript(PLAY, cast, { ...NO_EXTRAS, role: 'HAMLET' }, 'William Shakespeare');

    expect(items.slice(0, 3)).toEqual([
      { kind: 'title', text: 'Hamlet' },
      { kind: 'author', text: 'William Shakespeare' },
      { kind: 'charListHeading', text: 'Texte du rôle' },
    ]);
  });

  it('une réplique d’appel courte est donnée entière ; un rôle sans titre de pièce reçoit tout de même son en-tête', () => {
    const items = buildScript('### Scène 1\n\n**A :** Viens.\n\n**B :** Oui.', [], { ...NO_EXTRAS, role: 'b' });
    expect(items).toEqual([
      { kind: 'charListHeading', text: 'Texte du rôle' },
      { kind: 'charListItem', text: 'b' },
      { kind: 'scene', text: 'Scène 1' },
      { kind: 'cue', name: 'A', text: 'Viens.' },
      { kind: 'character', text: 'B' },
      { kind: 'dialogue', lines: ['Oui.'] },
    ]);
  });
});

describe('roleChoices', () => {
  it('la distribution d’abord, puis ceux qui parlent sans y être, sans les répliques en note', () => {
    expect(roleChoices('**B :** x\n**A :** y\n%% **Z :** brouillon %%\n**C :** z', [{ name: 'A', description: '' }]))
      .toEqual(['A', 'B', 'C']);
  });
});
