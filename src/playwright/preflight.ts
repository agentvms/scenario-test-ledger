import { existsSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join, resolve } from "node:path";

export type PreflightCheckStatus = "passed" | "failed" | "warning" | "skipped";

export interface PreflightCheck {
  id: string;
  name: string;
  status: PreflightCheckStatus;
  summary: string;
  details?: string;
  fixes: string[];
  hardFail: boolean;
}

export interface PreflightResult {
  passed: boolean;
  hardFail: boolean;
  checks: PreflightCheck[];
  remediation: string[];
  inferredAppUrls: string[];
}

export interface RunPreflightInput {
  cwd?: string;
  testContent?: string;
  urlTimeoutMs?: number;
}

const DEFAULT_URL_TIMEOUT_MS = 2500;

function dedupe(values: string[]): string[] {
  const out: string[] = [];
  const seen = new Set<string>();

  for (const value of values) {
    const normalized = value.trim();
    if (!normalized || seen.has(normalized)) {
      continue;
    }

    seen.add(normalized);
    out.push(normalized);
  }

  return out;
}

function messageFromError(error: unknown): string {
  if (error instanceof Error) {
    return error.message;
  }

  return String(error);
}

function findPackageInNodeModules(startDir: string, packageName: string): string | null {
  let current = resolve(startDir);
  const packagePathParts = packageName.split("/");

  while (true) {
    const candidate = join(current, "node_modules", ...packagePathParts, "package.json");
    if (existsSync(candidate)) {
      return candidate;
    }

    const parent = dirname(current);
    if (parent === current) {
      return null;
    }

    current = parent;
  }
}

function inferLocalAppUrls(testContent: string | undefined): string[] {
  if (!testContent || !testContent.trim()) {
    return [];
  }

  const candidates = testContent.match(/https?:\/\/[^\s"'`<>]+/g) ?? [];
  const cleaned = dedupe(
    candidates.map((candidate) => candidate.replace(/[),.;\]}]+$/, "").trim()).filter(Boolean),
  );

  const urls: string[] = [];
  for (const rawUrl of cleaned) {
    try {
      const parsed = new URL(rawUrl);
      if (
        parsed.hostname === "localhost" ||
        parsed.hostname === "127.0.0.1" ||
        parsed.hostname === "0.0.0.0"
      ) {
        urls.push(parsed.toString());
      }
    } catch {
      // Ignore parse errors for non-URL strings that match loosely.
    }
  }

  return dedupe(urls).slice(0, 3);
}

async function checkUrlReachability(
  url: string,
  timeoutMs: number,
): Promise<{ reachable: boolean; detail: string }> {
  const controller = new AbortController();
  const timeoutHandle = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const response = await fetch(url, {
      method: "HEAD",
      redirect: "follow",
      signal: controller.signal,
    });

    return {
      reachable: true,
      detail: `${url} -> HTTP ${response.status}`,
    };
  } catch (error) {
    return {
      reachable: false,
      detail: `${url} -> ${messageFromError(error)}`,
    };
  } finally {
    clearTimeout(timeoutHandle);
  }
}

export async function runPlaywrightPreflight(input: RunPreflightInput = {}): Promise<PreflightResult> {
  const cwd = input.cwd ?? process.cwd();
  const urlTimeoutMs = Math.max(500, input.urlTimeoutMs ?? DEFAULT_URL_TIMEOUT_MS);
  const checks: PreflightCheck[] = [];

  const playwrightDependencyPath = findPackageInNodeModules(cwd, "@playwright/test");
  const playwrightDependencyResolved = Boolean(playwrightDependencyPath);

  if (playwrightDependencyPath) {
    checks.push({
      id: "playwright-test-dependency",
      name: "@playwright/test dependency",
      status: "passed",
      summary: "@playwright/test was found in repo-local node_modules.",
      details: playwrightDependencyPath,
      fixes: [],
      hardFail: false,
    });
  } else {
    checks.push({
      id: "playwright-test-dependency",
      name: "@playwright/test dependency",
      status: "failed",
      summary: "@playwright/test was not found in local node_modules for this repo.",
      details: `Checked from: ${cwd}`,
      fixes: [
        "bun add -D @playwright/test",
        "npm install -D @playwright/test",
        "pnpm add -D @playwright/test",
      ],
      hardFail: true,
    });
  }

  if (!playwrightDependencyResolved || !playwrightDependencyPath) {
    checks.push({
      id: "chromium-install",
      name: "Chromium browser install",
      status: "failed",
      summary: "Chromium install check skipped because Playwright dependency is missing.",
      details: "Install @playwright/test first, then install Chromium.",
      fixes: ["npx playwright install chromium", "bunx playwright install chromium"],
      hardFail: true,
    });
  } else {
    try {
      const requireFromDependency = createRequire(playwrightDependencyPath);
      const playwright = requireFromDependency("playwright") as {
        chromium?: { executablePath: () => string };
      };

      const executablePath = playwright.chromium?.executablePath?.();
      if (!executablePath) {
        checks.push({
          id: "chromium-install",
          name: "Chromium browser install",
          status: "failed",
          summary: "Playwright Chromium executable path is unavailable.",
          details: "Install Chromium with Playwright browser installer.",
          fixes: ["npx playwright install chromium", "bunx playwright install chromium"],
          hardFail: true,
        });
      } else if (!existsSync(executablePath)) {
        checks.push({
          id: "chromium-install",
          name: "Chromium browser install",
          status: "failed",
          summary: "Chromium executable is missing on disk.",
          details: executablePath,
          fixes: ["npx playwright install chromium", "bunx playwright install chromium"],
          hardFail: true,
        });
      } else {
        checks.push({
          id: "chromium-install",
          name: "Chromium browser install",
          status: "passed",
          summary: "Chromium executable is available.",
          details: executablePath,
          fixes: [],
          hardFail: false,
        });
      }
    } catch (error) {
      checks.push({
        id: "chromium-install",
        name: "Chromium browser install",
        status: "failed",
        summary: "Unable to load Playwright runtime to verify Chromium install.",
        details: messageFromError(error),
        fixes: ["npx playwright install chromium", "bunx playwright install chromium"],
        hardFail: true,
      });
    }
  }

  const inferredAppUrls = inferLocalAppUrls(input.testContent);
  if (inferredAppUrls.length === 0) {
    checks.push({
      id: "inferred-app-url",
      name: "Inferred local app URL reachability",
      status: "skipped",
      summary: "No local app URL (localhost/127.0.0.1/0.0.0.0) inferred from test content.",
      fixes: [],
      hardFail: false,
    });
  } else {
    const reachability = [] as Array<{ reachable: boolean; detail: string }>;
    for (const url of inferredAppUrls) {
      reachability.push(await checkUrlReachability(url, urlTimeoutMs));
    }

    const unreachable = reachability.filter((entry) => !entry.reachable);
    if (unreachable.length > 0) {
      checks.push({
        id: "inferred-app-url",
        name: "Inferred local app URL reachability",
        status: "warning",
        summary: "One or more inferred local app URLs are not reachable.",
        details: reachability.map((entry) => entry.detail).join("\n"),
        fixes: [
          "Start the target app server and retry the run.",
          ...inferredAppUrls.map((url) => `Verify local URL is reachable: ${url}`),
        ],
        hardFail: false,
      });
    } else {
      checks.push({
        id: "inferred-app-url",
        name: "Inferred local app URL reachability",
        status: "passed",
        summary: "All inferred local app URLs responded.",
        details: reachability.map((entry) => entry.detail).join("\n"),
        fixes: [],
        hardFail: false,
      });
    }
  }

  const remediation = dedupe(
    checks
      .filter((check) => check.status === "failed" || check.status === "warning")
      .flatMap((check) => check.fixes),
  );

  const hardFail = checks.some((check) => check.status === "failed" && check.hardFail);
  const passed = checks.every((check) => check.status === "passed" || check.status === "skipped");

  return {
    passed,
    hardFail,
    checks,
    remediation,
    inferredAppUrls,
  };
}

function symbolForStatus(status: PreflightCheckStatus): string {
  if (status === "passed") {
    return "✅";
  }
  if (status === "failed") {
    return "❌";
  }
  if (status === "warning") {
    return "⚠️";
  }
  return "ℹ️";
}

export function formatPreflightForTerminal(
  result: PreflightResult,
  options: { includePassed?: boolean } = {},
): string {
  const includePassed = options.includePassed ?? true;
  const lines: string[] = [];

  lines.push("Preflight checks:");
  for (const check of result.checks) {
    if (!includePassed && check.status === "passed") {
      continue;
    }

    lines.push(`- ${symbolForStatus(check.status)} ${check.name}: ${check.summary}`);
    if (check.details && check.details.trim()) {
      for (const detailLine of check.details.split("\n")) {
        lines.push(`  ${detailLine}`);
      }
    }
  }

  if (result.remediation.length > 0) {
    lines.push("Fix commands / actions:");
    for (const fix of result.remediation) {
      lines.push(`- ${fix}`);
    }
  }

  return lines.join("\n");
}
