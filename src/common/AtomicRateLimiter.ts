import { waitForMs } from "./general-helpers";

export class AtomicRateLimiter {
  public readonly minIntervalMs: number;
  private nextAvailableTimestamp: number;

  constructor(maxRequestsPerSecond: number) {
    if (
      !Number.isInteger(maxRequestsPerSecond) ||
      maxRequestsPerSecond <= 0
    ) {
      throw new Error(
        `maxRequestsPerSecond must be a positive integer, received: ${maxRequestsPerSecond}`
      );
    }

    // TODO: Maybe we don't need to offset this to account for transit time?
    this.minIntervalMs = (1000 / maxRequestsPerSecond) + 50;
    this.nextAvailableTimestamp = Date.now() - this.minIntervalMs;
  }

  async waitUntilRequestAvailable(): Promise<void> {
    const waitTimeMs: number = Math.max(0, this.nextAvailableTimestamp - Date.now())
    
    // The wait time is already taken into account. We only need to increment by the interval
    // so the next request knows how long to wait.
    this.nextAvailableTimestamp += this.minIntervalMs;

    if (waitTimeMs > 0) {
      await waitForMs(waitTimeMs);
    }
  }
}

