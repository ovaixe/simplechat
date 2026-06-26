import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// Proxy API + websocket to the FastAPI backend during development so the
// frontend can use same-origin relative URLs (no CORS juggling in app code).
export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    proxy: {
      "/api": {
        target: "http://localhost:8000",
        changeOrigin: true,
      },
      "/ws": {
        target: "ws://localhost:8000",
        ws: true,
        changeOrigin: true,
      },
    },
  },
});
