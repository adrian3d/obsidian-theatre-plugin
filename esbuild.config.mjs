import esbuild from 'esbuild';
import process  from 'process';

const prod = process.argv[2] === 'production';

const ctx = await esbuild.context({
  entryPoints: ['src/main.ts'],
  bundle:      true,
  external: [
    'obsidian',
    'electron',
    '@electron/remote', // dialogue natif (Obsidian ≥ 1.0)
    'zlib',             // Node.js built-in (Electron)
    'path',
    'fs',
    '@codemirror/autocomplete',
    '@codemirror/collab',
    '@codemirror/commands',
    '@codemirror/language',
    '@codemirror/lint',
    '@codemirror/search',
    '@codemirror/state',
    '@codemirror/view',
    '@lezer/common',
    '@lezer/highlight',
    '@lezer/lr',
  ],
  format:     'cjs',
  target:     'es2018',
  platform:   'node',
  logLevel:   'info',
  sourcemap:  prod ? false : 'inline',
  treeShaking: true,
  outfile:    'main.js',
});

if (prod) {
  await ctx.rebuild();
  process.exit(0);
} else {
  await ctx.watch();
}
