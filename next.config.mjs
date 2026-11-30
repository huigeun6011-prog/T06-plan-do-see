// next dev would otherwise append its own instructions to AGENTS.md; this repo keeps AGENTS.md as the single source of truth.
// The dev badge at the bottom-left is hidden on purpose.
// The pages read these files at runtime; tell the build to ship them with the serverless functions.
export default {
  agentRules: false,
  devIndicators: false,
  outputFileTracingIncludes: {
    "/": ["./data/boss-catalog.csv", "./public/maple/boss-icons/index.csv"],
    "/register": ["./data/boss-catalog.csv"],
  },
};
