export function resolveLedgerOverride(commandLike: unknown): string | undefined {
  const fromArgv = (): string | undefined => {
    const argv = process.argv;
    for (let i = 0; i < argv.length; i += 1) {
      const arg = argv[i];
      if (arg === "--ledger" && argv[i + 1]) {
        return argv[i + 1];
      }

      if (arg.startsWith("--ledger=")) {
        return arg.slice("--ledger=".length);
      }
    }

    return undefined;
  };

  if (!commandLike || typeof commandLike !== "object") {
    return fromArgv();
  }

  const seen = new Set<unknown>();
  let current: any = commandLike;

  while (current && typeof current === "object" && !seen.has(current)) {
    seen.add(current);

    try {
      if (typeof current.optsWithGlobals === "function") {
        const options = current.optsWithGlobals();
        if (options && typeof options.ledger === "string" && options.ledger.length > 0) {
          return options.ledger;
        }
      }

      if (typeof current.opts === "function") {
        const options = current.opts();
        if (options && typeof options.ledger === "string" && options.ledger.length > 0) {
          return options.ledger;
        }
      }
    } catch {
      // ignore option lookup errors and continue climbing parent chain
    }

    current = current.parent;
  }

  return fromArgv();
}
