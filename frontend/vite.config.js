import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
  ],
  build: {
    rolldownOptions: {
      output: {
        // The 3D stack is only fetched by pages with a 3D scene. Split up, it
        // downloads in parallel and stays cached when our own code changes.
        codeSplitting: {
          groups: [
            { name: "three-core", test: /node_modules[\\/]three[\\/]build[\\/]three\.core/ },
            { name: "three-renderer", test: /node_modules[\\/]three[\\/]build[\\/]three\.module/ },
          ],
        },
      },
    },
  },
  server: {
    // Listen on the LAN too, so the dev server is reachable from
    // a phone/tablet on the same WiFi network, not just this PC.
    host: true,
  },
});