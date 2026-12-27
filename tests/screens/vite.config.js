// Builds the app for the screen tests: the live settings (vite.config.js) with
// one file swapped, so the pages are the real ones.
import { fileURLToPath } from "node:url";
import { defineConfig, mergeConfig, normalizePath } from "vite";
import liveConfig from "../../vite.config.js";

const path = (file) =>
  normalizePath(fileURLToPath(new URL(file, import.meta.url)));
const LIVE = path("../../src/firebase/config.js");
const TEST = path("./firebaseConfig.browser.js");

const useEmulators = {
  name: "use-emulators",
  enforce: "pre",
  async resolveId(source, importer, options) {
    const found = await this.resolve(source, importer, {
      ...options,
      skipSelf: true,
    });
    return found?.id === LIVE ? TEST : found;
  },
};

export default mergeConfig(
  liveConfig,
  defineConfig({
    root: path("../../"),
    envDir: path("./"), // never reads the real settings in .env
    plugins: [useEmulators],
    build: { outDir: "dist-test", emptyOutDir: true },
    preview: { host: "127.0.0.1", port: 4173, strictPort: true },
  }),
);
