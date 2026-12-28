// The build of the screen tests, which never reads .env, and one more script that
// signs in.
import { defineConfig, mergeConfig } from "vite";
import testConfig from "../screens/vite.config.js";

const signIn = {
  name: "sign-in-as-sample-user",
  transformIndexHtml: {
    order: "pre",
    handler: () => [
      {
        tag: "script",
        attrs: { type: "module", src: "/tests/try/signIn.browser.js" },
        injectTo: "body",
      },
    ],
  },
};

export default mergeConfig(
  testConfig,
  defineConfig({
    plugins: [signIn],
    build: { target: "esnext" }, // for `await` outside a function
    preview: { open: true },
  }),
);
