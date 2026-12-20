export const SITE_NAME = "Sovereign";
export const SITE_DESCRIPTION =
  "Multi-tenant workflow automation with database-enforced tenant isolation, role-based access, an AI-agent step with approval gates and an append-only audit log.";

export type SiteMetadata = {
  metadataBase: URL;
  title: { default: string; template: string };
  description: string;
  openGraph: { type: "website"; siteName: string; title: string; description: string; url: string };
  twitter: { card: "summary_large_image"; title: string; description: string };
};

export function buildMetadata(siteUrl: string): SiteMetadata {
  return {
    metadataBase: new URL(siteUrl),
    title: { default: SITE_NAME, template: `%s | ${SITE_NAME}` },
    description: SITE_DESCRIPTION,
    openGraph: {
      type: "website",
      siteName: SITE_NAME,
      title: SITE_NAME,
      description: SITE_DESCRIPTION,
      url: siteUrl
    },
    twitter: {
      card: "summary_large_image",
      title: SITE_NAME,
      description: SITE_DESCRIPTION
    }
  };
}
