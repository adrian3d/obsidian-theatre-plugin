import { Notice, type App, type Editor, type TFile } from 'obsidian';
import { insertRelationMarker } from '../editor-commands';
import { LINK_CHOICES, addFixedLink } from '../relation-ops';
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

  private async link({ from, choice, to }: AddLinkSpec): Promise<void> {
    const kind = LINK_CHOICES[choice];
    await addFixedLink(this.app, this.from, from, kind, to);
    new Notice(`${from} ${kind.label} ${to} : lien écrit dans les deux fiches.`);
  }
}
