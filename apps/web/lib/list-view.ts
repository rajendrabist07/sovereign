export type ListViewInput = {
  hasData: boolean;
  isError: boolean;
  isFetchNextPageError: boolean;
  errorCode?: string;
};

export type ListView = "pending" | "error" | "ready" | "next-page-error" | "refresh-error";

// These mean the viewer may no longer see the data, so cached rows must go.
const ACCESS_LOST = ["UNAUTHORIZED", "FORBIDDEN"];

export function listView({ hasData, isError, isFetchNextPageError, errorCode }: ListViewInput): ListView {
  if (!isError) return hasData ? "ready" : "pending";
  if (!hasData || ACCESS_LOST.includes(errorCode ?? "")) return "error";
  return isFetchNextPageError ? "next-page-error" : "refresh-error";
}
