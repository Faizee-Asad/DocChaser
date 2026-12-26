import type { MetadataRoute } from "next";

export default function robots(): MetadataRoute.Robots {
  const baseUrl = (
    process.env.NEXT_PUBLIC_APP_URL || "https://docchaser-4ga49d.amplify.app"
  ).replace(/\/+$/, "");

  return {
    rules: {
      userAgent: "*",
      allow: ["/", "/guides", "/privacy", "/terms", "/security", "/login", "/signup"],
      disallow: [
        "/api/",
        "/dashboard",
        "/clients",
        "/templates",
        "/settings",
        "/requests/",
        "/onboarding",
        "/u/",
        "/invite/",
        "/forgot-password",
        "/reset-password",
      ],
    },
    sitemap: `${baseUrl}/sitemap.xml`,
  };
}
