import { createServer, request as httpRequest, type IncomingMessage, type ServerResponse } from "node:http";
import type { AddressInfo, LookupFunction } from "node:net";
import { SafeFetchError } from "../lib/net/host";
import { createSafeLookup } from "../lib/net/safe-fetch";
import { safeRequest, type Transport } from "../lib/net/safe-request";

// No internet, no database: a request is made against a server on this machine.

let failures = 0;
function check(label: string, ok: boolean) {
  console.log(`${ok ? "PASS" : "FAIL"}  ${label}`);
  if (!ok) failures++;
}

// Test only: points any name at this machine, and speaks plain http.
const toLoopback: LookupFunction = (_host, options, callback) => {
  if (options.all) callback(null, [{ address: "127.0.0.1", family: 4 }]);
  else callback(null, "127.0.0.1", 4);
};
const plainHttp: Transport = (options, callback) => httpRequest({ ...options, protocol: "http:" }, callback);

type Handler = (req: IncomingMessage, res: ServerResponse, body: string) => void;
type Stats = { connections: number; requests: number };

async function withServer<T>(handler: Handler, run: (port: number, stats: Stats) => Promise<T>): Promise<T> {
  const stats: Stats = { connections: 0, requests: 0 };
  const server = createServer((req, res) => {
    stats.requests++;
    const chunks: Buffer[] = [];
    req.on("data", (chunk: Buffer) => chunks.push(chunk));
    req.on("end", () => handler(req, res, Buffer.concat(chunks).toString("utf8")));
  });
  server.on("connection", () => {
    stats.connections++;
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const port = (server.address() as AddressInfo).port;
  try {
    return await run(port, stats);
  } finally {
    server.closeAllConnections();
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
}

async function failure(promise: Promise<unknown>): Promise<Error | null> {
  try {
    await promise;
    return null;
  } catch (error) {
    return error as Error;
  }
}

const echo: Handler = (req, res, body) => {
  res.writeHead(200, { "content-type": "application/json" });
  res.end(JSON.stringify({ method: req.method, url: req.url, headers: req.headers, body }));
};

// The guard stands in front of the connection
await withServer(
  (_req, res) => res.end("hit"),
  async (port, stats) => {
    const refusing = createSafeLookup(async () => [{ address: "127.0.0.1", family: 4 }]);
    const error = await failure(
      safeRequest({ url: `https://rebind.example.test:${port}/`, method: "GET", lookup: refusing })
    );
    check(
      "a name that resolves to a private address is refused",
      error instanceof SafeFetchError && error.message === "That host resolves to a private or reserved address"
    );
    check("and nothing connected to that address", stats.connections === 0);

    const literal = await failure(
      safeRequest({ url: `https://127.0.0.1:${port}/`, method: "GET", lookup: toLoopback, transport: plainHttp })
    );
    check(
      "a private address literal is refused before any connection, even with a permissive lookup",
      literal instanceof SafeFetchError &&
        literal.message === "Private or local addresses are not allowed" &&
        stats.connections === 0
    );
    check(
      "a refusal is not retryable",
      literal instanceof SafeFetchError && literal.retryable === false
    );
  }
);

// The lookup that is used when the caller gives none
await withServer(
  (_req, res) => res.end("hit"),
  async (port, stats) => {
    const error = await failure(
      safeRequest({
        url: `https://rebind.example.test:${port}/`,
        method: "GET",
        resolver: async () => [{ address: "127.0.0.1", family: 4 }],
        transport: plainHttp
      })
    );
    check(
      "with no lookup given, the built-in one refuses a name that resolves to a private address",
      error instanceof SafeFetchError &&
        error.message === "That host resolves to a private or reserved address" &&
        stats.connections === 0
    );
  }
);

// What is sent and what comes back
const BODY = "नमस्ते";
await withServer(echo, async (port) => {
  const result = await safeRequest({
    url: `https://hook.example.test:${port}/a/b?c=1`,
    method: "POST",
    headers: { "X-Test": "yes", "Content-Type": "application/json" },
    body: BODY,
    lookup: toLoopback,
    transport: plainHttp
  });
  const seen = JSON.parse(result.body) as {
    method: string;
    url: string;
    headers: Record<string, string>;
    body: string;
  };
  check("a response comes back with its status, not cut", result.status === 200 && result.truncated === false);
  check("the method, path and query are sent as given", seen.method === "POST" && seen.url === "/a/b?c=1");
  check(
    "the caller's headers are sent",
    seen.headers["x-test"] === "yes" && seen.headers["content-type"] === "application/json"
  );
  check(
    "the body is sent whole, with a content-length counted in bytes",
    seen.body === BODY && seen.headers["content-length"] === String(Buffer.byteLength(BODY))
  );
  check(
    "the host header carries the name and port, not the address",
    seen.headers.host === `hook.example.test:${port}`
  );
});

await withServer(
  (_req, res) => res.end("a".repeat(10_000)),
  async (port) => {
    const capped = await safeRequest({
      url: `https://hook.example.test:${port}/`,
      method: "GET",
      maxBytes: 100,
      lookup: toLoopback,
      transport: plainHttp
    });
    check("a big response is cut at maxBytes and says so", capped.truncated === true && capped.body.length === 100);
  }
);

await withServer(
  (_req, res) => {
    res.writeHead(302, { location: "https://hook.example.test/next" });
    res.end();
  },
  async (port, stats) => {
    const redirected = await safeRequest({
      url: `https://hook.example.test:${port}/`,
      method: "GET",
      lookup: toLoopback,
      transport: plainHttp
    });
    check("a redirect is returned as it is, never followed", redirected.status === 302 && stats.requests === 1);
  }
);

await withServer(
  (_req, res) => {
    res.writeHead(500);
    res.end("oops");
  },
  async (port) => {
    const result = await safeRequest({
      url: `https://hook.example.test:${port}/`,
      method: "GET",
      lookup: toLoopback,
      transport: plainHttp
    });
    check("a 500 comes back as a status, not as an exception", result.status === 500 && result.body === "oops");
  }
);

// Failures read as plain, safe messages
await withServer(
  () => {},
  async (port) => {
    const error = await failure(
      safeRequest({
        url: `https://hook.example.test:${port}/`,
        method: "GET",
        timeoutMs: 150,
        lookup: toLoopback,
        transport: plainHttp
      })
    );
    check(
      "a server that never answers ends in a timeout message",
      error instanceof SafeFetchError && error.message === "The request timed out"
    );
    check("a timeout is retryable", error instanceof SafeFetchError && error.retryable === true);
  }
);

const closedPort = await withServer(
  () => {},
  async (port) => port
);
const refused = await failure(
  safeRequest({
    url: `https://hook.example.test:${closedPort}/`,
    method: "GET",
    lookup: toLoopback,
    transport: plainHttp
  })
);
check(
  "a failed connection gives a plain message without the address or port",
  refused instanceof SafeFetchError &&
    refused.message === "The request failed" &&
    !refused.message.includes("127.0.0.1") &&
    !refused.message.includes(String(closedPort))
);
check("a failed connection is retryable", refused instanceof SafeFetchError && refused.retryable === true);

if (failures > 0) {
  console.log(`${failures} check(s) failed`);
  process.exit(1);
}
console.log("all safe request checks passed");
