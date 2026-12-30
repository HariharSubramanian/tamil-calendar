// The build of the screen tests, which never reads .env, one more script that signs in,
// and a stand-in for the function getMyKey.
import { defineConfig, mergeConfig } from "vite";
import testConfig from "../screens/vite.config.js";
import { answerWithKey } from "../support/wishKeys.js";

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

// Answers getMyKey on this computer, with a made-up key and hiding switched on. There are
// no functions in "npm run try".
const wishKey = {
  name: "wish-key",
  configurePreviewServer(server) {
    server.middlewares.use((request, response, next) => {
      if (!request.url.endsWith("/asia-south1/getMyKey")) return next();
      const { status, body } = answerWithKey(request.headers.authorization, true);
      response.writeHead(status, { "Content-Type": "application/json" });
      response.end(JSON.stringify(body));
    });
  },
};

export default mergeConfig(
  testConfig,
  defineConfig({
    plugins: [signIn, wishKey],
    build: { target: "esnext" }, // for `await` outside a function
    preview: { open: true },
  }),
);
