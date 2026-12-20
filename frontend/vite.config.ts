/// <reference types="vitest/config" />
import { defineConfig } from "vite";

export default defineConfig({
  // Fixed port: the backend only accepts requests from here (CORS), so fail instead of drifting to another port.
  server: { port: 5180, strictPort: true },
  test: { environment: "node" },
});
