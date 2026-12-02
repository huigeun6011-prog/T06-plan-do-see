import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { parseEnv } from "node:util";

const blockedMessage =
  "개발 서버 시작이 차단되었습니다. NEON_BRANCH=dev가 설정된 dev 작업 트리에서 npm run dev를 실행하세요. " +
  "/ Dev server startup blocked. Run npm run dev in the dev worktree with NEON_BRANCH=dev.";

/** @param {Record<string, string | undefined>} env */
export function guardDevEnv({ NEON_BRANCH, DATABASE_URL, DATABASE_URL_UNPOOLED }) {
  if (
    NEON_BRANCH === "dev" ||
    (NEON_BRANCH === undefined && DATABASE_URL === undefined && DATABASE_URL_UNPOOLED === undefined)
  ) {
    return { ok: true };
  }

  return { ok: false, message: blockedMessage };
}

function runGuard() {
  try {
    const result = guardDevEnv(parseEnv(readFileSync(".env.local", "utf8")));
    if (result.ok) return;

    console.error(result.message);
    process.exitCode = 1;
  } catch (error) {
    if (error?.code === "ENOENT") return;

    console.error(blockedMessage);
    process.exitCode = 1;
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  runGuard();
}
