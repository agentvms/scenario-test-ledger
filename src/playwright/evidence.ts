import { readdirSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import type { Database } from "bun:sqlite";

interface EvidenceScanInput {
  testRunId: number;
  ledgerDir: string;
  outputDir: string;
}

function walkFiles(baseDir: string): string[] {
  const stack = [baseDir];
  const output: string[] = [];

  while (stack.length > 0) {
    const current = stack.pop()!;
    let entries: ReturnType<typeof readdirSync>;

    try {
      entries = readdirSync(current);
    } catch {
      continue;
    }

    for (const entry of entries) {
      const fullPath = join(current, entry);
      let stats: ReturnType<typeof statSync>;
      try {
        stats = statSync(fullPath);
      } catch {
        continue;
      }

      if (stats.isDirectory()) {
        stack.push(fullPath);
      } else if (stats.isFile()) {
        output.push(fullPath);
      }
    }
  }

  return output;
}

function detectEvidenceType(filePath: string): "screenshot" | "video" | null {
  const lower = filePath.toLowerCase();
  if (lower.endsWith(".png") || lower.endsWith(".jpg") || lower.endsWith(".jpeg")) {
    return "screenshot";
  }

  if (lower.endsWith(".webm") || lower.endsWith(".mp4")) {
    return "video";
  }

  return null;
}

export function registerEvidenceForRun(db: Database, input: EvidenceScanInput): number {
  const files = walkFiles(input.outputDir);
  if (files.length === 0) {
    return 0;
  }

  const insert = db.query(
    `INSERT INTO evidence
      (test_run_id, type, file_path, step_name, size_bytes, captured_at)
     VALUES (?, ?, ?, ?, ?, unixepoch())`,
  );

  let inserted = 0;
  for (const file of files) {
    const type = detectEvidenceType(file);
    if (!type) {
      continue;
    }

    const stats = statSync(file);
    const rel = relative(input.ledgerDir, file);
    insert.run(input.testRunId, type, rel, null, stats.size);
    inserted += 1;
  }

  return inserted;
}
