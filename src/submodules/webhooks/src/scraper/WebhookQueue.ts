import { BasicQueue } from "../helpers/BasicQueue";
import { QueueInterface } from "../helpers/QueueInterface";
import { Observable } from "../../../../common/Observable";
import { Future } from "../../../../common/Future";
import { JobResultLike } from "./types";
import { assertThat } from "../../../../common/assert";
import { Stateful, ValidationError } from "../StatePersistenceService";
import { failure, Result, success } from "../../../../common/Result";
import { waitForMs } from "../../../../common/general-helpers";

const PER_URL_DELAY_MS = 1500;

interface WorkerSerializableState {
  queue: JobResultLike[];
  failed: JobResultLike[];
  numFailedInARow: number;
  lastErrorMessage: string | null;
}

interface WebhookQueueState {
  workers: Record<string, WorkerSerializableState>;
}

interface ShutdownNotifierEvent {
  event: "shutdown";
  workerKey: string;
}

interface WorkerState {
  key: string;
  queue: QueueInterface<JobResultLike>;
  failed: JobResultLike[];
  isRunning: boolean;
  numFailedInARow: number;
  lastErrorMessage: string | null;
  shutdownNotifier: Observable<ShutdownNotifierEvent>;
}

export class WebhookQueue implements Stateful<WebhookQueueState> {
  private workers: Map<string, WorkerState> = new Map();
  private isTestingMode: boolean = false; // Add testing mode to prevent auto-processing
  private overriddenWebhookUrlForTesting: string | null = null;
  private shutdownFinishedFuture: Future<void> | null = null;

  // Method to enable/disable testing mode
  setTestingMode(enabled: boolean): void {
    this.isTestingMode = enabled;
    if (!enabled) {
      this.overriddenWebhookUrlForTesting = null;
    }
  }

  getWorkerQueueForTesting(workerKey: string): JobResultLike[] {
    assertThat(
      "Only retrieving internal queue in testing mode.",
      this.isTestingMode
    );
    const worker = this.workers.get(workerKey);
    return worker ? worker.queue.getState() : [];
  }

  setWorkerQueueForTesting(
    workerKey: string,
    jobs: JobResultLike[],
    failedJobs: JobResultLike[] = []
  ): void {
    assertThat(
      "Only setting internal queue in testing mode.",
      this.isTestingMode
    );
    const worker = this.ensureWorker(workerKey);
    worker.queue.setState(jobs);
    worker.failed = failedJobs.slice();
    worker.numFailedInARow = 0;
    worker.lastErrorMessage = null;
  }

  setWebhookUrlForTesting(testUrl: string): void {
    assertThat(
      "Only overriding webhook URL in testing mode.",
      this.isTestingMode
    );
    this.overriddenWebhookUrlForTesting = testUrl;
  }

  enqueue(jobs: JobResultLike[]) {
    if (this.isShuttingDown()) {
      throw new Error("Webhook system is shutting down; cannot enqueue new jobs");
    }

    const jobsByWorker = new Map<string, JobResultLike[]>();

    for (const job of jobs) {
      const resolvedUrl = this.resolveWebhookUrlForKey(job);

      if (!resolvedUrl) {
        console.error(
          `Webhook URL missing for batch ${job.batchId ?? "unknown"}. Skipping job.`
        );
        continue;
      }

      const workerKey = this.calculateWorkerKey(resolvedUrl);
      let jobList: JobResultLike[] | null = jobsByWorker.get(workerKey) || null;
      if (!jobList) {
        jobList = [];
        jobsByWorker.set(workerKey, jobList);
      }

      jobList.push(job);
    }

    for (const [workerKey, workerJobs] of jobsByWorker.entries()) {
      const worker = this.ensureWorker(workerKey);
      worker.queue.enqueue(workerJobs);

      if (!this.isTestingMode && !this.isShuttingDown() && !worker.isRunning) {
        void this.runWorker(worker);
      }
    }
  }

  private resolveWebhookUrl(job: JobResultLike): string | null {
    if (this.overriddenWebhookUrlForTesting) {
      return this.overriddenWebhookUrlForTesting;
    }
    return job.webhookUrl ?? null;
  }

  private ensureWorker(workerKey: string): WorkerState {
    const existingWorker = this.workers.get(workerKey);

    if (existingWorker) {
      return existingWorker;
    }

    const newWorker: WorkerState = {
      key: workerKey,
      queue: new BasicQueue<JobResultLike>(),
      failed: [],
      isRunning: false,
      numFailedInARow: 0,
      lastErrorMessage: null,
      shutdownNotifier: new Observable(),
    };

    this.workers.set(workerKey, newWorker);
    console.log(`Created worker for webhook ${workerKey}`);

    return newWorker;
  }

  private calculateWorkerKey(url: string): string {
    try {
      const urlObj = new URL(url);
      // Normalize by removing trailing slash from pathname
      if (urlObj.pathname.endsWith('/') && urlObj.pathname.length > 1) {
        urlObj.pathname = urlObj.pathname.slice(0, -1);
      }
      return urlObj.toString();
    } catch (error) {
      console.warn(
        `Failed to normalize webhook URL "${url}" (${error}). Using raw URL as worker key.`
      );
      return url;
    }
  }

  private resolveWebhookUrlForKey(job: JobResultLike): string | null {
    if (this.overriddenWebhookUrlForTesting) {
      return this.overriddenWebhookUrlForTesting;
    }
    return job.webhookUrl ?? null;
  }

  private async runWorker(worker: WorkerState): Promise<void> {
    if (worker.isRunning || this.isShuttingDown()) {
      return;
    }

    worker.isRunning = true;

    try {
      while (!this.isShuttingDown()) {
        if (worker.queue.isEmpty() && worker.failed.length > 0) {
          const retryJob = worker.failed.pop();
          if (retryJob) {
            worker.queue.enqueue([retryJob]);
          }
        }

        const job = this.dequeueNextJob(worker);

        if (!job) {
          break;
        }

        const webhookUrl = this.resolveWebhookUrl(job);

        if (!webhookUrl) {
          console.error(
            `Webhook URL missing for batch ${job.batchId ?? "unknown"}. Skipping job.`
          );
          continue;
        }

        try {
          const response = await fetch(webhookUrl, {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
            },
            body: JSON.stringify(job),
          });

          if (response.status >= 200 && response.status < 300) {
            const jobTitleForLogs: string =
              "title" in job && typeof job.title === "string"
                ? job.title
                : "job data";

            console.log(
              `Worker ${worker.key}: sent ${jobTitleForLogs} for batch ${
                job.batchId ?? "unknown"
              }. waiting ${PER_URL_DELAY_MS}ms`
            );

            worker.numFailedInARow = 0;
            worker.lastErrorMessage = null;

            if (worker.failed.length > 0) {
              worker.queue.enqueue(worker.failed);
              worker.failed = [];
            }
          } else {
            ++worker.numFailedInARow;

            let data: unknown = null;

            try {
              data = await response.json();
            }
            catch (jsonError) {
              data = {
                message: "non-JSON response received from the webhook response.",
                statusText: response.statusText,
              };
            }

            worker.failed.push(job);

            worker.lastErrorMessage = `Worker ${worker.key}: failed to send batch ${
              job.batchId ?? "unknown"
            } to ${webhookUrl}: ${JSON.stringify(data)}`;
            console.error(worker.lastErrorMessage);
          }
        }
        catch (error) {
          ++worker.numFailedInARow;
          worker.failed.push(job);

          worker.lastErrorMessage = `Worker ${worker.key}: network error sending batch ${
            job.batchId ?? "unknown"
          } to ${webhookUrl}: ${error}`;
          console.error(worker.lastErrorMessage);
        }

        await waitForMs(PER_URL_DELAY_MS);
      }
    } catch (error) {
      console.error(`Error processing worker ${worker.key}:`, error);
    } finally {
      worker.isRunning = false;

      if (this.isShuttingDown()) {
        worker.shutdownNotifier.publish({
          event: "shutdown",
          workerKey: worker.key,
        });
      }

      if (worker.queue.isEmpty() && worker.failed.length === 0) {
        this.workers.delete(worker.key);
      }
    }
  }

  private dequeueNextJob(worker: WorkerState): JobResultLike | null {
    const job: JobResultLike | null = worker.queue.dequeue();
    if (job) {
      return job;
    }

    if (worker.failed.length > 0) {
      return worker.failed.pop()!;
    }

    return null;
  }

  public validateIncoming(
    data: unknown
  ): Result<WebhookQueueState, ValidationError> {
    if (typeof data !== "object" || data === null) {
      return failure({ message: "Invalid state data" });
    }

    const maybeNewState = data as Partial<WebhookQueueState>;

    if (!maybeNewState.workers || typeof maybeNewState.workers !== "object") {
      return failure({ message: "Invalid workers state" });
    }

    return success({
      workers: maybeNewState.workers as Record<string, WorkerSerializableState>,
    });
  }

  public getState(): WebhookQueueState {
    const workers: Record<string, WorkerSerializableState> = {};

    for (const [workerKey, worker] of this.workers.entries()) {
      workers[workerKey] = {
        queue: worker.queue.getState(),
        failed: worker.failed.slice(),
        numFailedInARow: worker.numFailedInARow,
        lastErrorMessage: worker.lastErrorMessage,
      };
    }

    return { workers };
  }

  public setState(state: WebhookQueueState): void {
    this.workers = new Map();

    for (const [workerKey, value] of Object.entries(state.workers)) {
      const workerState: WorkerState = {
        key: workerKey,
        queue: new BasicQueue<JobResultLike>(),
        failed: Array.isArray(value.failed) ? value.failed.slice() : [],
        isRunning: false,
        numFailedInARow:
          typeof value.numFailedInARow === "number" ? value.numFailedInARow : 0,
        lastErrorMessage:
          typeof value.lastErrorMessage === "string"
            ? value.lastErrorMessage
            : null,
        shutdownNotifier: new Observable(),
      };

      if (Array.isArray(value.queue)) {
        workerState.queue.setState(value.queue);
      }

      this.workers.set(workerKey, workerState);

      if (!this.isTestingMode && !this.isShuttingDown()) {
        void this.runWorker(workerState);
      }
    }
  }

  private async waitForWorkerShutdown(worker: WorkerState): Promise<void> {
    if (!worker.isRunning) {
      return;
    }

    await new Promise<void>((resolve) => {
      const unsubscribe = worker.shutdownNotifier.subscribe(() => {
        unsubscribe();
        resolve();
      });
    });
  }

  public async shutdown(): Promise<void> {
    if (this.isShuttingDown()) {
      assertThat(
        "The shutdown Future is initialized if we're shutting down.",
        this.shutdownFinishedFuture !== null
      )

      return this.shutdownFinishedFuture.promise;
    }

    this.shutdownFinishedFuture = new Future<void>();

    try {
      await Promise.all(
        Array.from(this.workers.values())
          .map((worker) => this.waitForWorkerShutdown(worker))
      );
      this.shutdownFinishedFuture.resolve(undefined);
    }
    catch (error) {
      this.shutdownFinishedFuture.reject(error);
    }

    return this.shutdownFinishedFuture.promise;
  }

  public isShuttingDown(): boolean {
    return this.shutdownFinishedFuture !== null;
  }
}

