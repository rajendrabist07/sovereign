export type RobotsRule = { userAgent: string; allow: string[]; disallow: string[] };
export type RobotsData = { rules: RobotsRule[]; sitemap: string; host: string };
export type SitemapEntry = { url: string };

export const PRIVATE_PATHS: string[] = [
  "/dashboard",
  "/workflows",
  "/runs",
  "/approvals",
  "/audit",
  "/api/"
];

export function buildRobots(siteUrl: string): RobotsData {
  return {
    rules: [{ userAgent: "*", allow: ["/"], disallow: [...PRIVATE_PATHS] }],
    sitemap: `${siteUrl}/sitemap.xml`,
    host: siteUrl
  };
}

export function buildSitemap(siteUrl: string): SitemapEntry[] {
  return [{ url: `${siteUrl}/` }];
}
