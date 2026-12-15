import { defineConfig } from "vite";
export default defineConfig({
  base: "./",
  build: {
    modulePreload: { polyfill: false },
    rollupOptions: {
      input: {
        popup: "popup.html",
        panel: "panel.html",
        opportunities: "opportunities.html",
        review: "review.html",
        worker: "src/worker.ts",
        "board-page": "src/board-page.ts",
        "discover-page": "src/discover-page.ts",
      },
      output: {
        entryFileNames: (chunk) =>
          ["worker", "discover-page", "board-page"].includes(chunk.name)
            ? "[name].js"
            : "assets/[name]-[hash].js",
      },
    },
  },
});
