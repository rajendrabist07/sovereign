import { isIP } from "node:net";
import { SafeFetchError } from "./host";
import { isPublicIp } from "./ip";

const PRIVATE = "Private or local addresses are not allowed";

/**
 * First-line check on a URL a workflow step may call: https only, no
 * credentials, and nothing that names a local machine or a private, loopback
 * or reserved address. It does not look the name up: connecting through
 * createSafeLookup is what refuses a public name that points at a private
 * address. Every failure is a SafeFetchError, so its message is safe to show.
 */
export function assertPublicHttpsUrl(raw: string): URL {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    throw new SafeFetchError("That is not a valid URL");
  }
  if (url.protocol !== "https:") throw new SafeFetchError("Only https:// URLs are allowed");
  if (url.username || url.password) throw new SafeFetchError("URLs with credentials are not allowed");

  // The URL parser has already turned 2130706433 or 0x7f.1 into 127.0.0.1.
  // "localhost." and "localhost" are the same name, so the trailing dot goes.
  const host = url.hostname.toLowerCase().replace(/\.$/, "");
  const literal = host.startsWith("[") && host.endsWith("]") ? host.slice(1, -1) : host;

  if (isIP(literal) !== 0) {
    if (!isPublicIp(literal)) throw new SafeFetchError(PRIVATE);
    return url;
  }
  if (
    host === "localhost" ||
    host.endsWith(".localhost") ||
    host.endsWith(".local") ||
    host.endsWith(".internal")
  ) {
    throw new SafeFetchError(PRIVATE);
  }
  return url;
}
