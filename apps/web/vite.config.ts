import { defineConfig } from "vite";
import react from "@vitejs/plugin-react-swc";
import path from "path";

// https://vitejs.dev/config/
export default defineConfig({
  server: {
    host: "::",
    port: 8080,
  },
  plugins: [react()],
  // The entry chunk carries viem (wallet + SIWE signing), needed from the first page; routes are
  // split in App.tsx.
  // Fonts are never inlined as data: URLs: the CSP has no font-src, so default-src 'self' blocks
  // them (Vite inlines files under 4 KB, such as one of JetBrains Mono's subsets).
  build: {
    chunkSizeWarningLimit: 800,
    assetsInlineLimit: (file) => (/\.(woff2?|ttf|otf)$/.test(file) ? false : undefined),
  },
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
  },
});
