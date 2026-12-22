import type { ApiLogger } from "./observability";

export interface ClosableServer {
  close: (cb: (err?: Error) => void) => void;
  closeIdleConnections?: () => void;
}

export interface GracefulShutdownOptions {
  servers: ClosableServer[];
  onBeforeClose?: () => void | Promise<void>;
  logger?: ApiLogger;
  timeoutMs?: number;
  onExit?: (code: number) => void;
}

function closeSingleServer(server: ClosableServer): Promise<void> {
  return new Promise((resolve, reject) => {
    server.closeIdleConnections?.();
    server.close((err) => {
      if (err) {
        reject(err);
        return;
      }
      resolve();
    });
  });
}

/**
 * Creates an idempotent graceful-shutdown handler that closes HTTP/HTTPS servers within a timeout.
 */
export function createGracefulShutdownHandler(options: GracefulShutdownOptions) {
  const timeoutMs = options.timeoutMs ?? 10_000;
  const onExit = options.onExit ?? ((code: number) => process.exit(code));
  const log = options.logger ?? ((msg: string) => console.log(`[shutdown] ${msg}`));
  let activeShutdown: Promise<void> | null = null;

  return (signal: string): Promise<void> => {
    if (activeShutdown) {
      return activeShutdown;
    }

    activeShutdown = (async () => {
      log(`received ${signal}, closing servers...`, "shutdown");
      let exited = false;
      const finishExit = (code: number) => {
        if (exited) return;
        exited = true;
        onExit(code);
      };

      let timer: NodeJS.Timeout | undefined;
      try {
        await options.onBeforeClose?.();
        await Promise.race([
          Promise.all(options.servers.map((srv) => closeSingleServer(srv))),
          new Promise<never>((_resolve, reject) => {
            timer = setTimeout(() => {
              log(`shutdown timed out after ${timeoutMs}ms`, "shutdown");
              reject(new Error("SHUTDOWN_TIMEOUT"));
            }, timeoutMs);
            timer.unref?.();
          }),
        ]);
        log("servers closed cleanly", "shutdown");
        finishExit(0);
      } catch (err) {
        if (!(err instanceof Error && err.message === "SHUTDOWN_TIMEOUT")) {
          log(
            `shutdown error: ${err instanceof Error ? err.message : String(err)}`,
            "shutdown"
          );
        }
        finishExit(1);
      } finally {
        if (timer) clearTimeout(timer);
      }
    })();

    return activeShutdown;
  };
}

/**
 * Registers SIGTERM and SIGINT listeners for graceful server shutdown and returns an unregister function.
 */
export function registerProcessShutdownHooks(options: GracefulShutdownOptions): () => void {
  const shutdown = createGracefulShutdownHandler(options);
  const onSigTerm = () => {
    void shutdown("SIGTERM");
  };
  const onSigInt = () => {
    void shutdown("SIGINT");
  };

  process.on("SIGTERM", onSigTerm);
  process.on("SIGINT", onSigInt);

  return () => {
    process.off("SIGTERM", onSigTerm);
    process.off("SIGINT", onSigInt);
  };
}
