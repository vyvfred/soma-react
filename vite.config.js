import { defineConfig } from 'vite';
import { configDefaults } from 'vitest/config';
import react from '@vitejs/plugin-react';

// base '/soma-react/' pour le build (GitHub Pages, dépôt vyvfred/soma-react) ;
// racine '/' en développement local (npm run dev).
// ⚠️ Si tu renommes le dépôt, change '/soma-react/' pour '/<nom-du-depot>/'.
export default defineConfig(({ command }) => ({
  // BASE_PATH permet un autre hébergement (Netlify : '/').
  base: command === 'build' ? (process.env.BASE_PATH || '/soma-react/') : '/',
  plugins: [react()],
  build: {
    outDir: 'dist',
    sourcemap: true
  },
  // Le parcours de tous les écrans (long) se lance à part : npm run test:parcours
  test: { exclude: [...configDefaults.exclude, 'src/test/parcours/**'] }
}));
