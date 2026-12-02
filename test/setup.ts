// Obsidian ajoute ces aides au DOM ; le code du plugin et ses tests s'en servent.
interface DomInfo { cls?: string | string[]; text?: string; attr?: Record<string, string>; title?: string; type?: string; href?: string; value?: string }

function apply(el: HTMLElement, o?: DomInfo | string): void {
  if (!o) return;
  if (typeof o === 'string') { el.className = o; return; }
  if (o.cls) el.className = Array.isArray(o.cls) ? o.cls.join(' ') : o.cls;
  if (o.text !== undefined) el.textContent = o.text;
  if (o.title) el.title = o.title;
  if (o.type) el.setAttribute('type', o.type);
  if (o.href) el.setAttribute('href', o.href);
  if (o.value !== undefined) (el as HTMLInputElement).value = o.value;
  for (const [k, v] of Object.entries(o.attr ?? {})) el.setAttribute(k, v);
}

function createEl<K extends keyof HTMLElementTagNameMap>(tag: K, o?: DomInfo | string, cb?: (el: HTMLElementTagNameMap[K]) => void): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  apply(el, o);
  cb?.(el);
  return el;
}

const helpers = {
  createEl<K extends keyof HTMLElementTagNameMap>(this: Node, tag: K, o?: DomInfo | string, cb?: (el: HTMLElementTagNameMap[K]) => void) {
    const el = createEl(tag, o, cb);
    this.appendChild(el);
    return el;
  },
  createDiv(this: Node, o?: DomInfo | string, cb?: (el: HTMLDivElement) => void) { return helpers.createEl.call(this, 'div', o, cb); },
  createSpan(this: Node, o?: DomInfo | string, cb?: (el: HTMLSpanElement) => void) { return helpers.createEl.call(this, 'span', o, cb); },
  empty(this: Node) { while (this.firstChild) this.removeChild(this.firstChild); },
  setText(this: HTMLElement, t: string) { this.textContent = t; },
  addClass(this: HTMLElement, ...c: string[]) { this.classList.add(...c); },
  removeClass(this: HTMLElement, ...c: string[]) { this.classList.remove(...c); },
  toggleClass(this: HTMLElement, c: string, on: boolean) { this.classList.toggle(c, on); },
  hasClass(this: HTMLElement, c: string) { return this.classList.contains(c); },
  setAttr(this: HTMLElement, k: string, v: string) { this.setAttribute(k, v); },
  toggle(this: HTMLElement, show: boolean) { this.style.display = show ? '' : 'none'; },
  show(this: HTMLElement) { this.style.display = ''; },
  hide(this: HTMLElement) { this.style.display = 'none'; },
};

for (const proto of [Node.prototype, DocumentFragment.prototype]) {
  for (const [name, fn] of Object.entries(helpers)) {
    Object.defineProperty(proto, name, { value: fn, configurable: true, writable: true });
  }
}

Object.assign(globalThis, {
  createEl,
  createDiv: (o?: DomInfo | string, cb?: (el: HTMLDivElement) => void) => createEl('div', o, cb),
  createSpan: (o?: DomInfo | string, cb?: (el: HTMLSpanElement) => void) => createEl('span', o, cb),
  createFragment: (cb?: (f: DocumentFragment) => void) => { const f = document.createDocumentFragment(); cb?.(f); return f; },
  activeDocument: document,
  activeWindow: window,
});
