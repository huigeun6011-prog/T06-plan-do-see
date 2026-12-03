// next dev would otherwise append its own instructions to AGENTS.md; this repo keeps AGENTS.md as the single source of truth.
// The dev badge at the bottom-left is hidden on purpose.
// The pages read these files at runtime; tell the build to ship them with the serverless functions.
export default {
  agentRules: false,
  async headers() {
    // Every response, including /export and the Server Action endpoint, tells crawlers not to index it.
    return [{ source: "/:path*", headers: [{ key: "X-Robots-Tag", value: "noindex, nofollow" }] }];
  },
  devIndicators: false,
  outputFileTracingIncludes: {
    "/": ["./data/boss-catalog.csv", "./public/maple/boss-icons/index.csv", "./data/doping-items.csv", "./data/job-aliases.csv"],
    "/register": ["./data/boss-catalog.csv"],
    "/retro": ["./public/maple/boss-icons/index.csv"],
  },
};
