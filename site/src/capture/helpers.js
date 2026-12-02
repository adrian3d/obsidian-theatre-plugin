window.__d = {
  wait: (ms) => new Promise(r => setTimeout(r, ms)),
  file: (p) => app.vault.getAbstractFileByPath(p),
  async open(p, mode = 'source', { newTab = false } = {}) {
    const leaf = newTab ? app.workspace.getLeaf('tab') : app.workspace.getLeaf(false);
    await leaf.openFile(this.file(p), { state: { mode } , active: true });
    app.workspace.setActiveLeaf(leaf, { focus: true });
    await this.wait(500);
    return leaf;
  },
  editor() { return app.workspace.activeEditor?.editor; },
  async cmd(id) { window.activeWindow = window; window.activeDocument = document; const ok = app.commands.executeCommandById(id.includes(':') ? id : 'theatre-writer:' + id); await this.wait(600); return ok; },
  cursorAt(text, offset = 0) {
    const ed = this.editor(); const content = ed.getValue(); const i = content.indexOf(text);
    if (i < 0) throw new Error('not found: ' + text);
    const pos = ed.offsetToPos(i + offset); ed.setCursor(pos); ed.focus();
    ed.scrollIntoView({ from: pos, to: pos }, true);
    return pos;
  },
  closeModals() { document.querySelectorAll('.modal-container').forEach(m => m.querySelector('.modal-close-button')?.click()); },
  closeAll() { this.closeModals(); app.workspace.iterateAllLeaves(l => { if (l.getRoot() === app.workspace.rootSplit) l.detach(); }); },
  async scrollTo(text) {
    const el = [...document.querySelectorAll('.workspace-leaf.mod-active .view-content *')].find(e => e.children.length === 0 && e.textContent.includes(text));
    el?.scrollIntoView({ block: 'start' }); await this.wait(300);
  },
  fill(el, value) {
    if (typeof el === 'string') el = document.querySelector(el);
    const proto = el.tagName === 'TEXTAREA' ? HTMLTextAreaElement.prototype : el.tagName === 'SELECT' ? HTMLSelectElement.prototype : HTMLInputElement.prototype;
    Object.getOwnPropertyDescriptor(proto, 'value').set.call(el, value);
    el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true }));
  },
  fields() { return [...document.querySelectorAll('.modal input, .modal textarea, .modal select')]; },
  async top(text, px = 40) {
    const ed = this.editor(); const cm = ed.cm; const i = ed.getValue().indexOf(text);
    if (i < 0) throw new Error('not found: ' + text);
    cm.requestMeasure(); await this.wait(100);
    const block = cm.lineBlockAt(i);
    cm.scrollDOM.scrollTop = block.top + cm.documentTop - cm.scrollDOM.getBoundingClientRect().top + cm.scrollDOM.scrollTop - px;
    await this.wait(300);
    const block2 = cm.lineBlockAt(i);
    cm.scrollDOM.scrollTop = block2.top + cm.documentTop - cm.scrollDOM.getBoundingClientRect().top + cm.scrollDOM.scrollTop - px;
    await this.wait(300);
  },
  type(text) { document.activeElement && document.execCommand('insertText', false, text); },
  rightSidebar(open) { if (open) app.workspace.rightSplit.expand(); else app.workspace.rightSplit.collapse(); },
  leftSidebar(open) { if (open) app.workspace.leftSplit.expand(); else app.workspace.leftSplit.collapse(); },
  revealFolder(path) { const fe = app.workspace.getLeavesOfType('file-explorer')[0]?.view; const f = this.file(path); if (fe && f) fe.revealInFolder(f); },
};
return 'ok';
