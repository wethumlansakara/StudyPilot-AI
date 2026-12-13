import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
  ],
  server: {
    // Listen on the LAN too, so the dev server is reachable from
    // a phone/tablet on the same WiFi network, not just this PC.
    host: true,
  },
});