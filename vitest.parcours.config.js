// Parcours de bout en bout de tous les écrans, par profil (long : ≈ 4 min). npm run test:parcours
import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
export default defineConfig({ plugins: [react()], test: { include: ['src/test/parcours/**/*.lent.test.jsx'], pool: 'forks', poolOptions: { forks: { singleFork: true } }, testTimeout: 600000, hookTimeout: 120000 } });
