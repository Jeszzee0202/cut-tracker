import path from "node:path";
import { fileURLToPath } from "node:url";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

const root = path.dirname(fileURLToPath(import.meta.url));

const FRESH_SWAPS = {
  "presets.js": "starter-presets.js",
  "sources.js": "sources-fresh.js",
  "product-defaults.js": "fresh-defaults.js",
  "seed.js": "empty-seed.js",
  "sugarwod.json": "empty-seed.js",
  "JesseOnboarding.jsx": "jesse-onboarding-stub.jsx",
  "fresh-flag.js": "fresh-flag-on.js",
  "jesse-athlete.js": "empty-athlete.js",
};

function freshModules() {
  return {
    name: "fresh-modules",
    enforce: "pre",
    resolveId(source, importer) {
      if (!importer || source.startsWith("\0")) return null;
      const resolved = path.normalize(path.resolve(path.dirname(importer), source.split("?")[0]));
      if (!resolved.includes(`${path.sep}src${path.sep}`)) return null;
      const file = path.basename(resolved);
      const replacement = FRESH_SWAPS[file];
      if (!replacement) return null;
      if (file === replacement || file === "fresh-flag-on.js") return null;
      return path.join(path.dirname(resolved), replacement);
    },
  };
}

function freshHtml() {
  return {
    name: "fresh-html",
    transformIndexHtml(html) {
      return html
        .replaceAll("Cut Tracker", "Macro Tracker")
        .replace(
          "Macro Tracker keeps Jesse's macros, weigh-ins, health, and workouts on his phone.",
          "Macro Tracker keeps your macros, weigh-ins, health, and workouts on this phone.",
        );
    },
  };
}

export default defineConfig(({ mode }) => {
  const fresh = mode === "fresh";
  return {
    base: "./",
    plugins: [fresh ? freshModules() : null, react(), fresh ? freshHtml() : null].filter(Boolean),
    server: { host: "0.0.0.0", port: 5173 },
    preview: { host: "0.0.0.0", port: 4173 },
  };
});
