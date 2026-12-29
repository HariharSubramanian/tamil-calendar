// Stands in for Brevo in the tests: a small server on this computer that answers the
// six questions the function asks. No email is ever sent.
import { createServer } from "node:http";
import process from "node:process";
import { isDeepStrictEqual } from "node:util";

// With characters that have a meaning in a form, so they must be sent encoded.
export const FAKE_ID = "fake-id-for-tests";
export const FAKE_SECRET = "fake+secret&for=tests %41/é";
export const FAKE_PASS = "fake-pass-for-tests"; // and a number
const FOR_A_PASS = "POST /realms/partner/oauth/token";

export async function startFakeBrevo() {
  const fake = {
    accepted: [], // the emails Brevo would deliver
    asked: [], // every request, such as "POST /smtp/email"
    problems: [], // requests that the real Brevo would not understand
    blocked: new Map(), // address -> reason
    passes: new Map(), // each one that was given -> when it ends
    scopes: [], // what each one was asked for
    // Set by a test: given "POST /smtp/email" and so on, says what happens instead.
    //   a number          answers with that status
    //   "silent"          never answers
    //   "lost"            does it, but the answer gets lost
    //   undefined         works
    instead: () => undefined,
    // The same for a pass: a status, "silent", "lost", "redirect", or the text of an
    // answer with status 200.
    insteadOfPass: undefined,
    onEmail: async () => {}, // runs while the function waits for the answer
    reset() {
      Object.assign(fake, { accepted: [], asked: [], problems: [], blocked: new Map() });
      Object.assign(fake, { instead: () => undefined, onEmail: async () => {} });
      Object.assign(fake, { passes: new Map(), scopes: [], insteadOfPass: undefined });
    },
  };

  function work(method, url, body) {
    const { pathname, searchParams } = url;
    if (method === "GET" && pathname === "/smtp/blockedContacts") {
      const [limit, offset] = ["limit", "offset"].map((n) => Number(searchParams.get(n)));
      if (!(limit <= 100)) return [400];
      const all = [...fake.blocked].map(([email, code]) => ({ email, reason: { code } }));
      return [200, { count: all.length, contacts: all.slice(offset, offset + limit) }];
    }
    if (method === "DELETE" && pathname.startsWith("/smtp/blockedContacts/")) {
      const address = decodeURIComponent(pathname.split("/").at(-1));
      return [fake.blocked.delete(address) ? 204 : 404];
    }
    if (method === "GET" && pathname === "/smtp/statistics/events") {
      const tags = JSON.parse(searchParams.get("tags"));
      const events = fake.accepted.filter((e) => e.tags.some((t) => tags.includes(t)));
      return [200, events.length ? { events: events.map(() => ({ event: "requests" })) } : {}];
    }
    if (method === "POST" && pathname === "/smtp/email") {
      fake.accepted.push(body);
      return [201, { messageId: "<fake>" }];
    }
    fake.problems.push(`${method} ${pathname}`);
    return [404];
  }

  function givePass(request, response, text) {
    const form = new URLSearchParams(text);
    const { scope, ...rest } = Object.fromEntries(form);
    const expected = {
      grant_type: "client_credentials",
      client_id: FAKE_ID,
      client_secret: FAKE_SECRET,
    };
    const type = request.headers["content-type"];
    if (!isDeepStrictEqual(rest, expected)) fake.problems.push("pass: wrong ID or secret");
    if (type !== "application/x-www-form-urlencoded") fake.problems.push("pass: wrong type");
    fake.scopes.push(scope);

    const instead = fake.insteadOfPass;
    if (instead === "silent") return;
    if (instead === "lost") {
      request.socket.destroy();
    } else if (instead === "redirect") {
      response.writeHead(307, { location: "/elsewhere" }).end();
    } else if (typeof instead === "number") {
      // Even the text of an error could have the secret in it.
      response.writeHead(instead).end(JSON.stringify({ error: "fake", message: text }));
    } else if (typeof instead === "string") {
      response.writeHead(200).end(instead);
    } else {
      const access_token = `${FAKE_PASS}-${fake.passes.size + 1}`;
      // A little less than an hour, so one kept from the run before is refused.
      fake.passes.set(access_token, Date.now() + 3_590_000);
      response
        .writeHead(200)
        .end(JSON.stringify({ access_token, expires_in: 3590, token_type: "Bearer" }));
    }
  }

  const server = createServer(async (request, response) => {
    let text = "";
    for await (const part of request) text += part;
    const url = new URL(request.url, "http://127.0.0.1");
    const hasOldKey = "api-key" in request.headers;
    if (hasOldKey) fake.problems.push("an api-key header");
    if (!hasOldKey && `${request.method} ${url.pathname}` === FOR_A_PASS) {
      fake.asked.push(FOR_A_PASS);
      givePass(request, response, text);
      return;
    }
    const isApi = url.pathname.startsWith("/v3/");
    if (isApi) url.pathname = url.pathname.slice("/v3".length);
    const name = `${request.method} ${url.pathname}`;
    fake.asked.push(name);
    const pass = request.headers.authorization?.replace(/^Bearer /, "");
    const isRight = Date.now() < fake.passes.get(pass);
    if (hasOldKey || !isApi || !isRight) {
      fake.problems.push(`${name}: refused`);
      response.writeHead(401).end();
      return;
    }
    if (name === "POST /smtp/email") await fake.onEmail();

    const instead = fake.instead(name);
    if (instead === "silent") return;
    if (typeof instead === "number") {
      response.writeHead(instead).end(JSON.stringify({ code: "fake", message: text }));
      return;
    }
    const [status, answer] = work(request.method, url, text && JSON.parse(text));
    if (instead === "lost") {
      request.socket.destroy();
      return;
    }
    response.writeHead(status).end(answer && JSON.stringify(answer));
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  process.env.FAKE_BREVO = `http://127.0.0.1:${server.address().port}`;
  process.env.BREVO_CLIENT_ID = `${FAKE_ID}\n`; // as saved from a file
  process.env.BREVO_CLIENT_SECRET = ` ${FAKE_SECRET}\r\n`;

  fake.close = () => {
    server.closeAllConnections();
    return new Promise((resolve) => server.close(resolve));
  };
  return fake;
}
