# webhooks

This module contains our reference implementation for a simple, semi-robust webhook delivery
system. Note that you shouldn't use this in production - it's mainly for demonstration
purposes. See the [webhook writeup](../../../writing/webhooks.md) for more details
on the process that went into writing this, and an explanation for why real systems should
probably use a preexisting webhook solution.

## Purpose in Pipeline

The **webhooks** module handles the final stage of the pipeline - delivering processed
job results to external webhook endpoints. In a real system, this represents delivering
results to your consumers/customers.

## Quick Start

The webhook queue is typically used through the top-level `webhook-dispatcher.ts` wrapper:

```typescript
import { 
  initializeWebhookSystem, 
  enqueueResultsForWebhook 
} from './webhook-dispatcher';

// Initialize the system (call once at startup)
await initializeWebhookSystem();

// Enqueue results for delivery
enqueueResultsForWebhook({
  batchId: "batch-123",
  webhookUrl: "https://example.com/webhook",
  results: processedJobResults
});

// Results are delivered asynchronously in the background
```