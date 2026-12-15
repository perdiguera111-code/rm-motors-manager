import { defineConfig } from 'vite';
import { tanstackStart } from '@tanstack/react-start/plugin/vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import tsconfigPaths from 'vite-tsconfig-paths';
import { nitro } from 'nitro/vite';
import netlify from '@netlify/vite-plugin-tanstack-start';

const isNetlifyBuild = process.env["NETLIFY"] === 'true';

export default defineConfig({
  plugins: [
    tanstackStart(),
    ...(isNetlifyBuild ? [netlify()] : [nitro()]),
    react(),
    tailwindcss(),
    tsconfigPaths(),
  ],
});
