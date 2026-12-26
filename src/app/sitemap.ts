import type { MetadataRoute } from "next";

export default function sitemap(): MetadataRoute.Sitemap {
  const baseUrl = (
    process.env.NEXT_PUBLIC_APP_URL || "https://docchaser-4ga49d.amplify.app"
  ).replace(/\/+$/, "");
  const lastModified = new Date("2026-12-26");

  const paths = [
    "",
    "/guides",
    "/guides/what-is-docchaser",
    "/guides/how-to-use",
    "/guides/security-and-dpdp",
    "/privacy",
    "/terms",
    "/security",
  ];

  return paths.map((p) => ({
    url: `${baseUrl}${p}`,
    lastModified,
    changeFrequency: p === "" ? "weekly" : "monthly",
    priority: p === "" ? 1.0 : p.startsWith("/guides") ? 0.8 : 0.5,
  }));
}
