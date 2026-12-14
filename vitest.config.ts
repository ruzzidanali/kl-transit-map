import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";
import path from "node:path";

// Vercel builds run with NODE_ENV=production, which loads React's production build (no act()).
(process.env as Record<string, string>).NODE_ENV = "test";

export default defineConfig({
  plugins: [react()],
  resolve: { alias: { "@": path.resolve(__dirname, "src") } },
  test: {
    testTimeout: 30_000,
    environment: "node",
    include: ["tests/**/*.test.{ts,tsx}"],
  },
});
