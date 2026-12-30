import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import tailwind from '@tailwindcss/vite';

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, '.', '');
  return {
    plugins: [react(), tailwind()],
    server: {
      fs: { deny: ['.env', '.env.*', '*.{crt,pem}', '**/.data/**'] },
      proxy: {
        '/api/tmdb': {
          target: 'https://api.themoviedb.org',
          changeOrigin: true,
          rewrite: (p) => p.replace('/api/tmdb', '/3'),
          headers: { Authorization: `Bearer ${env.TMDB_TOKEN ?? ''}` },
        },
      },
    },
  };
});
