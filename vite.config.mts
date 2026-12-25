import fs from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { type Plugin, defineConfig } from 'vite';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const require = createRequire(import.meta.url);
const { buildFirefoxManifest } = require('./scripts/firefox-manifest.js') as {
  buildFirefoxManifest: (manifest: Record<string, unknown>) => Record<string, unknown>;
};

function copyExtensionStatic(): Plugin {
  const copyEntries = [
    'manifest.json',
    'icons',
    'src/background',
    'src/content',
    'src/shared',
    'src/assets/fonts'
  ];

  return {
    name: 'copy-extension-static',
    apply: 'build',
    closeBundle() {
      const outDir = path.resolve(__dirname, 'dist');
      for (const rel of copyEntries) {
        const src = path.resolve(__dirname, rel);
        const dest = path.resolve(outDir, rel);
        if (!fs.existsSync(src)) continue;
        const stat = fs.statSync(src);
        if (stat.isDirectory()) {
          fs.cpSync(src, dest, {
            recursive: true,
            filter: (entry) => !entry.endsWith(`${path.sep}ui.css`)
          });
        } else {
          fs.mkdirSync(path.dirname(dest), { recursive: true });
          fs.copyFileSync(src, dest);
        }
      }

      const firefoxDir = path.resolve(__dirname, 'dist-firefox');
      fs.rmSync(firefoxDir, { recursive: true, force: true });
      fs.cpSync(outDir, firefoxDir, { recursive: true });
      const manifestPath = path.resolve(outDir, 'manifest.json');
      const chromiumManifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8')) as Record<
        string,
        unknown
      >;
      const firefoxManifest = buildFirefoxManifest(chromiumManifest);
      fs.writeFileSync(
        path.resolve(firefoxDir, 'manifest.json'),
        `${JSON.stringify(firefoxManifest, null, 2)}\n`,
        'utf8'
      );
    }
  };
}

export default defineConfig({
  base: './',
  plugins: [react(), tailwindcss(), copyExtensionStatic()],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, 'src')
    }
  },
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    sourcemap: false,
    rolldownOptions: {
      input: {
        popup: path.resolve(__dirname, 'src/popup/popup.html'),
        options: path.resolve(__dirname, 'src/options/options.html')
      },
      output: {
        codeSplitting: {
          groups: [
            {
              name: 'react-vendor',
              test: /node_modules[\\/](react|react-dom|scheduler)[\\/]/
            },
            {
              name: 'motion-vendor',
              test: /node_modules[\\/](motion|framer-motion)[\\/]/
            },
            {
              name: 'ui-primitives',
              test: /node_modules[\\/](@base-ui|radix-ui|@radix-ui|cmdk|lucide-react|@floating-ui)[\\/]/
            }
          ]
        }
      }
    }
  }
});
