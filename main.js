var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __export = (target, all) => {
  for (var name in all)
    __defProp(target, name, { get: all[name], enumerable: true });
};
var __copyProps = (to, from, except, desc) => {
  if (from && typeof from === "object" || typeof from === "function") {
    for (let key of __getOwnPropNames(from))
      if (!__hasOwnProp.call(to, key) && key !== except)
        __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
  }
  return to;
};
var __toCommonJS = (mod) => __copyProps(__defProp({}, "__esModule", { value: true }), mod);

// src/main.ts
var main_exports = {};
__export(main_exports, {
  default: () => TheatreWriterPlugin
});
module.exports = __toCommonJS(main_exports);
var import_obsidian7 = require("obsidian");
var import_view = require("@codemirror/view");
var import_state = require("@codemirror/state");

// src/types.ts
var DEFAULT_SETTINGS = {
  characters: [],
  autoDetectCharacters: true,
  authorName: ""
};

// src/parser.ts
var TITLE_RE = /^#\s+(.+)$/;
var ACT_RE = /^##\s+(.+)$/;
var SCENE_RE = /^###\s+(.+)$/;
var CHARACTER_RE = /^\*\*([^*:]+?)\s*:\*\*\s*(.*)$/;
var STAGE_RE = /^\*([^*]+)\*$/;
function parseDocument(content2) {
  const blocks = [];
  for (const line of content2.split("\n")) {
    const t = line.trim();
    if (!t) {
      blocks.push({ type: "empty", raw: line, text: "" });
      continue;
    }
    let m;
    if (m = t.match(TITLE_RE)) {
      blocks.push({ type: "title", raw: line, text: m[1] });
    } else if (m = t.match(ACT_RE)) {
      blocks.push({ type: "act", raw: line, text: m[1] });
    } else if (m = t.match(SCENE_RE)) {
      blocks.push({ type: "scene", raw: line, text: m[1] });
    } else if (m = t.match(CHARACTER_RE)) {
      blocks.push({
        type: "character",
        raw: line,
        text: t,
        character: m[1].trim(),
        dialogue: m[2].trim()
      });
    } else if (m = t.match(STAGE_RE)) {
      blocks.push({ type: "stage", raw: line, text: m[1] });
    } else {
      blocks.push({ type: "text", raw: line, text: t });
    }
  }
  return blocks;
}
function extractCharacters(content2) {
  const chars = /* @__PURE__ */ new Set();
  for (const b of parseDocument(content2)) {
    if (b.type === "character" && b.character)
      chars.add(b.character);
  }
  return [...chars].sort();
}
function countCharacterLines(content2) {
  var _a;
  const stats = /* @__PURE__ */ new Map();
  for (const b of parseDocument(content2)) {
    if (b.type === "character" && b.character) {
      stats.set(b.character, ((_a = stats.get(b.character)) != null ? _a : 0) + 1);
    }
  }
  return stats;
}

// src/stats-view.ts
var import_obsidian2 = require("obsidian");

// src/assembler.ts
var import_obsidian = require("obsidian");
function sortedMdFiles(folder) {
  return [...folder.children].filter(
    (c) => c instanceof import_obsidian.TFile && c.extension === "md" && c.name !== "index.md"
  ).sort(
    (a, b) => a.name.localeCompare(b.name, void 0, { numeric: true, sensitivity: "base" })
  );
}
function sortedSubfolders(folder) {
  return [...folder.children].filter((c) => c instanceof import_obsidian.TFolder).sort(
    (a, b) => a.name.localeCompare(b.name, void 0, { numeric: true, sensitivity: "base" })
  );
}
function hasIndex(app, folder) {
  return app.vault.getAbstractFileByPath((0, import_obsidian.normalizePath)(`${folder.path}/index.md`)) instanceof import_obsidian.TFile;
}
function looksLikePlayFolder(folder) {
  if (folder.isRoot())
    return false;
  const mdCount = folder.children.filter(
    (c) => c instanceof import_obsidian.TFile && c.extension === "md" && c.name !== "index.md"
  ).length;
  const folderCount = folder.children.filter((c) => c instanceof import_obsidian.TFolder).length;
  return mdCount >= 2 || mdCount >= 1 && folderCount >= 1 || folderCount >= 1;
}
async function titleFromIndex(app, folder) {
  var _a;
  const indexFile = app.vault.getAbstractFileByPath(
    (0, import_obsidian.normalizePath)(`${folder.path}/index.md`)
  );
  if (!(indexFile instanceof import_obsidian.TFile))
    return null;
  const content2 = await app.vault.read(indexFile);
  const m = content2.match(/^#\s+(.+)/m);
  return (_a = m == null ? void 0 : m[1]) != null ? _a : null;
}
function findPlayRoot(app, file) {
  var _a;
  const parent = file.parent;
  const grandparent = (_a = file.parent) == null ? void 0 : _a.parent;
  if (grandparent instanceof import_obsidian.TFolder && hasIndex(app, grandparent))
    return grandparent;
  if (parent instanceof import_obsidian.TFolder && hasIndex(app, parent))
    return parent;
  if (parent instanceof import_obsidian.TFolder && looksLikePlayFolder(parent))
    return parent;
  if (grandparent instanceof import_obsidian.TFolder && looksLikePlayFolder(grandparent))
    return grandparent;
  return null;
}
async function assemblePlay(app, playRoot) {
  var _a, _b;
  const title = (_a = await titleFromIndex(app, playRoot)) != null ? _a : playRoot.name;
  let result = `# ${title}

`;
  const directScenes = sortedMdFiles(playRoot);
  const actSubfolders = sortedSubfolders(playRoot);
  if (actSubfolders.length > 0) {
    for (const actFolder of actSubfolders) {
      const actTitle = (_b = await titleFromActFolder(app, actFolder)) != null ? _b : actFolder.name;
      result += `## ${actTitle}

`;
      for (const sceneFile of sortedMdFiles(actFolder)) {
        result += await sceneBlock(app, sceneFile);
      }
    }
    for (const f of directScenes) {
      result += await sceneBlock(app, f);
    }
  } else {
    for (const sceneFile of directScenes) {
      result += await sceneBlock(app, sceneFile);
    }
  }
  return result.trim();
}
async function titleFromActFolder(app, folder) {
  var _a;
  const indexFile = app.vault.getAbstractFileByPath(
    (0, import_obsidian.normalizePath)(`${folder.path}/index.md`)
  );
  if (!(indexFile instanceof import_obsidian.TFile))
    return null;
  const content2 = await app.vault.read(indexFile);
  const m = content2.match(/^##\s+(.+)/m);
  return (_a = m == null ? void 0 : m[1]) != null ? _a : null;
}
async function sceneBlock(app, file) {
  const raw = (await app.vault.read(file)).trim();
  const hasHead = raw.trimStart().match(/^#{1,3}\s/);
  const header = hasHead ? "" : `### ${file.basename}

`;
  return header + raw + "\n\n";
}
async function tryAssembleFullPlay(app, file) {
  var _a;
  const root = findPlayRoot(app, file);
  if (!root)
    return null;
  const content2 = await assemblePlay(app, root);
  if (!content2.trim())
    return null;
  const m = content2.match(/^#\s+(.+)/m);
  const title = (_a = m == null ? void 0 : m[1]) != null ? _a : root.name;
  return { content: content2, title, rootFolder: root };
}

// src/stats-view.ts
var STATS_VIEW_TYPE = "theatre-stats-view";
var TheatreStatsView = class extends import_obsidian2.ItemView {
  // compteur de génération pour annuler les rendus obsolètes
  constructor(leaf, plugin) {
    super(leaf);
    this.refreshGen = 0;
    this.plugin = plugin;
  }
  getViewType() {
    return STATS_VIEW_TYPE;
  }
  getDisplayText() {
    return "Th\xE9\xE2tre \u2013 Stats";
  }
  getIcon() {
    return "bar-chart-2";
  }
  async onOpen() {
    await this.refresh();
  }
  async refresh() {
    var _a;
    const gen = ++this.refreshGen;
    const root = this.containerEl.children[1];
    root.empty();
    root.createEl("h4", { text: "\u{1F3AD} R\xE9pliques par personnage" });
    const file = this.app.workspace.getActiveFile();
    if (!file || file.extension !== "md") {
      root.createEl("p", { text: "Ouvrez un fichier de pi\xE8ce.", cls: "theatre-no-data" });
      return;
    }
    const isIndex = file.name === "index.md";
    const assembled = isIndex ? await tryAssembleFullPlay(this.app, file) : null;
    if (gen !== this.refreshGen)
      return;
    const content2 = (_a = assembled == null ? void 0 : assembled.content) != null ? _a : await this.app.vault.read(file);
    if (gen !== this.refreshGen)
      return;
    root.createEl("p", {
      text: assembled ? `\u{1F4D6} ${assembled.title}` : `\u{1F4C4} ${file.basename}`,
      cls: "theatre-source-label"
    });
    const stats = countCharacterLines(content2);
    if (stats.size === 0) {
      root.createEl("p", {
        text: "Aucune r\xE9plique trouv\xE9e. Utilisez **NOM :** pour marquer les r\xE9pliques.",
        cls: "theatre-no-data"
      });
      return;
    }
    const sorted = [...stats.entries()].sort((a, b) => b[1] - a[1]);
    const total = sorted.reduce((s, [, c]) => s + c, 0);
    const max = sorted[0][1];
    const table = root.createEl("table", { cls: "theatre-stats-table" });
    const hrow = table.createEl("thead").createEl("tr");
    hrow.createEl("th", { text: "Personnage" });
    hrow.createEl("th", { text: "#", attr: { style: "text-align:right" } });
    hrow.createEl("th", { text: "%", attr: { style: "text-align:right" } });
    hrow.createEl("th", { text: "", attr: { style: "width:90px" } });
    const tbody = table.createEl("tbody");
    for (const [name, count] of sorted) {
      const row = tbody.createEl("tr");
      row.createEl("td", { text: name, cls: "theatre-stat-name" });
      row.createEl("td", { text: String(count), attr: { style: "text-align:right;font-variant-numeric:tabular-nums" } });
      row.createEl("td", { text: `${Math.round(count / total * 100)}%`, attr: { style: "text-align:right;color:var(--text-muted)" } });
      const barTd = row.createEl("td", { attr: { style: "padding-left:8px" } });
      const bg = barTd.createEl("div", { cls: "theatre-bar-bg" });
      const fill = bg.createEl("div", { cls: "theatre-bar-fill" });
      fill.style.width = `${Math.round(count / max * 100)}%`;
    }
    root.createEl("p", {
      text: `Total : ${total} r\xE9plique${total > 1 ? "s" : ""}`,
      cls: "theatre-total"
    });
    const btn = root.createEl("button", { text: "\u21BB Actualiser", cls: "theatre-refresh-btn" });
    btn.addEventListener("click", () => this.refresh());
  }
};

// src/character-suggest.ts
var import_obsidian3 = require("obsidian");
var CharacterSuggest = class extends import_obsidian3.EditorSuggest {
  constructor(app, plugin) {
    super(app);
    this.plugin = plugin;
  }
  onTrigger(cursor, editor, file) {
    const line = editor.getLine(cursor.line);
    const before = line.slice(0, cursor.ch);
    const match = before.match(/^\*\*([A-Za-zÀ-ÿ\s\-']*)$/);
    if (!match)
      return null;
    return {
      start: { line: cursor.line, ch: 2 },
      end: cursor,
      query: match[1]
    };
  }
  getSuggestions(ctx) {
    const q = ctx.query.toUpperCase();
    const file = this.app.workspace.getActiveFile();
    return this.plugin.getAllCharacters(file).filter((c) => c.toUpperCase().startsWith(q));
  }
  renderSuggestion(value, el) {
    el.addClass("theatre-suggest-item");
    el.createEl("span", { text: value });
  }
  selectSuggestion(value) {
    if (!this.context)
      return;
    const { editor, start } = this.context;
    const insertion = `${value} :** `;
    editor.replaceRange(insertion, start, this.context.end);
    editor.setCursor({ line: start.line, ch: start.ch + insertion.length });
  }
};

// src/modals.ts
var import_obsidian4 = require("obsidian");
var nodePath = require("path");
function vaultBasePath(app) {
  var _a;
  return (_a = app.vault.adapter.basePath) != null ? _a : "";
}
async function showNativeSaveDialog(defaultPath) {
  const tryDialog = async (dialog) => {
    var _a;
    if (!(dialog == null ? void 0 : dialog.showSaveDialog))
      return null;
    const result = await dialog.showSaveDialog({
      title: "Enregistrer la pi\xE8ce en ODT",
      defaultPath,
      filters: [{ name: "OpenDocument Text", extensions: ["odt"] }],
      properties: ["createDirectory", "showOverwriteConfirmation"]
    });
    return result.canceled ? null : (_a = result.filePath) != null ? _a : null;
  };
  try {
    const { remote } = require("electron");
    const result = await tryDialog(remote == null ? void 0 : remote.dialog);
    if (result !== null)
      return result;
  } catch (e) {
  }
  try {
    const remote = require("@electron/remote");
    const result = await tryDialog(remote == null ? void 0 : remote.dialog);
    if (result !== null)
      return result;
  } catch (e) {
  }
  return null;
}
var VaultFolderModal = class extends import_obsidian4.FuzzySuggestModal {
  constructor(app, onSelect) {
    super(app);
    this.onSelect = onSelect;
    this.setPlaceholder("Choisir un dossier dans le vault\u2026");
  }
  getItems() {
    const root = this.app.vault.getRoot();
    const folders = this.app.vault.getAllFolders();
    return [root, ...folders].sort((a, b) => a.path.localeCompare(b.path));
  }
  getItemText(folder) {
    return folder.path === "/" ? "/ (racine du vault)" : folder.path;
  }
  onChooseItem(folder) {
    this.onSelect(folder);
  }
};
var InsertCharacterModal = class extends import_obsidian4.Modal {
  constructor(app, plugin, editor, file) {
    super(app);
    this.plugin = plugin;
    this.editor = editor;
    this.file = file;
  }
  onOpen() {
    const { contentEl } = this;
    contentEl.createEl("h3", { text: "Ins\xE9rer une r\xE9plique" });
    const chars = this.plugin.getAllCharacters(this.file);
    if (chars.length > 0) {
      contentEl.createEl("p", { text: "Personnages existants :", cls: "theatre-modal-label" });
      const grid = contentEl.createEl("div", { cls: "theatre-character-grid" });
      for (const char of chars) {
        const btn2 = grid.createEl("button", { text: char, cls: "theatre-character-btn" });
        btn2.addEventListener("click", () => {
          this.insert(char);
          this.close();
        });
      }
    }
    contentEl.createEl("p", { text: "Nouveau personnage :", cls: "theatre-modal-label" });
    const row = contentEl.createEl("div", { cls: "theatre-input-row" });
    const input = row.createEl("input", {
      type: "text",
      placeholder: "NOM DU PERSONNAGE",
      cls: "theatre-character-input"
    });
    const btn = row.createEl("button", { text: "Ins\xE9rer \u2192", cls: "theatre-confirm-btn" });
    const go = () => {
      const name = input.value.trim().toUpperCase();
      if (name) {
        this.insert(name);
        this.close();
      }
    };
    btn.addEventListener("click", go);
    input.addEventListener("keydown", (e) => {
      if (e.key === "Enter")
        go();
    });
    setTimeout(() => input.focus(), 50);
  }
  insert(name) {
    const { line } = this.editor.getCursor();
    const isEmpty = this.editor.getLine(line).trim() === "";
    const prefix = isEmpty ? "" : "\n";
    this.editor.replaceSelection(`${prefix}**${name} :** `);
  }
  onClose() {
    this.contentEl.empty();
  }
};
var ExportOdtModal = class extends import_obsidian4.Modal {
  constructor(app, ctx, onConfirm) {
    super(app);
    this.ctx = ctx;
    this.onConfirm = onConfirm;
    this.filename = ctx.defaultFilename;
    this.includeCharacterList = false;
    this.includeSceneCast = false;
    const base = vaultBasePath(app);
    this.absDir = base && ctx.outputDir ? nodePath.join(base, ctx.outputDir) : base || ctx.outputDir || "";
  }
  onOpen() {
    const { contentEl } = this;
    contentEl.createEl("h3", { text: "Exporter en ODT" });
    contentEl.createEl("p", { text: "Nom du fichier :", cls: "theatre-modal-label" });
    const nameRow = contentEl.createEl("div", { cls: "theatre-input-row" });
    this.filenameEl = nameRow.createEl("input", {
      type: "text",
      cls: "theatre-character-input theatre-filename-input"
    });
    this.filenameEl.value = this.filename;
    nameRow.createEl("span", { text: ".odt", cls: "theatre-ext-label" });
    this.filenameEl.addEventListener("input", () => {
      this.filename = this.filenameEl.value.trim();
      this.refreshPreview();
    });
    contentEl.createEl("p", { text: "Emplacement :", cls: "theatre-modal-label" });
    const folderRow = contentEl.createEl("div", { cls: "theatre-input-row" });
    this.folderEl = folderRow.createEl("input", {
      type: "text",
      cls: "theatre-character-input theatre-folder-input"
    });
    this.folderEl.value = this.absDir;
    this.folderEl.addEventListener("input", () => {
      this.absDir = this.folderEl.value.trim();
      this.refreshPreview();
    });
    const browseBtn = folderRow.createEl("button", { text: "Parcourir\u2026", cls: "theatre-browse-btn" });
    browseBtn.addEventListener("click", () => this.browse());
    this.previewEl = contentEl.createEl("p", { cls: "theatre-path-preview" });
    this.refreshPreview();
    contentEl.createEl("p", { text: "Options :", cls: "theatre-modal-label" });
    const optionsDiv = contentEl.createEl("div", { cls: "theatre-options-section" });
    const charListLabel = optionsDiv.createEl("label", { cls: "theatre-option-label" });
    const charListCheckbox = charListLabel.createEl("input", { type: "checkbox" });
    charListCheckbox.checked = this.includeCharacterList;
    charListLabel.appendText(" Inclure la liste des personnages apr\xE8s le titre");
    const orderDiv = optionsDiv.createEl("div", { cls: "theatre-option-sub" });
    if (!this.includeCharacterList)
      orderDiv.style.display = "none";
    const makeRadio = (value, label, checked) => {
      const lbl = orderDiv.createEl("label", { cls: "theatre-option-label" });
      const radio = lbl.createEl("input", { type: "radio" });
      radio.name = "charListOrder";
      radio.value = value;
      radio.checked = checked;
      lbl.appendText(` ${label}`);
      return radio;
    };
    const radioAppearance = makeRadio("appearance", "Ordre d'apparition", true);
    const radioLines = makeRadio("lines", "Par nombre de r\xE9pliques (d\xE9croissant)", false);
    charListCheckbox.addEventListener("change", () => {
      this.includeCharacterList = charListCheckbox.checked;
      orderDiv.style.display = this.includeCharacterList ? "" : "none";
    });
    radioAppearance.addEventListener("change", () => {
    });
    radioLines.addEventListener("change", () => {
    });
    const sceneCastLabel = optionsDiv.createEl("label", { cls: "theatre-option-label" });
    const sceneCastCheckbox = sceneCastLabel.createEl("input", { type: "checkbox" });
    sceneCastCheckbox.checked = this.includeSceneCast;
    sceneCastLabel.appendText(" Personnages pr\xE9sents au d\xE9but de chaque sc\xE8ne");
    sceneCastCheckbox.addEventListener("change", () => {
      this.includeSceneCast = sceneCastCheckbox.checked;
    });
    const btnRow = contentEl.createEl("div", { cls: "theatre-btn-row" });
    const cancelBtn = btnRow.createEl("button", { text: "Annuler", cls: "theatre-cancel-btn" });
    const exportBtn = btnRow.createEl("button", { text: "Exporter \u2192", cls: "theatre-confirm-btn" });
    const go = () => {
      const name = this.filenameEl.value.trim();
      const dir = this.folderEl.value.trim();
      if (!name || !dir) {
        this.filenameEl.focus();
        return;
      }
      this.onConfirm(nodePath.join(dir, name), {
        includeCharacterList: this.includeCharacterList,
        characterListOrder: radioLines.checked ? "lines" : "appearance",
        includeSceneCast: this.includeSceneCast
      });
      this.close();
    };
    exportBtn.addEventListener("click", go);
    cancelBtn.addEventListener("click", () => this.close());
    this.filenameEl.addEventListener("keydown", (e) => {
      if (e.key === "Enter")
        go();
      if (e.key === "Escape")
        this.close();
    });
    setTimeout(() => {
      this.filenameEl.focus();
      this.filenameEl.select();
    }, 50);
  }
  // ---- Dialogue natif ou fallback vault ----------------------------------
  async browse() {
    const defaultPath = nodePath.join(
      this.folderEl.value.trim() || this.absDir,
      (this.filenameEl.value.trim() || this.filename) + ".odt"
    );
    const chosen = await showNativeSaveDialog(defaultPath);
    if (chosen) {
      this.absDir = nodePath.dirname(chosen);
      this.filename = nodePath.basename(chosen, ".odt");
      this.folderEl.value = this.absDir;
      this.filenameEl.value = this.filename;
    } else {
      new VaultFolderModal(this.app, (folder) => {
        const base = vaultBasePath(this.app);
        this.absDir = base ? nodePath.join(base, folder.path) : folder.path;
        this.folderEl.value = this.absDir;
        this.refreshPreview();
      }).open();
    }
    this.refreshPreview();
  }
  // ---- Aperçu ----------------------------------------------------------
  refreshPreview() {
    var _a, _b;
    const dir = ((_a = this.folderEl) == null ? void 0 : _a.value.trim()) || this.absDir;
    const name = ((_b = this.filenameEl) == null ? void 0 : _b.value.trim()) || this.filename;
    const full = name ? nodePath.join(dir, name + ".odt") : dir;
    this.previewEl.textContent = full;
  }
  onClose() {
    this.contentEl.empty();
  }
};
var NewPlayModal = class extends import_obsidian4.Modal {
  /** `targetFolder` : dossier où créer la pièce (depuis le menu contextuel).
   *  Si absent, on utilise le dossier du fichier actif. */
  constructor(app, plugin, targetFolder = null) {
    super(app);
    this.plugin = plugin;
    this.targetFolder = targetFolder;
  }
  onOpen() {
    const { contentEl } = this;
    contentEl.createEl("h3", { text: "Nouvelle pi\xE8ce de th\xE9\xE2tre" });
    contentEl.createEl("p", { text: "Titre *", cls: "theatre-modal-label" });
    const titleInput = contentEl.createEl("input", {
      type: "text",
      placeholder: "Ex : Les silences",
      cls: "theatre-character-input theatre-filename-input",
      attr: { style: "width:100%;box-sizing:border-box" }
    });
    contentEl.createEl("p", { text: "Auteur", cls: "theatre-modal-label" });
    const authorInput = contentEl.createEl("input", {
      type: "text",
      placeholder: "Votre nom",
      cls: "theatre-character-input theatre-filename-input",
      attr: { style: "width:100%;box-sizing:border-box" }
    });
    authorInput.value = this.plugin.settings.authorName;
    contentEl.createEl("p", { text: "Personnages (un par ligne)", cls: "theatre-modal-label" });
    const charsInput = contentEl.createEl("textarea", {
      placeholder: "ALICE\nBOB\nCHARLIE",
      cls: "theatre-textarea"
    });
    const grid = contentEl.createEl("div", { cls: "theatre-init-grid" });
    const actGroup = grid.createEl("div");
    actGroup.createEl("p", { text: "Actes (0 = sans acte)", cls: "theatre-modal-label" });
    const actInput = actGroup.createEl("input", {
      type: "number",
      cls: "theatre-number-input",
      attr: { min: "0", max: "10", value: "1" }
    });
    const sceneGroup = grid.createEl("div");
    sceneGroup.createEl("p", { text: "Sc\xE8nes par acte", cls: "theatre-modal-label" });
    const sceneInput = sceneGroup.createEl("input", {
      type: "number",
      cls: "theatre-number-input",
      attr: { min: "1", max: "20", value: "1" }
    });
    const btnRow = contentEl.createEl("div", { cls: "theatre-btn-row" });
    btnRow.createEl("button", { text: "Annuler", cls: "theatre-cancel-btn" }).addEventListener("click", () => this.close());
    const createBtn = btnRow.createEl("button", { text: "Cr\xE9er \u2192", cls: "theatre-confirm-btn" });
    const go = async () => {
      const title = titleInput.value.trim();
      if (!title) {
        titleInput.focus();
        titleInput.style.borderColor = "var(--color-red)";
        return;
      }
      const author = authorInput.value.trim();
      const chars = charsInput.value.split("\n").map((s) => s.trim().toUpperCase()).filter(Boolean);
      const nbActs = Math.max(0, parseInt(actInput.value) || 0);
      const nbScene = Math.max(1, parseInt(sceneInput.value) || 1);
      await this.createPlay(title, author, chars, nbActs, nbScene);
      this.close();
    };
    createBtn.addEventListener("click", go);
    titleInput.addEventListener("keydown", (e) => {
      if (e.key === "Enter")
        go();
    });
    setTimeout(() => titleInput.focus(), 50);
  }
  async createPlay(title, author, chars, nbActs, nbScenes) {
    var _a, _b, _c, _d, _e;
    const { app, plugin } = this;
    if (chars.length > 0) {
      plugin.settings.characters = [.../* @__PURE__ */ new Set([...plugin.settings.characters, ...chars])];
      await plugin.saveSettings();
    }
    let md = `# ${title}
`;
    if (author)
      md += `
*par ${author}*
`;
    md += "\n---\n\n";
    const firstChar = (_a = chars[0]) != null ? _a : "PERSONNAGE";
    if (nbActs === 0) {
      for (let s = 1; s <= nbScenes; s++) {
        md += `### Sc\xE8ne ${s}

*[Didascalie d'ouverture]*

**${firstChar} :** 

`;
      }
    } else {
      for (let a = 1; a <= nbActs; a++) {
        md += `## Acte ${toRoman(a)}

`;
        for (let s = 1; s <= nbScenes; s++) {
          md += `### Sc\xE8ne ${s}

*[Didascalie]*

**${firstChar} :** 

`;
        }
      }
    }
    const activeFile = app.workspace.getActiveFile();
    const dir = (_e = (_d = (_b = this.targetFolder) == null ? void 0 : _b.path) != null ? _d : (_c = activeFile == null ? void 0 : activeFile.parent) == null ? void 0 : _c.path) != null ? _e : "";
    const safeName = title.replace(/[\\/:*?"<>|#\[\]]/g, "-").trim();
    let filePath = dir ? `${dir}/${safeName}.md` : `${safeName}.md`;
    if (app.vault.getAbstractFileByPath(filePath)) {
      filePath = filePath.replace(/\.md$/, ` (nouveau).md`);
    }
    const newFile = await app.vault.create(filePath, md);
    await app.workspace.getLeaf().openFile(newFile);
  }
  onClose() {
    this.contentEl.empty();
  }
};
function toRoman(n) {
  const map = [[10, "X"], [9, "IX"], [5, "V"], [4, "IV"], [1, "I"]];
  let r = "", rem = n;
  for (const [v, s] of map) {
    while (rem >= v) {
      r += s;
      rem -= v;
    }
  }
  return r || String(n);
}
var NewSceneModal = class extends import_obsidian4.Modal {
  constructor(app, plugin, targetFolder) {
    super(app);
    this.plugin = plugin;
    this.targetFolder = targetFolder;
  }
  onOpen() {
    const { contentEl } = this;
    contentEl.createEl("h3", { text: "Nouvelle sc\xE8ne" });
    contentEl.createEl("p", {
      text: `Dans : ${this.targetFolder.path || "(racine du vault)"}`,
      cls: "theatre-save-hint"
    });
    contentEl.createEl("p", { text: "Nom de la sc\xE8ne *", cls: "theatre-modal-label" });
    const nameInput = contentEl.createEl("input", {
      type: "text",
      cls: "theatre-character-input theatre-filename-input",
      attr: { style: "width:100%;box-sizing:border-box" }
    });
    nameInput.value = this.suggestSceneName();
    contentEl.createEl("p", { text: "Didascalie d'ouverture", cls: "theatre-modal-label" });
    const stageInput = contentEl.createEl("input", {
      type: "text",
      placeholder: "Ex : Le rideau se l\xE8ve. La sc\xE8ne est vide.",
      cls: "theatre-character-input theatre-filename-input",
      attr: { style: "width:100%;box-sizing:border-box" }
    });
    const chars = this.plugin.getAllCharacters(this.app.workspace.getActiveFile());
    if (chars.length > 0) {
      contentEl.createEl("p", { text: "Premier personnage", cls: "theatre-modal-label" });
      const charGrid = contentEl.createEl("div", { cls: "theatre-character-grid" });
      let selectedChar = "";
      const noneBtn = charGrid.createEl("button", {
        text: "\u2014",
        cls: "theatre-character-btn theatre-char-selected",
        attr: { title: "Aucun" }
      });
      const charBtns = [noneBtn];
      noneBtn.addEventListener("click", () => {
        selectedChar = "";
        charBtns.forEach((b) => b.removeClass("theatre-char-selected"));
        noneBtn.addClass("theatre-char-selected");
      });
      for (const char of chars) {
        const btn = charGrid.createEl("button", { text: char, cls: "theatre-character-btn" });
        charBtns.push(btn);
        btn.addEventListener("click", () => {
          selectedChar = char;
          charBtns.forEach((b) => b.removeClass("theatre-char-selected"));
          btn.addClass("theatre-char-selected");
        });
      }
      const btnRow = contentEl.createEl("div", { cls: "theatre-btn-row" });
      btnRow.createEl("button", { text: "Annuler", cls: "theatre-cancel-btn" }).addEventListener("click", () => this.close());
      btnRow.createEl("button", { text: "Cr\xE9er \u2192", cls: "theatre-confirm-btn" }).addEventListener("click", async () => {
        await this.create(nameInput.value.trim(), stageInput.value.trim(), selectedChar);
        this.close();
      });
      nameInput.addEventListener("keydown", async (e) => {
        if (e.key !== "Enter")
          return;
        await this.create(nameInput.value.trim(), stageInput.value.trim(), selectedChar);
        this.close();
      });
    } else {
      const btnRow = contentEl.createEl("div", { cls: "theatre-btn-row" });
      btnRow.createEl("button", { text: "Annuler", cls: "theatre-cancel-btn" }).addEventListener("click", () => this.close());
      btnRow.createEl("button", { text: "Cr\xE9er \u2192", cls: "theatre-confirm-btn" }).addEventListener("click", async () => {
        await this.create(nameInput.value.trim(), stageInput.value.trim(), "");
        this.close();
      });
      nameInput.addEventListener("keydown", async (e) => {
        if (e.key !== "Enter")
          return;
        await this.create(nameInput.value.trim(), stageInput.value.trim(), "");
        this.close();
      });
    }
    setTimeout(() => {
      nameInput.focus();
      nameInput.select();
    }, 50);
  }
  // ---- Nom suggéré -------------------------------------------------------
  suggestSceneName() {
    const mdFiles = this.targetFolder.children.filter((c) => c instanceof import_obsidian4.TFile && c.extension === "md" && c.name !== "index.md");
    const nums = mdFiles.map((f) => {
      const m = f.basename.match(/\d+/);
      return m ? parseInt(m[0]) : 0;
    }).filter((n) => n > 0);
    const next = nums.length > 0 ? Math.max(...nums) + 1 : 1;
    return `Sc\xE8ne ${next}`;
  }
  // ---- Création du fichier -----------------------------------------------
  async create(name, stage, char) {
    if (!name)
      return;
    let md = `### ${name}

`;
    if (stage)
      md += `*${stage}*

`;
    if (char)
      md += `**${char} :** `;
    const safeName = name.replace(/[\\/:*?"<>|#\[\]]/g, "-").trim();
    const base = this.targetFolder.path;
    let filePath = base ? `${base}/${safeName}.md` : `${safeName}.md`;
    if (this.app.vault.getAbstractFileByPath(filePath)) {
      filePath = filePath.replace(/\.md$/, ` (nouveau).md`);
    }
    const newFile = await this.app.vault.create(filePath, md);
    await this.app.workspace.getLeaf().openFile(newFile);
  }
  onClose() {
    this.contentEl.empty();
  }
};
var ShortcutsModal = class extends import_obsidian4.Modal {
  onOpen() {
    const { contentEl } = this;
    contentEl.createEl("h3", { text: "\u{1F3AD} Raccourcis Th\xE9\xE2tre Writer" });
    const mod = import_obsidian4.Platform.isMacOS ? "\u2318" : "Ctrl";
    const sections = [
      {
        title: "Raccourcis clavier",
        entries: [
          { keys: [mod, "Shift", "R"], label: "Ins\xE9rer une r\xE9plique (palette de personnages)" },
          { keys: [mod, "Shift", "D"], label: "Ins\xE9rer / encadrer une didascalie" },
          { keys: ["Entr\xE9e"], label: "En fin de r\xE9plique \u2192 nouvelle r\xE9plique (autocompl\xE9tion)" }
        ]
      },
      {
        title: "Saisie intelligente",
        entries: [
          { keys: ["**"], label: "En d\xE9but de ligne \u2192 autocompl\xE9tion des personnages" }
        ]
      },
      {
        title: `Palette de commandes (${mod}+P)`,
        entries: [
          { keys: ["nouvelle pi\xE8ce"], label: "Initialiser une nouvelle pi\xE8ce" },
          { keys: ["nouvelle sc\xE8ne"], label: "Ajouter une sc\xE8ne dans l'acte courant" },
          { keys: ["statistiques"], label: "Ouvrir le panneau des r\xE9pliques par personnage" },
          { keys: ["d\xE9couper"], label: "D\xE9couper la pi\xE8ce en dossiers / fichiers" },
          { keys: ["exporter odt"], label: "Exporter la pi\xE8ce en fichier .odt" },
          { keys: ["raccourcis"], label: "Afficher cette fen\xEAtre" }
        ]
      }
    ];
    for (const section of sections) {
      contentEl.createEl("h4", { text: section.title, cls: "theatre-shortcuts-section" });
      const table = contentEl.createEl("table", { cls: "theatre-shortcuts-table" });
      const tbody = table.createEl("tbody");
      for (const entry of section.entries) {
        const row = tbody.createEl("tr");
        const keyTd = row.createEl("td", { cls: "theatre-shortcuts-keys" });
        entry.keys.forEach((k, i) => {
          if (i > 0)
            keyTd.appendText("+");
          keyTd.createEl("kbd", { text: k, cls: "theatre-kbd" });
        });
        row.createEl("td", { text: entry.label, cls: "theatre-shortcuts-label" });
      }
    }
    const closeBtn = contentEl.createEl("button", {
      text: "Fermer",
      cls: "theatre-confirm-btn",
      attr: { style: "margin-top:1.2em;float:right" }
    });
    closeBtn.addEventListener("click", () => this.close());
  }
  onClose() {
    this.contentEl.empty();
  }
};

// src/splitter.ts
var import_obsidian5 = require("obsidian");
function sanitize(name) {
  return name.replace(/[\\/:*?"<>|#\[\]]/g, "-").trim();
}
function renderBlocks(blocks) {
  return blocks.map((b) => b.raw).join("\n").trim();
}
async function ensureFolder(app, path) {
  const existing = app.vault.getAbstractFileByPath(path);
  if (existing instanceof import_obsidian5.TFolder)
    return;
  if (existing)
    throw new Error(`${path} existe d\xE9j\xE0 en tant que fichier.`);
  await app.vault.createFolder(path);
}
async function writeFile(app, path, content2) {
  const existing = app.vault.getAbstractFileByPath(path);
  if (existing instanceof import_obsidian5.TFile)
    await app.vault.modify(existing, content2);
  else
    await app.vault.create(path, content2);
}
async function splitPlayIntoFiles(app, file) {
  var _a, _b, _c;
  const content2 = await app.vault.read(file);
  const blocks = parseDocument(content2);
  const hasActs = blocks.some((b) => b.type === "act");
  const hasScenes = blocks.some((b) => b.type === "scene");
  if (!hasActs && !hasScenes) {
    new import_obsidian5.Notice("Aucun acte (##) ni sc\xE8ne (###) trouv\xE9 dans le document.");
    return;
  }
  const titleBlock = blocks.find((b) => b.type === "title");
  const playTitle = sanitize((_a = titleBlock == null ? void 0 : titleBlock.text) != null ? _a : file.basename);
  const displayTitle = (_b = titleBlock == null ? void 0 : titleBlock.text) != null ? _b : playTitle;
  const preamble = [];
  const acts = [];
  let curAct = null;
  let curScene = null;
  const flushScene = () => {
    if (curScene && curAct) {
      curAct.scenes.push(curScene);
      curScene = null;
    }
  };
  const flushAct = () => {
    flushScene();
    if (curAct) {
      acts.push(curAct);
      curAct = null;
    }
  };
  for (const block of blocks) {
    if (block.type === "title") {
      preamble.push(block);
      continue;
    }
    if (block.type === "act") {
      flushAct();
      curAct = { title: sanitize(block.text), preamble: [], scenes: [] };
      continue;
    }
    if (block.type === "scene") {
      flushScene();
      curScene = { title: sanitize(block.text), blocks: [block] };
      continue;
    }
    if (curScene) {
      curScene.blocks.push(block);
    } else if (curAct) {
      curAct.preamble.push(block);
    } else {
      preamble.push(block);
    }
  }
  flushAct();
  const base = ((_c = file.parent) == null ? void 0 : _c.path) ? file.parent.path + "/" : "";
  const playFolder = (0, import_obsidian5.normalizePath)(`${base}${playTitle}`);
  await ensureFolder(app, playFolder);
  let indexMd = `# ${displayTitle}

`;
  const preContent = renderBlocks(preamble.filter((b) => b.type !== "title"));
  if (preContent)
    indexMd += preContent + "\n\n";
  if (hasActs) {
    for (const act of acts) {
      const actFolder = (0, import_obsidian5.normalizePath)(`${playFolder}/${act.title}`);
      await ensureFolder(app, actFolder);
      indexMd += `## ${act.title}

`;
      const actPre = renderBlocks(act.preamble);
      if (actPre)
        indexMd += actPre + "\n\n";
      if (act.scenes.length > 0) {
        for (const scene of act.scenes) {
          const scenePath = (0, import_obsidian5.normalizePath)(`${actFolder}/${scene.title}.md`);
          await writeFile(app, scenePath, renderBlocks(scene.blocks));
        }
      } else {
        await writeFile(
          app,
          (0, import_obsidian5.normalizePath)(`${playFolder}/${act.title}.md`),
          `## ${act.title}

${actPre}`
        );
      }
      indexMd += "\n";
    }
  } else {
    for (const act of acts) {
      for (const scene of act.scenes) {
        const scenePath = (0, import_obsidian5.normalizePath)(`${playFolder}/${scene.title}.md`);
        await writeFile(app, scenePath, renderBlocks(scene.blocks));
      }
    }
  }
  await writeFile(app, (0, import_obsidian5.normalizePath)(`${playFolder}/index.md`), indexMd.trim());
  new import_obsidian5.Notice(`\u2705 Pi\xE8ce d\xE9coup\xE9e dans \xAB ${playTitle}/ \xBB (${acts.length} acte(s))`);
}

// src/odt-exporter.ts
var import_obsidian6 = require("obsidian");

// src/zip-writer.ts
var { deflateRawSync } = require("zlib");
var CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let j = 0; j < 8; j++)
      c = c & 1 ? 3988292384 ^ c >>> 1 : c >>> 1;
    t[i] = c >>> 0;
  }
  return t;
})();
function crc32(data) {
  let crc = 4294967295;
  for (const b of data)
    crc = CRC_TABLE[(crc ^ b) & 255] ^ crc >>> 8;
  return (crc ^ 4294967295) >>> 0;
}
function u16(buf, off, v) {
  buf[off] = v & 255;
  buf[off + 1] = v >> 8 & 255;
}
function u32(buf, off, v) {
  buf[off] = v & 255;
  buf[off + 1] = v >> 8 & 255;
  buf[off + 2] = v >> 16 & 255;
  buf[off + 3] = v >> 24 & 255;
}
function concat(arrays) {
  const total = arrays.reduce((s, a) => s + a.length, 0);
  const out = new Uint8Array(total);
  let pos = 0;
  for (const a of arrays) {
    out.set(a, pos);
    pos += a.length;
  }
  return out;
}
function createZip(entries) {
  const enc2 = new TextEncoder();
  const parts = [];
  const cdEntries = [];
  let offset = 0;
  for (const entry of entries) {
    const nameBytes = enc2.encode(entry.name);
    const uncompData = entry.data;
    const uncompSize = uncompData.length;
    const crc = crc32(uncompData);
    let compData;
    let method;
    if (entry.compress) {
      const buf = deflateRawSync(Buffer.from(uncompData));
      compData = new Uint8Array(buf.buffer, buf.byteOffset, buf.byteLength);
      method = 8;
    } else {
      compData = uncompData;
      method = 0;
    }
    const compSize = compData.length;
    const lh = new Uint8Array(30 + nameBytes.length);
    lh[0] = 80;
    lh[1] = 75;
    lh[2] = 3;
    lh[3] = 4;
    u16(lh, 4, 20);
    u16(lh, 6, 0);
    u16(lh, 8, method);
    u16(lh, 10, 0);
    u16(lh, 12, 8448);
    u32(lh, 14, crc);
    u32(lh, 18, compSize);
    u32(lh, 22, uncompSize);
    u16(lh, 26, nameBytes.length);
    u16(lh, 28, 0);
    lh.set(nameBytes, 30);
    cdEntries.push({ nameBytes, crc, compSize, uncompSize, method, localOffset: offset });
    parts.push(lh, compData);
    offset += lh.length + compData.length;
  }
  const cdParts = [];
  const cdOffset = offset;
  for (const e of cdEntries) {
    const cd = new Uint8Array(46 + e.nameBytes.length);
    cd[0] = 80;
    cd[1] = 75;
    cd[2] = 1;
    cd[3] = 2;
    u16(cd, 4, 20);
    u16(cd, 6, 20);
    u16(cd, 8, 0);
    u16(cd, 10, e.method);
    u16(cd, 12, 0);
    u16(cd, 14, 8448);
    u32(cd, 16, e.crc);
    u32(cd, 20, e.compSize);
    u32(cd, 24, e.uncompSize);
    u16(cd, 28, e.nameBytes.length);
    u16(cd, 30, 0);
    u16(cd, 32, 0);
    u16(cd, 34, 0);
    u16(cd, 36, 0);
    u32(cd, 38, 0);
    u32(cd, 42, e.localOffset);
    cd.set(e.nameBytes, 46);
    cdParts.push(cd);
    offset += cd.length;
  }
  const cdSize = offset - cdOffset;
  const eocd = new Uint8Array(22);
  eocd[0] = 80;
  eocd[1] = 75;
  eocd[2] = 5;
  eocd[3] = 6;
  u16(eocd, 4, 0);
  u16(eocd, 6, 0);
  u16(eocd, 8, entries.length);
  u16(eocd, 10, entries.length);
  u32(eocd, 12, cdSize);
  u32(eocd, 16, cdOffset);
  u16(eocd, 20, 0);
  return concat([...parts, ...cdParts, eocd]);
}

// src/odt-exporter.ts
function sanitizeFilename(name) {
  return name.replace(/[\\/:*?"<>|#\[\]]/g, "-").replace(/\s+/g, " ").trim();
}
async function prepareExport(app, file) {
  var _a, _b, _c, _d;
  const assembled = await tryAssembleFullPlay(app, file);
  if (assembled) {
    return {
      raw: assembled.content,
      title: assembled.title,
      defaultFilename: sanitizeFilename(assembled.title || assembled.rootFolder.name),
      outputDir: assembled.rootFolder.path
    };
  }
  const raw = await app.vault.read(file);
  const blks = parseDocument(raw);
  const title = (_b = (_a = blks.find((b) => b.type === "title")) == null ? void 0 : _a.text) != null ? _b : file.basename;
  return {
    raw,
    title,
    defaultFilename: sanitizeFilename(title || file.basename),
    outputDir: (_d = (_c = file.parent) == null ? void 0 : _c.path) != null ? _d : ""
  };
}
async function writeOdt(_app, ctx, outputAbsPath, author, options = { includeCharacterList: false, characterListOrder: "appearance", includeSceneCast: false }) {
  const finalPath = outputAbsPath.replace(/\.odt$/i, "") + ".odt";
  const body = markdownToOdtBody(ctx.raw, options);
  const zipData = createZip([
    { name: "mimetype", data: mimetype(), compress: false },
    { name: "META-INF/manifest.xml", data: manifest(), compress: true },
    { name: "meta.xml", data: meta(ctx.title, author), compress: true },
    { name: "settings.xml", data: settings(), compress: true },
    { name: "styles.xml", data: styles(), compress: true },
    { name: "content.xml", data: content(body), compress: true }
  ]);
  const fs = require("fs");
  const path = require("path");
  const dir = path.dirname(finalPath);
  if (!fs.existsSync(dir))
    fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(finalPath, Buffer.from(zipData));
  new import_obsidian6.Notice(`\u2705 Export ODT : ${path.basename(finalPath)}`);
}
var enc = new TextEncoder();
var x = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
function mimetype() {
  return enc.encode("application/vnd.oasis.opendocument.text");
}
function manifest() {
  return enc.encode(`<?xml version="1.0" encoding="UTF-8"?>
<manifest:manifest xmlns:manifest="urn:oasis:names:tc:opendocument:xmlns:manifest:1.0" manifest:version="1.2">
  <manifest:file-entry manifest:full-path="/"            manifest:media-type="application/vnd.oasis.opendocument.text"/>
  <manifest:file-entry manifest:full-path="content.xml"  manifest:media-type="text/xml"/>
  <manifest:file-entry manifest:full-path="styles.xml"   manifest:media-type="text/xml"/>
  <manifest:file-entry manifest:full-path="meta.xml"     manifest:media-type="text/xml"/>
  <manifest:file-entry manifest:full-path="settings.xml" manifest:media-type="text/xml"/>
</manifest:manifest>`);
}
function meta(title, author) {
  const now = (/* @__PURE__ */ new Date()).toISOString();
  return enc.encode(`<?xml version="1.0" encoding="UTF-8"?>
<office:document-meta
  xmlns:office="urn:oasis:names:tc:opendocument:xmlns:office:1.0"
  xmlns:dc="http://purl.org/dc/elements/1.1/"
  xmlns:meta="urn:oasis:names:tc:opendocument:xmlns:meta:1.0"
  office:version="1.2">
  <office:meta>
    <dc:title>${x(title)}</dc:title>
    <dc:creator>${x(author)}</dc:creator>
    <meta:creation-date>${now}</meta:creation-date>
    <dc:date>${now}</dc:date>
    <meta:generator>Obsidian Th\xE9\xE2tre Writer</meta:generator>
  </office:meta>
</office:document-meta>`);
}
function settings() {
  return enc.encode(`<?xml version="1.0" encoding="UTF-8"?>
<office:document-settings xmlns:office="urn:oasis:names:tc:opendocument:xmlns:office:1.0" office:version="1.2">
  <office:settings/>
</office:document-settings>`);
}
function styles() {
  return enc.encode(`<?xml version="1.0" encoding="UTF-8"?>
<office:document-styles
  xmlns:office="urn:oasis:names:tc:opendocument:xmlns:office:1.0"
  xmlns:style="urn:oasis:names:tc:opendocument:xmlns:style:1.0"
  xmlns:text="urn:oasis:names:tc:opendocument:xmlns:text:1.0"
  xmlns:fo="urn:oasis:names:tc:opendocument:xmlns:xsl-fo-compatible:1.0"
  office:version="1.2">

  <office:styles>

    <!-- Default -->
    <style:default-style style:family="paragraph">
      <style:paragraph-properties fo:line-height="150%"/>
      <style:text-properties fo:font-size="12pt" fo:font-family="Liberation Serif"/>
    </style:default-style>

    <!-- Titre de la pi\xE8ce -->
    <style:style style:name="TheatreTitle" style:family="paragraph">
      <style:paragraph-properties fo:text-align="center"
        fo:margin-top="3cm" fo:margin-bottom="1.5cm"/>
      <style:text-properties fo:font-size="22pt" fo:font-weight="bold"
        fo:text-transform="uppercase" fo:letter-spacing="0.12cm"/>
    </style:style>

    <!-- Acte  (saut de page avant) -->
    <style:style style:name="TheatreAct" style:family="paragraph">
      <style:paragraph-properties fo:text-align="center"
        fo:margin-top="0cm" fo:margin-bottom="0.8cm"
        fo:break-before="page"/>
      <style:text-properties fo:font-size="16pt" fo:font-weight="bold"
        fo:text-transform="uppercase" fo:letter-spacing="0.08cm"/>
    </style:style>

    <!-- Sc\xE8ne -->
    <style:style style:name="TheatreScene" style:family="paragraph">
      <style:paragraph-properties fo:text-align="center"
        fo:margin-top="1cm" fo:margin-bottom="0.6cm"/>
      <style:text-properties fo:font-size="13pt" fo:font-style="italic" fo:font-weight="bold"/>
    </style:style>

    <!-- Nom du personnage -->
    <style:style style:name="TheatreCharacter" style:family="paragraph">
      <style:paragraph-properties
        fo:margin-top="0.5cm" fo:margin-bottom="0cm" fo:margin-left="5cm"/>
      <style:text-properties fo:font-size="11pt" fo:font-weight="bold"
        fo:text-transform="uppercase" fo:letter-spacing="0.05cm"/>
    </style:style>

    <!-- R\xE9plique -->
    <style:style style:name="TheatreDialogue" style:family="paragraph">
      <style:paragraph-properties
        fo:margin-top="0cm" fo:margin-bottom="0.3cm"
        fo:margin-left="5cm" fo:margin-right="3cm"/>
      <style:text-properties fo:font-size="12pt"/>
    </style:style>

    <!-- Didascalie -->
    <style:style style:name="TheatreStage" style:family="paragraph">
      <style:paragraph-properties fo:text-align="center"
        fo:margin-top="0.4cm" fo:margin-bottom="0.4cm"
        fo:margin-left="2cm" fo:margin-right="2cm"/>
      <style:text-properties fo:font-size="10pt" fo:font-style="italic" fo:color="#666666"/>
    </style:style>

    <!-- Texte libre -->
    <style:style style:name="TheatreText" style:family="paragraph">
      <style:paragraph-properties fo:margin-bottom="0.2cm"/>
      <style:text-properties fo:font-size="12pt"/>
    </style:style>

    <!-- En-t\xEAte de la liste des personnages (DISTRIBUTION / PERSONNAGES) -->
    <style:style style:name="TheatreCharListHeading" style:family="paragraph">
      <style:paragraph-properties fo:text-align="center"
        fo:margin-top="2cm" fo:margin-bottom="0.8cm"/>
      <style:text-properties fo:font-size="14pt" fo:font-weight="bold"
        fo:text-transform="uppercase" fo:letter-spacing="0.1cm"/>
    </style:style>

    <!-- Entr\xE9e de la liste des personnages -->
    <style:style style:name="TheatreCharListItem" style:family="paragraph">
      <style:paragraph-properties fo:text-align="center"
        fo:margin-top="0.15cm" fo:margin-bottom="0.15cm"/>
      <style:text-properties fo:font-size="12pt" fo:font-style="italic"/>
    </style:style>

    <!-- Personnages pr\xE9sents au d\xE9but de chaque sc\xE8ne -->
    <style:style style:name="TheatreSceneCast" style:family="paragraph">
      <style:paragraph-properties fo:text-align="center"
        fo:margin-top="0cm" fo:margin-bottom="0.5cm"/>
      <style:text-properties fo:font-size="10pt" fo:font-style="italic" fo:color="#666666"
        fo:letter-spacing="0.04cm"/>
    </style:style>

  </office:styles>

  <!-- Mise en page A4 portrait -->
  <office:automatic-styles>
    <style:page-layout style:name="A4Portrait">
      <style:page-layout-properties
        fo:page-width="21cm" fo:page-height="29.7cm"
        style:print-orientation="portrait"
        fo:margin-top="3cm" fo:margin-bottom="3cm"
        fo:margin-left="3cm" fo:margin-right="3cm"/>
    </style:page-layout>
  </office:automatic-styles>

  <office:master-styles>
    <style:master-page style:name="Standard" style:page-layout-name="A4Portrait"/>
  </office:master-styles>

</office:document-styles>`);
}
function para(styleName, text) {
  return `    <text:p text:style-name="${styleName}">${x(text)}</text:p>
`;
}
function content(body) {
  return enc.encode(`<?xml version="1.0" encoding="UTF-8"?>
<office:document-content
  xmlns:office="urn:oasis:names:tc:opendocument:xmlns:office:1.0"
  xmlns:style="urn:oasis:names:tc:opendocument:xmlns:style:1.0"
  xmlns:text="urn:oasis:names:tc:opendocument:xmlns:text:1.0"
  xmlns:fo="urn:oasis:names:tc:opendocument:xmlns:xsl-fo-compatible:1.0"
  office:version="1.2">
  <office:automatic-styles/>
  <office:body>
    <office:text>
${body}    </office:text>
  </office:body>
</office:document-content>`);
}
function buildSceneCasts(blocks) {
  const result = /* @__PURE__ */ new Map();
  let sceneIdx = -1;
  let sceneChars = [];
  let seen = /* @__PURE__ */ new Set();
  const flush = () => {
    if (sceneIdx >= 0)
      result.set(sceneIdx, sceneChars);
  };
  for (let i = 0; i < blocks.length; i++) {
    const b = blocks[i];
    if (b.type === "scene") {
      flush();
      sceneIdx = i;
      sceneChars = [];
      seen = /* @__PURE__ */ new Set();
    } else if (b.type === "act") {
      flush();
      sceneIdx = -1;
    } else if (b.type === "character" && b.character && sceneIdx >= 0 && !seen.has(b.character)) {
      seen.add(b.character);
      sceneChars.push(b.character);
    }
  }
  flush();
  return result;
}
function markdownToOdtBody(raw, options) {
  var _a, _b;
  const blocks = parseDocument(raw);
  const characters = [];
  if (options.includeCharacterList) {
    const seen = /* @__PURE__ */ new Set();
    const byAppearance = [];
    for (const b of blocks) {
      if (b.type === "character" && b.character && !seen.has(b.character)) {
        seen.add(b.character);
        byAppearance.push(b.character);
      }
    }
    if (options.characterListOrder === "lines") {
      const lineCounts = countCharacterLines(raw);
      characters.push(
        ...byAppearance.slice().sort(
          (a, b) => {
            var _a2, _b2;
            return ((_a2 = lineCounts.get(b)) != null ? _a2 : 0) - ((_b2 = lineCounts.get(a)) != null ? _b2 : 0);
          }
        )
      );
    } else {
      characters.push(...byAppearance);
    }
  }
  const sceneCasts = options.includeSceneCast ? buildSceneCasts(blocks) : null;
  let body = "";
  let charListInserted = false;
  for (let i = 0; i < blocks.length; i++) {
    const b = blocks[i];
    switch (b.type) {
      case "title":
        body += para("TheatreTitle", b.text);
        if (options.includeCharacterList && characters.length > 0 && !charListInserted) {
          body += para("TheatreCharListHeading", "Personnages");
          for (const char of characters) {
            body += para("TheatreCharListItem", char);
          }
          charListInserted = true;
        }
        break;
      case "act":
        body += para("TheatreAct", b.text);
        break;
      case "scene": {
        body += para("TheatreScene", b.text);
        const cast = sceneCasts == null ? void 0 : sceneCasts.get(i);
        if (cast && cast.length > 0) {
          body += para("TheatreSceneCast", cast.join(", "));
        }
        break;
      }
      case "character":
        body += para("TheatreCharacter", (_a = b.character) != null ? _a : "");
        body += para("TheatreDialogue", (_b = b.dialogue) != null ? _b : "");
        break;
      case "stage":
        body += para("TheatreStage", `(${b.text})`);
        break;
      case "text":
        body += para("TheatreText", b.text);
        break;
      case "empty":
        break;
    }
  }
  return body;
}

// src/main.ts
var CHARACTER_LINE_RE = /^\*\*[^*:]+?\s*:\*\*\s*/;
var TheatreWriterPlugin = class extends import_obsidian7.Plugin {
  constructor() {
    super(...arguments);
    this.settings = { ...DEFAULT_SETTINGS };
    this.characterCache = /* @__PURE__ */ new Map();
  }
  // ---- Lifecycle -------------------------------------------------------
  async onload() {
    await this.loadSettings();
    this.registerView(STATS_VIEW_TYPE, (leaf) => new TheatreStatsView(leaf, this));
    this.registerMarkdownPostProcessor((el) => this.processMarkdown(el));
    this.registerEditorSuggest(new CharacterSuggest(this.app, this));
    this.registerEditorExtension(
      import_state.Prec.high(import_view.keymap.of([{
        key: "Enter",
        run: (view) => {
          const { state } = view;
          const sel = state.selection.main;
          if (!sel.empty)
            return false;
          const line = state.doc.lineAt(sel.head);
          if (!CHARACTER_LINE_RE.test(line.text))
            return false;
          if (sel.head !== line.to)
            return false;
          view.dispatch({
            changes: { from: sel.head, insert: "\n**" },
            selection: { anchor: sel.head + 3 }
          });
          return true;
        }
      }]))
    );
    this.addCommand({
      id: "new-play",
      name: "Nouvelle pi\xE8ce\u2026",
      callback: () => new NewPlayModal(this.app, this).open()
    });
    this.addCommand({
      id: "new-scene",
      name: "Nouvelle sc\xE8ne\u2026",
      checkCallback: (checking) => {
        const file = this.app.workspace.getActiveFile();
        const folder = file == null ? void 0 : file.parent;
        if (!folder || folder.isRoot())
          return false;
        if (!checking)
          new NewSceneModal(this.app, this, folder).open();
        return true;
      }
    });
    this.addCommand({
      id: "insert-character-line",
      name: "Ins\xE9rer une r\xE9plique",
      hotkeys: [{ modifiers: ["Ctrl", "Shift"], key: "r" }],
      editorCallback: (editor, view) => {
        var _a;
        new InsertCharacterModal(this.app, this, editor, (_a = view.file) != null ? _a : null).open();
      }
    });
    this.addCommand({
      id: "insert-stage-direction",
      name: "Ins\xE9rer une didascalie",
      hotkeys: [{ modifiers: ["Ctrl", "Shift"], key: "d" }],
      editorCallback: (editor) => {
        const sel = editor.getSelection();
        if (sel) {
          editor.replaceSelection(`*${sel}*`);
        } else {
          const { line, ch } = editor.getCursor();
          editor.replaceSelection("**");
          editor.setCursor({ line, ch: ch + 1 });
        }
      }
    });
    this.addCommand({
      id: "show-stats",
      name: "Afficher les statistiques",
      callback: () => this.activateStatsView()
    });
    this.addCommand({
      id: "split-into-files",
      name: "D\xE9couper en actes/sc\xE8nes (dossiers + fichiers)",
      checkCallback: (checking) => {
        const file = this.app.workspace.getActiveFile();
        if (!file)
          return false;
        if (!checking)
          splitPlayIntoFiles(this.app, file);
        return true;
      }
    });
    this.addCommand({
      id: "export-odt",
      name: "Exporter en ODT\u2026",
      checkCallback: (checking) => {
        const file = this.app.workspace.getActiveFile();
        if (!file || file.extension !== "md")
          return false;
        if (!checking) {
          prepareExport(this.app, file).then((ctx) => {
            new ExportOdtModal(this.app, ctx, (absolutePath, options) => {
              writeOdt(this.app, ctx, absolutePath, this.settings.authorName, options).catch((err) => {
                console.error("[Th\xE9\xE2tre Writer] Erreur export ODT:", err);
              });
            }).open();
          }).catch((err) => {
            console.error("[Th\xE9\xE2tre Writer] Erreur pr\xE9paration export:", err);
          });
        }
        return true;
      }
    });
    this.addCommand({
      id: "show-shortcuts",
      name: "Afficher les raccourcis",
      callback: () => new ShortcutsModal(this.app).open()
    });
    this.addRibbonIcon("scroll-text", "Th\xE9\xE2tre Writer", () => this.activateStatsView());
    this.registerEvent(
      this.app.workspace.on("file-menu", (menu, file) => {
        if (!(file instanceof import_obsidian7.TFolder))
          return;
        menu.addItem(
          (item) => item.setTitle("Nouvelle pi\xE8ce\u2026").setIcon("scroll-text").onClick(() => new NewPlayModal(this.app, this, file).open())
        );
        if (!file.isRoot()) {
          menu.addItem(
            (item) => item.setTitle("Nouvelle sc\xE8ne\u2026").setIcon("file-plus").onClick(() => new NewSceneModal(this.app, this, file).open())
          );
        }
      })
    );
    this.registerEvent(
      this.app.workspace.on("active-leaf-change", async () => {
        for (const leaf of this.app.workspace.getLeavesOfType(STATS_VIEW_TYPE)) {
          await leaf.view.refresh();
        }
      })
    );
    this.addSettingTab(new TheatreSettingTab(this.app, this));
    console.log("Th\xE9\xE2tre Writer charg\xE9.");
  }
  onunload() {
    this.app.workspace.detachLeavesOfType(STATS_VIEW_TYPE);
  }
  // ---- Markdown post-processor -----------------------------------------
  processMarkdown(el) {
    el.querySelectorAll("p").forEach((p) => {
      var _a;
      const first = p.firstElementChild;
      if ((first == null ? void 0 : first.tagName) === "STRONG") {
        const txt = ((_a = first.textContent) != null ? _a : "").trim();
        if (/^[A-ZÀ-Ÿa-zà-ÿ][\wÀ-ÿ\s\-'.]*\s*:$/.test(txt)) {
          p.addClass("theatre-character-line");
          first.addClass("theatre-character-name");
        }
      }
      const nonEmpty = Array.from(p.childNodes).filter(
        (n) => {
          var _a2;
          return !(n.nodeType === Node.TEXT_NODE && !((_a2 = n.textContent) == null ? void 0 : _a2.trim()));
        }
      );
      if (nonEmpty.length === 1 && nonEmpty[0].tagName === "EM") {
        p.addClass("theatre-stage-direction");
      }
    });
  }
  // ---- Characters cache ------------------------------------------------
  getAllCharacters(file) {
    var _a;
    const chars = new Set(this.settings.characters);
    if (file && this.settings.autoDetectCharacters) {
      ((_a = this.characterCache.get(file.path)) != null ? _a : []).forEach((c) => chars.add(c));
      this.app.vault.read(file).then((content2) => {
        this.characterCache.set(file.path, extractCharacters(content2));
      });
    }
    return [...chars].sort();
  }
  // ---- Stats view -------------------------------------------------------
  async activateStatsView() {
    const leaves = this.app.workspace.getLeavesOfType(STATS_VIEW_TYPE);
    if (leaves.length) {
      this.app.workspace.revealLeaf(leaves[0]);
      await leaves[0].view.refresh();
      return;
    }
    const leaf = this.app.workspace.getRightLeaf(false);
    if (leaf) {
      await leaf.setViewState({ type: STATS_VIEW_TYPE, active: true });
      this.app.workspace.revealLeaf(leaf);
    }
  }
  // ---- Settings --------------------------------------------------------
  async loadSettings() {
    this.settings = Object.assign({}, DEFAULT_SETTINGS, await this.loadData());
  }
  async saveSettings() {
    await this.saveData(this.settings);
  }
};
var TheatreSettingTab = class extends import_obsidian7.PluginSettingTab {
  constructor(app, plugin) {
    super(app, plugin);
    this.plugin = plugin;
  }
  display() {
    const { containerEl } = this;
    containerEl.empty();
    containerEl.createEl("h2", { text: "\u{1F3AD} Th\xE9\xE2tre Writer \u2014 Param\xE8tres" });
    new import_obsidian7.Setting(containerEl).setName("Auteur").setDesc("Nom affich\xE9 dans les m\xE9tadonn\xE9es ODT.").addText((t) => t.setPlaceholder("Votre nom").setValue(this.plugin.settings.authorName).onChange(async (v) => {
      this.plugin.settings.authorName = v;
      await this.plugin.saveSettings();
    }));
    new import_obsidian7.Setting(containerEl).setName("D\xE9tection automatique des personnages").setDesc("Ajoute automatiquement les personnages d\xE9tect\xE9s dans le fichier actif \xE0 la liste de l'autocompl\xE9tion.").addToggle((t) => t.setValue(this.plugin.settings.autoDetectCharacters).onChange(async (v) => {
      this.plugin.settings.autoDetectCharacters = v;
      await this.plugin.saveSettings();
    }));
    new import_obsidian7.Setting(containerEl).setName("Personnages fixes").setDesc("Personnages toujours disponibles dans l'autocompl\xE9tion (un par ligne). Inutile si la d\xE9tection automatique est activ\xE9e.").addTextArea((t) => {
      t.setPlaceholder("HAMLET\nOPH\xC9LIE\nGERTRUDE").setValue(this.plugin.settings.characters.join("\n")).onChange(async (v) => {
        this.plugin.settings.characters = v.split("\n").map((s) => s.trim().toUpperCase()).filter(Boolean);
        await this.plugin.saveSettings();
      });
      t.inputEl.rows = 8;
      t.inputEl.style.width = "100%";
    });
  }
};
