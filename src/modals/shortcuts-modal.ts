import { Platform, type App, type Hotkey, type PluginManifest } from 'obsidian';
import { VueModal } from '../ui/vue-modal';
import Shortcuts, { type ShortcutCommand } from '../components/Shortcuts.vue';

interface CommandRegistry {
  commands: { listCommands(): { id: string; name: string; hotkeys?: Hotkey[] }[] };
  hotkeyManager?: {
    getHotkeys(id: string): Hotkey[] | undefined;
    getDefaultHotkeys(id: string): Hotkey[] | undefined;
  };
}

function hotkeyKeys(hotkey: Hotkey, mod: string): string[] {
  const names: Record<string, string> = { Mod: mod, Shift: 'Shift', Alt: Platform.isMacOS ? '⌥' : 'Alt', Ctrl: 'Ctrl', Meta: '⌘' };
  return [...hotkey.modifiers.map(m => names[m] ?? m), hotkey.key.length === 1 ? hotkey.key.toUpperCase() : hotkey.key];
}

/** Les commandes du plugin telles que la palette les nomme, avec leurs raccourcis (ceux de l'utilisateur d'abord). */
export function pluginCommands(app: App, manifest: Pick<PluginManifest, 'id' | 'name'>, mod: string): ShortcutCommand[] {
  const { commands, hotkeyManager } = app as unknown as CommandRegistry;
  const prefix = `${manifest.name}: `;
  return commands.listCommands()
    .filter(c => c.id.startsWith(`${manifest.id}:`))
    .map(c => ({
      name: c.name.startsWith(prefix) ? c.name.slice(prefix.length) : c.name,
      keys: (hotkeyManager?.getHotkeys(c.id) ?? hotkeyManager?.getDefaultHotkeys(c.id) ?? c.hotkeys ?? []).map(h => hotkeyKeys(h, mod)),
    }));
}

export class ShortcutsModal extends VueModal {
  constructor(app: App, private manifest: Pick<PluginManifest, 'id' | 'name'>) {
    super(app);
  }

  protected component() { return Shortcuts; }

  protected props() {
    const mod = Platform.isMacOS ? '⌘' : 'Ctrl';
    return { mod, commands: pluginCommands(this.app, this.manifest, mod), onClose: () => this.close() };
  }
}
