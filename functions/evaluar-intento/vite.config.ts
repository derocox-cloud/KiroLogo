// Empaqueta la Lambda en un único dist/index.mjs para Node 24, con el intérprete
// del juego y el SDK dentro: así el despliegue no depende de node_modules.
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';

export default defineConfig({
  build: {
    ssr: fileURLToPath(new URL('./index.ts', import.meta.url)),
    outDir: fileURLToPath(new URL('./dist', import.meta.url)),
    emptyOutDir: true,
    target: 'node24',
    minify: false,
    sourcemap: true,
    rollupOptions: {
      output: { format: 'es', entryFileNames: 'index.mjs' },
    },
  },
  ssr: {
    noExternal: true,
    target: 'node',
  },
});
