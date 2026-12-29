// Stands in for Brevo in the tests: a small server on this computer that answers the
// five questions the function asks. No email is ever sent.
import { createServer } from "node:http";
import process from "node:process";

export const FAKE_KEY = "fake-key-for-tests";

export async function startFakeBrevo() {
  const fake = {
    accepted: [], // the emails Brevo would deliver
    asked: [], // every request, such as "POST /smtp/email"
    problems: [], // requests that the real Brevo would not understand
    blocked: new Map(), // address -> reason
    // Set by a test: given "POST /smtp/email" and so on, says what happens instead.
    //   a number          answers with that status
    //   "silent"          never answers
    //   "lost"            does it, but the answer gets lost
    //   undefined         works
    instead: () => undefined,
    onEmail: async () => {}, // runs while the function waits for the answer
    reset() {
      Object.assign(fake, { accepted: [], asked: [], problems: [], blocked: new Map() });
      Object.assign(fake, { instead: () => undefined, onEmail: async () => {} });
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

  const server = createServer(async (request, response) => {
    let text = "";
    for await (const part of request) text += part;
    const url = new URL(request.url, "http://127.0.0.1");
    const name = `${request.method} ${url.pathname}`;
    fake.asked.push(name);
    if (request.headers["api-key"] !== FAKE_KEY) fake.problems.push(`${name}: wrong key`);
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
  process.env.BREVO_API_KEY = FAKE_KEY;

  fake.close = () => {
    server.closeAllConnections();
    return new Promise((resolve) => server.close(resolve));
  };
  return fake;
}
