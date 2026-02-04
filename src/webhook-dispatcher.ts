import { JobResultLike } from "./submodules/webhooks/src/scraper/types";
import { WebhookQueue } from "./submodules/webhooks/src/scraper/WebhookQueue";
import { StatePersistenceService } from "./submodules/webhooks/src/StatePersistenceService";
import { ProcessedJobResult } from "./submodules/job-workflows/process-job";

interface EnqueueResultsParams {
  batchId: string;
  webhookUrl: string;
  results: ProcessedJobResult[];
}

const webhookQueue = new WebhookQueue();

const statePersistence = new StatePersistenceService({
  dataDir: "data",
  statefulItems: {
    webhookQueue: {
      entity: webhookQueue,
      filenameBase: "webhookQueue",
    },
  },
});

let isInitialized = false;
let saveInterval: NodeJS.Timeout | null = null;

export async function initializeWebhookSystem(): Promise<void> {
  if (isInitialized) {
    return;
  }

  await statePersistence.initialize();

  saveInterval = setInterval(() => {
    statePersistence.saveState().catch((error) => {
      console.error("Failed to save webhook queue state:", error);
    });
  }, 5 * 60 * 1000);

  const shutdown = async () => {
    if (saveInterval) {
      clearInterval(saveInterval);
      saveInterval = null;
    }

    try {
      await webhookQueue.shutdown();
    } catch (error) {
      console.error("Failed to shutdown webhook workers:", error);
    }

    try {
      await statePersistence.saveState();
    } catch (error) {
      console.error("Error saving webhook queue state during shutdown:", error);
    }
  };

  process.once("SIGINT", async () => {
    await shutdown();
    process.exit(0);
  });
  process.once("SIGTERM", async () => {
    await shutdown();
    process.exit(0);
  });

  isInitialized = true;
}

export function enqueueResultsForWebhook({
  batchId,
  webhookUrl,
  results,
}: EnqueueResultsParams): void {
  webhookQueue.enqueue(results.map((result) => ({
    ...result.toJson(),
    batchId,
    webhookUrl,
  })));
}

export function getWebhookQueue(): WebhookQueue {
  return webhookQueue;
}

