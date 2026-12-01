import esbuild from 'esbuild';
import process  from 'process';
import vue      from 'unplugin-vue/esbuild';

const prod = process.argv[2] === 'production';

const ctx = await esbuild.context({
  entryPoints: ['src/main.ts'],
  bundle:      true,
  plugins:     [vue({ isProduction: prod })],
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
  // Vue : forcer le build runtime-only (templates pré-compilés par unplugin-vue,
  // donc pas besoin du compilateur à l'exécution) + flags attendus par esm-bundler.
  alias:      { vue: 'vue/dist/vue.runtime.esm-bundler.js' },
  define: {
    // platform 'node' résout les builds CJS de @vue/*, qui choisissent prod/dev à l'exécution
    // via NODE_ENV — jamais défini dans Obsidian, donc mode dev et les deux builds embarqués.
    'process.env.NODE_ENV':                   prod ? '"production"' : '"development"',
    __VUE_OPTIONS_API__:                     'true',
    __VUE_PROD_DEVTOOLS__:                     'false',
    __VUE_PROD_HYDRATION_MISMATCH_DETAILS__:   'false',
  },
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
