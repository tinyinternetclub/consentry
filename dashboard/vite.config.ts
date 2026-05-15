import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// https://vitejs.dev/config/
export default defineConfig({
  plugins: [react()],
  build: {
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (!id.includes('node_modules')) return;

          if (id.includes('recharts')) {
            return 'charts';
          }

          if (
            id.includes('@radix-ui/react-dropdown-menu') ||
            id.includes('@floating-ui/react')
          ) {
            return 'ui-vendor';
          }

          if (id.includes('react-router-dom')) {
            return 'router';
          }

          if (
            id.includes('/react/') ||
            id.includes('/react-dom/')
          ) {
            return 'react-vendor';
          }
        },
      },
    },
  },
  server: {
    proxy: {
      '/api': 'http://localhost:9100',
    },
  },
});
