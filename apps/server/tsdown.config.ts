import { defineConfig } from 'tsdown';

export default defineConfig({
  entry: ['src/server.ts'],
  format: 'esm',
  platform: 'node',
  target: 'node26',
  outDir: 'dist',
  clean: true,
  sourcemap: true,
  dts: false,
  deps: {
    // `@bupa/shared` is TypeScript source in the monorepo. It resolves through the workspace
    // symlink to local files, so it is bundled; `alwaysBundle` states that intent explicitly.
    alwaysBundle: ['@bupa/shared'],
    // Runtime dependencies stay external (installed in the image). Fail the build if anything
    // from node_modules would be bundled by mistake.
    onlyBundle: [],
  },
});
