import type { ClientRequest, IncomingMessage } from "node:http";
import { request as httpsRequest, type RequestOptions } from "node:https";
import type { LookupFunction } from "node:net";
import { cleanHost, SafeFetchError } from "./host";
import { assertPublicHttpsUrl } from "./public-url";
import { createSafeLookup, type Resolver } from "./safe-fetch";

export type Transport = (options: RequestOptions, callback: (response: IncomingMessage) => void) => ClientRequest;

export type SafeRequestResult = {
  status: number;
  body: string;
  truncated: boolean;
};

const DEFAULT_MAX_BYTES = 4096;
const DEFAULT_TIMEOUT_MS = 10_000;

function toSafeError(error: unknown): Error {
  if (error instanceof SafeFetchError) return error;
  const details = error as { cause?: unknown; code?: string; name?: string } | null;
  if (details?.cause instanceof SafeFetchError) return details.cause;
  if (details?.name === "AbortError" || details?.name === "TimeoutError" || details?.code === "ABORT_ERR") {
    return new SafeFetchError("The request timed out", { retryable: true });
  }
  if (details?.code === "ENOTFOUND" || details?.code === "EAI_AGAIN") {
    return new SafeFetchError("That host could not be found", { retryable: true });
  }
  return new SafeFetchError("The request failed", { retryable: true });
}

/**
 * One request for a workflow step to an address given by a workflow author.
 * The URL is checked first (https, no credentials, no private literal), then
 * the socket connects through a lookup that refuses private answers, so the
 * address that was checked is the address that is used. Redirects are never
 * followed, the answer is capped, and every failure is a SafeFetchError whose
 * message is safe to show: it never carries an address, a port or a body.
 */
export function safeRequest(options: {
  url: string;
  method: string;
  headers?: Record<string, string>;
  body?: string;
  maxBytes?: number;
  timeoutMs?: number;
  /** For tests: a lookup or a name resolver, and a transport, that avoid the network. */
  lookup?: LookupFunction;
  resolver?: Resolver;
  transport?: Transport;
}): Promise<SafeRequestResult> {
  return new Promise((resolve, reject) => {
    let url: URL;
    try {
      url = assertPublicHttpsUrl(options.url);
    } catch (error) {
      reject(error);
      return;
    }

    const maxBytes = options.maxBytes ?? DEFAULT_MAX_BYTES;
    const transport = options.transport ?? httpsRequest;
    const payload = options.body === undefined ? undefined : Buffer.from(options.body, "utf8");
    let settled = false;
    const succeed = (result: SafeRequestResult) => {
      if (settled) return;
      settled = true;
      resolve(result);
    };
    const fail = (error: unknown) => {
      if (settled) return;
      settled = true;
      reject(toSafeError(error));
    };

    const request = transport(
      {
        protocol: "https:",
        hostname: cleanHost(url.hostname),
        port: url.port ? Number(url.port) : 443,
        path: `${url.pathname}${url.search}`,
        method: options.method,
        headers: {
          ...options.headers,
          ...(payload ? { "Content-Length": String(payload.byteLength) } : {})
        },
        lookup: options.lookup ?? createSafeLookup(options.resolver),
        agent: false,
        signal: AbortSignal.timeout(options.timeoutMs ?? DEFAULT_TIMEOUT_MS)
      },
      (response) => {
        const status = response.statusCode ?? 0;
        const chunks: Buffer[] = [];
        let size = 0;
        let truncated = false;
        const finish = () => succeed({ status, body: Buffer.concat(chunks).toString("utf8"), truncated });

        if (status >= 300 && status < 400) {
          response.destroy();
          succeed({ status, body: "", truncated: false });
          return;
        }
        response.on("data", (chunk: Buffer) => {
          if (truncated) return;
          const room = maxBytes - size;
          if (chunk.length > room) {
            chunks.push(chunk.subarray(0, room));
            size = maxBytes;
            truncated = true;
            response.destroy();
            finish();
            return;
          }
          chunks.push(chunk);
          size += chunk.length;
        });
        response.on("end", finish);
        response.on("error", fail);
      }
    );
    request.on("error", fail);
    request.end(payload);
  });
}
