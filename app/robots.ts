import type { MetadataRoute } from "next";

// Asks well-behaved crawlers to stay away. It does not stop a bot that ignores it; real access control is task 7.
export default function robots(): MetadataRoute.Robots {
  return { rules: { userAgent: "*", disallow: "/" } };
}
