import { createServer } from "node:net";

export interface VncPortAllocation {
  displayNumber: number;
  vncPort: number;
  wsPort: number;
  novncPort: number;
}

export async function isPortFree(port: number, host = "127.0.0.1"): Promise<boolean> {
  return new Promise((resolve) => {
    const server = createServer();

    server.once("error", () => {
      resolve(false);
    });

    server.once("listening", () => {
      server.close(() => resolve(true));
    });

    server.listen(port, host);
  });
}

export async function allocateVncPorts(
  baseDisplay: number,
  maxSearch = 500,
): Promise<VncPortAllocation> {
  for (let display = baseDisplay; display < baseDisplay + maxSearch; display += 1) {
    const candidate: VncPortAllocation = {
      displayNumber: display,
      vncPort: 5900 + display,
      wsPort: 6080 + display,
      novncPort: 6081 + display,
    };

    const [vncFree, wsFree, novncFree] = await Promise.all([
      isPortFree(candidate.vncPort),
      isPortFree(candidate.wsPort),
      isPortFree(candidate.novncPort),
    ]);

    if (vncFree && wsFree && novncFree) {
      return candidate;
    }
  }

  throw new Error(
    `Unable to allocate VNC ports starting at display ${baseDisplay} within ${maxSearch} attempts.`,
  );
}
