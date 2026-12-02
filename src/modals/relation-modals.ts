import { Notice, type App, type Editor, type TFile } from 'obsidian';
import { insertRelationMarker } from '../editor-commands';
import { LINK_CHOICES, addFixedLink } from '../relation-ops';
import { newKinshipErrors } from '../coherence-query';
import { ConfirmModal } from './confirm-modal';
import type { Rapport } from '../relations';
import { VueModal } from '../ui/vue-modal';
import RelationMarkerForm from '../components/RelationMarkerForm.vue';
import AddLinkForm, { type AddLinkSpec } from '../components/AddLinkForm.vue';

export interface MarkerChoices {
  characters:      string[];
  sceneCharacters: string[];
  natures:         string[];
  initialFrom:     string;
}

export class RelationMarkerModal extends VueModal {
  constructor(app: App, private editor: Editor, private choices: MarkerChoices) {
    super(app);
  }

  protected component() { return RelationMarkerForm; }

  protected props() {
    return {
      ...this.choices,
      onConfirm: (rapport: Rapport) => { insertRelationMarker(this.editor, rapport); this.close(); },
      onCancel:  () => this.close(),
    };
  }
}

export class AddLinkModal extends VueModal {
  constructor(app: App, private from: TFile, private characters: string[], private initialFrom: string) {
    super(app);
  }

  protected component() { return AddLinkForm; }

  protected props() {
    return {
      characters:  this.characters,
      choices:     LINK_CHOICES,
      initialFrom: this.initialFrom,
      onConfirm:   (spec: AddLinkSpec) => this.closeAfter(() => this.link(spec)),
      onCancel:    () => this.close(),
    };
  }

  /** Un lien qui rendrait la parenté incohérente n'est écrit qu'après confirmation. */
  private async link({ from, choice, to }: AddLinkSpec): Promise<void> {
    const kind  = LINK_CHOICES[choice];
    const write = async () => {
      await addFixedLink(this.app, this.from, from, kind, to);
      new Notice(`${from} ${kind.label} ${to} : lien écrit dans les deux fiches.`);
    };
    const errors = await newKinshipErrors(this.app, this.from, [
      { from, kind: kind.own, to }, { from: to, kind: kind.other, to: from },
    ]);
    if (!errors.length) return write();
    new ConfirmModal(this.app, {
      title:        'Parenté incohérente',
      paragraphs:   [`« ${from} ${kind.label} ${to} » rendrait la parenté incohérente :`],
      items:        errors.map(e => e.message),
      after:        ['Une pièce peut le vouloir ; sinon, vérifiez les liens déjà écrits dans les fiches.'],
      confirmLabel: 'Écrire quand même',
      onConfirm:    write,
    }).open();
  }
}
