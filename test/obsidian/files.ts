export abstract class TAbstractFile {
  name: string;
  parent: TFolder | null = null;
  constructor(public path: string) {
    this.name = path.split('/').pop() ?? path;
  }
}

export class TFile extends TAbstractFile {
  basename: string;
  extension: string;
  stat = { ctime: 0, mtime: 0, size: 0 };
  constructor(path: string) {
    super(path);
    const dot = this.name.lastIndexOf('.');
    this.basename = dot > 0 ? this.name.slice(0, dot) : this.name;
    this.extension = dot > 0 ? this.name.slice(dot + 1) : '';
  }
}

export class TFolder extends TAbstractFile {
  children: TAbstractFile[] = [];
  constructor(path: string) {
    super(path);
    if (path === '/' || path === '') { this.path = '/'; this.name = ''; }
  }
  isRoot(): boolean { return this.path === '/'; }
}
