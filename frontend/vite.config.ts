import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    proxy: { "/api": process.env.API_ORIGIN ?? "http://127.0.0.1:8000" },
    // Lets scripts/style-parity.js fetch ../design/*.dc.html through /@fs/ in dev.
    fs: { allow: [".", "../design"] },
  },
});
