import { defineConfig } from 'vite';
import { fileURLToPath, URL } from 'node:url';
import { threeAliasFor } from '@qplaze/framework/three/vite-alias';
import { debugAliasFor } from '@qplaze/framework/debug/vite-alias';

export default defineConfig(({ command }) => ({
  root: fileURLToPath(new URL('./', import.meta.url)),
  resolve: {
    // Условные alias'ы (оба — паттерн «модуль → stub на этапе сборки»):
    // - '@qplaze/framework/three' → stub.ts, когда game.config.json →
    //   renderer === 'pixi' (или флаг отсутствует). Вычёркивает three.js из
    //   production bundle (~600 КБ gzip). См. framework/src/three/vite-alias.js.
    // - '@qplaze/framework/debug' → stub.ts в РЕЛИЗНОЙ сборке: dev (serve) и
    //   `pnpm build:game --debug` (env QPLAZE_DEBUG_PANEL=1) получают настоящую
    //   debug-панель, релиз — no-op stub: чит-кнопки физически не в бандле.
    //   См. framework/src/debug/vite-alias.js и docs/20-debug-panel.md.
    alias: { ...threeAliasFor(import.meta.url), ...debugAliasFor(command) },
  },
  // Относительный base — ВСЕ ссылки в index.html и импорты JS начнутся с "./",
  // а не "/". Это нужно чтобы zip корректно работал при деплое в ЛЮБУЮ подпапку
  // (партнёр-портал, тест-сервер, file://) без настройки base-url на их стороне.
  base: './',
  build: {
    outDir: fileURLToPath(new URL('../dist/web', import.meta.url)),
    emptyOutDir: true,
    sourcemap: false,
    target: 'es2022',
    rollupOptions: {
      output: {
        // Vendor-split: публичные библиотеки (pixi.js, @pixi/*, three.js) уходят
        // в отдельный `vendor`-чанк, наш код (game/src + @qplaze/framework) —
        // в entry-чанк. Зачем: post-build обфускатор (Step 2.8) шифрует ТОЛЬКО
        // наш чанк. Раньше тут стоял `inlineDynamicImports: true` (всё одним
        // файлом ради anti-theft) — но тогда обфускатор по-модульно не мог
        // исключить three, и base64 string-array шифровал его горячие числовые
        // циклы (матричная математика) → jank в prod (ваза дёргалась в
        // master-of-pottery). three/pixi — open-source: обфускация на них =
        // proof-of-nothing, а perf-цена реальна. Сплит лечит корень — наш код
        // по-прежнему обфусцирован, vendor едет как есть (быстрее И меньше:
        // base64 больше не раздувает three). См. docs/09-build-and-release.md.
        // ⚠️ Top-level await в main.ts по-прежнему запрещён: PixiJS лениво
        // импортит рендереры, dynamic chunk + TLA в entry = ESM-deadlock
        // (CHANGELOG 0.0.1). main.ts уже TLA-free (`void (async()=>{})()`).
        manualChunks(id) {
          if (id.includes('node_modules')) {
            // @qplaze/framework — НАШ код. pnpm-symlink на части платформ может
            // резолвиться через node_modules — явно оставляем его в app-чанке,
            // чтобы он попал под обфускацию, а не в пропускаемый vendor.
            if (id.includes('@qplaze')) return undefined;
            return 'vendor';
          }
          return undefined;
        },
      },
    },
    // vendor-чанк ~600 KB (pixi+three eager) — by design, не code-split mistake.
    chunkSizeWarningLimit: 1000,
  },
  esbuild: {
    legalComments: 'none',
  },
  server: {
    host: true,
    port: 5273,
    strictPort: true,
  },
}));
