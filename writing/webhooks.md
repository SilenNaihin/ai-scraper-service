# Implementing a simple, robust webhook system

Our customers used our job data as an intent signal to sell their talent agency services. Speed mattered. The faster they could reach out after a new job posting appeared, the more likely they were to close a deal.

But our customers were still stuck using CSV exports in our app's UI. It was frustrating to manually download files and import them into their systems hours or even days after the job was originally posted.

Within a few months we were exporting over 2.1 million leads per month. This is the webhook system we initially built to handle this problem.

## Table of Contents

- [Why webhooks?](#why-webhooks)
- [How consumers interact with webhooks](#webhook-flow---what-does-bob-need-to-configure-for-us)
- [Building robust delivery: state, retries, and recovery](#making-the-webhook-producer-robust)
- [Security: signing and error handling](#keeping-bobs-data-safe-preserving-data-integrity-and-authenticity)
- [Wrapping up: lessons learned](#final-thoughts)

## Why Webhooks?

Let's call our typical customer "Bob." Bob runs a sales team and needs our job posting data the moment it becomes available.

We could give him an endpoint to poll, but that won't work:

- Bob doesn't code. He just wants data. Even if he did code, he would have to manage state, build reliable infrastructure to handle the load, and he doesn't know when new data arrives.

- The whole reason we built a UI and CSV export in the fist place was to make it easy for Bob to get his data.

What if instead we could push data to Bob's system as soon as it's ready? And in doing so, also handle the complexity on our end?

That's what webhooks are for. All Bob has to do is give us a URL.

### What the article is about

Bob is paying for record of data we send him, and if he misses a critical piece of information because our webhook system failed, he's going to be mad. Rightfully so.

He also doesn't want all the data that becomes available. Just the data that he is interested in.

So we need to make sure Bob gets only the data he wants, exactly once, even when networks fail, servers restart, or his endpoint goes offline.

This article talks through some of the basic principles needed to build a simple, relatively robust webhook system.
It assumes you have some programming experience, have an idea of what webhooks are, and understand the basics of writing
a backend server.

## Webhook flow - what does Bob need to configure for us?

Consumers like Bob only need to configure these three things:

- A URL to listen for incoming data.
- Filters to specify which data they want to receive.
- Optional: A secret key for HMAC verification. This lets Bob verify (through a cryptographic signature) that webhook payloads actually came from us and weren't tampered with in transit. Most customers trust their network security or like Bob don't know enough to care and skip this step.

We need to make sure Bob can set up exactly what he wants:

```typescript
interface WebhookConfiguration {
  receiverUrl: string; // URL Bob's system will use to listen for incoming data.

  // For HMAC verification, if they want it. Most don't care. In a real system, this would be stored securely somehow, maybe in a secret manager.
  // secret?: string;

  filters: JobScrapeConfig;

  // Example job search filters Bob might configure
  // searching_for: 'software developer';
  // posted_within: '1-week';
  // location: 'remote';
  // commitment: ['full-time', 'contract'];
  // industry: 'tech startup';
}
```

The filters is how we ensure that Bob only gets the data he wants instead of sending him thousands of irrelevant records. As you can probably imagine, it's still quite annoying for Bob to learn what the filters are and how to use them which is where the [text to filters](text-to-filters.md) article comes in.

## Making the webhook producer robust

Bob expects exactly once delivery, meaning he expects each piece of new data to come into his system only once. He shouldn't have to implement idempotency logic just because our system might send duplicates. This means we need to solve several hard problems:

### Careful state management

The first and most important part of our webhook system is the join table we use to track whether a specific record has already been sent to Bob.

```sql
CREATE TABLE webhook_delivery_state (
  org_id VARCHAR(255) NOT NULL,
  record_id VARCHAR(255) NOT NULL,
  has_been_sent BOOLEAN DEFAULT FALSE,
  last_error_message TEXT,
  last_attempt_at TIMESTAMP,
  num_attempts INTEGER DEFAULT 0,
  PRIMARY KEY (org_id, record_id)
);
```

We must be very careful when handling this table. If it goes out of sync for any reason, we risk sending duplicate data to Bob (breaking our exactly-once guarantee).

- **Careful transaction management:** When multiple workers process the same record concurrently, we need to ensure webhook logic can only execute once. [Our implementation](src/submodules/webhooks/src/scraper/WebhookQueue.ts) uses a worker-per-webhook-URL approach to avoid race conditions while maintaining throughput.

#### The ON INSERT trap (and why we avoid writing logic in the database)

If you're like us, you might think that implementing webhook delivery
restrictions using SQL `ON INSERT` triggers is a good idea. After all,
they guarantee that a record is only processed once, right? In theory
`ON INSERT` should ensure that the webhook execution only runs once for
every new record. This is true, but in practice implementing the restriction that way is a
terrible idea.

The complexity of your filtration logic will quickly outgrow what can be
reasonably implemented in SQL for polymorphic data. What starts as a simples
`WHERE job_category = 'engineering'` becomes a complex beast involving
geographic calculations, salary range logic, company size requirements, and
other custom business rules that change frequently.
**Don't implement webhook systems using SQL triggers - it'll come back to bite you as your system grows in complexity.**

### Retry logic and error handling

Webhook sends can fail for a variety of reasons; Maybe your system goes down or loses internet connection. Maybe the consumer configured their URL improperly, or THEIR receiver goes offline.

This is where the _exactly-once_ guarantees become tricky; We need to be able to [retry sending a record when it fails](#backoff-and-consumer-rate-limiting), but we don't know ahead of time how consumers report failures to us. Our system implements exponential backoff, then moves failed requests to a backlog for later processing:

Also, folks like Bob tend to use no code integration tools like Clay or n8n to receive data. But that creates another set of issues for us, these tools often have in built limits on

- payload size,
- payload number (i.e. number of payloads before they disallow any more info),
- and request frequency (i.e. one request per second).

We can mitigate the issue of "how much" by ensuring our webhook payload isn't huge (and it won't be, if we're just providing a feed of JSON records in good faith). The problem of "how often" is more difficult; The system must be able to adhere to rate limits from a multitude of consumer systems that we don't control.

In an ideal world, we could just handle all responses with HTTP code `429` as rate limited. The issue is that not all consumer
tools adhere to the
[standard way of marking a response as rate-limited](https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Status/429).
Since we can't rely on the standard rate limit code, the best solution we found was to just treat all consumer HTTP failures the same. Meaning, we retry with a backoff delay a few times (shown in the retry section above), and if the request still fails each time, then we mark it as "failed" and retry
it at a later time.

```typescript
// From our WebhookQueue implementation
if (response.status >= 200 && response.status < 300) {
  worker.numFailedInARow = 0;
  worker.lastErrorMessage = null;
  // Re-queue any previously failed jobs for this worker
  if (worker.failed.length > 0) {
    worker.queue.enqueue(worker.failed);
    worker.failed = [];
  }
} else {
  ++worker.numFailedInARow;
  worker.failed.push(job);
  worker.lastErrorMessage = `Failed to send batch ${job.batchId} to ${webhookUrl}: ${errorData}`;
}
```

Our [WebhookQueue implementation](../src/submodules/webhooks/src/scraper/WebhookQueue.ts)
handles this in the `runWorker` method (lines 207-266), where all non-2xx HTTP responses
and network errors are treated identically - they're added to the `worker.failed` array
for retry. The retry logic itself is implemented at the beginning of the `runWorker` loop
(lines 185-190), where failed jobs are re-queued when the main queue is empty. When a
send finally succeeds, any previously failed jobs are bulk re-enqueued (lines 231-234),
ensuring eventual delivery even after temporary failures.

```typescript
// Simple but effective: treat all failures as potentially temporary
try {
  const response = await fetch(webhookUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(job),
  });

  if (response.status >= 200 && response.status < 300) {
    // Success path
  } else {
    // Any non-2xx response: retry with backoff
    worker.failed.push(job);
  }
} catch (networkError) {
  // Network failures: also retry with backoff
  worker.failed.push(job);
}
```

Sending from the backlog queue can be implemented in many ways, the easiest being a simple cron job which just tries to process the queue again every once in a while. How you implement this really depends on your business requirements and/or guarantees you make to consumers.

**For example:** If you were a financial service and needed strict delivery guarantees, you'd run backlog processing every 30 seconds with exponential backoff caps and manual review after 100 failures. If you were a social media platform with high-volume, less-critical data, you might process the backlog once per hour and automatically drop webhooks that fail for more than 24 hours. If you were a small startup like us, you'd run it every 5 minutes and rely on customer support to handle edge cases when Bob's endpoint breaks.

We chose the simpler approach to our backlog queue (simple retries) because we have direct relationships with our customers, and no free tier. If Bob's webhook breaks, he'll contact us.

In a self-serve product with thousands of anonymous users, you can't rely on customers to report issues, and failed webhooks can silently consume server resources indefinitely. You'd need the more sophisticated approach:

- **Dead letter queues:** After N consecutive failures (say, 50), move webhooks to a separate "permanently failed" queue for manual review rather than retrying forever
- **Circuit breakers:** Temporarily disable webhooks that fail consistently over a time period, then re-enable them later to test if the issue was resolved
- **Automatic cleanup:** Remove webhook configurations that have been failing for weeks/months with no customer interaction
- **Resource limits:** Cap the total number of failed webhook jobs in memory to prevent one bad endpoint from consuming all server resources

### Resumability and graceful shutdown

Webhooks also need to be resumable, meaning they can be retried across server restarts. This is a combination of state management, transaction management, and retries.

The webhook provider also needs to make sure it doesn't shut down any time between beginning an outgoing HTTP request to the
consumer and saving the request state to the DB (or intermediate queue file). If the server shuts down in the middle of the
request (but the consumer successfully receives and processes the request), it's possible that the server may retry that
same request once it starts up again. Doing so breaks the _send-only-once_ guarantees we're trying to enforce.

[Our state persistence system](src/webhook-dispatcher.ts) automatically saves queue state every 5 minutes and during graceful shutdown, ensuring no webhook deliveries are lost even if our servers crash.

```typescript
const shutdown = async () => {
  try {
    await webhookQueue.shutdown(); // Wait for workers to finish
  } catch (error) {
    console.error('Failed to shutdown webhook workers:', error);
  }

  try {
    await statePersistence.saveState(); // Persist final state
  } catch (error) {
    console.error('Error saving webhook queue state during shutdown:', error);
  }
};

process.once('SIGINT', shutdown);
process.once('SIGTERM', shutdown);
```

![Webhook Request State Machine](assets/webhook_flowchart.png)

This finite state machine diagram illustrates the problem: if your server stops mid-request, you enter an "Indeterminate" state where you can't be sure whether Bob's endpoint received and processed the webhook or not. Without proper reconciliation logic, you risk either duplicating the webhook (if you always retry) or losing it entirely (if you always assume success).

## Keeping Bob's data safe: Preserving data integrity and authenticity

Let's assume that Bob is tech savvy and realizes he needs to enforce some additional
guarantees on the data he receives from us.

1. **Integrity:** Bob needs to know that the data he receives hasn't been tampered with in any way.
2. **Authenticity:** Bob needs to know that the webhook payload is truly coming from us instead of a malicious third party.

**Our webhook system must include a cryptographic signing mechanism** so Bob can enforce those guarantees.

Systems generally solve this problem by either [digitally signing](https://en.wikipedia.org/wiki/Digital_signature)
a payload, or including an [HMAC digest](https://en.wikipedia.org/wiki/HMAC) alongside the payload. From their respective
Wikipedia articles:

- "HMAC may be used to simultaneously verify both the data integrity and authenticity of a message".
- "A digital signature is a mathematical scheme for verifying the authenticity of digital messages or documents". (Just to be clear, every digital signature system also [preserves data integrity](https://www.gnupg.org/gph/en/manual/x135.html); It would be pointless to certify anything without that guarantee.)

- "HMAC may be used to simultaneously verify both the data integrity and authenticity of a message".
- "A digital signature is a mathematical scheme for verifying the authenticity of digital messages or documents". (Just to be clear, every digital signature system we've come across also [preserves data integrity](https://www.gnupg.org/gph/en/manual/x135.html); It would be pointless to certify anything without that guarantee.)

We'll use `HMAC-sha256` digests to sign payloads for the following reasons:

- It's widely supported across a wide variety of ecosystems.
- Hashing is much more computationally efficient than the asymmetric cryptography required for digital signatures.
- The [SHA-256 hashing algorithm is still cryptographically secure, unlike some other algorithms like MD5](https://www.baeldung.com/cs/md5-vs-sha-algorithms#1-security).
- Key management is simpler. Bob (the consumer) only needs to manage a single "password" instead of separate private and public keys.
- Bob, like most consumers, is probably using a low-code tool like n8n or Zapier to receive data. These tools usually have their own built-in HMAC verification tools, so bob doesn't have to figure out how to handle the verification himself. Instead, he can just "past the password into the box", and the verification will work.

In short, **HMAC has few negative tradeoffs when compared to asymmetric digital signatures in a webhook producer-consumer environment.**
It's more than adequate for a data provider sending non-sensitive data to consumers.

Every well-established programming language/environment also has a cryptography library you can use to digest a payload with HMAC-sha256.
Here's a producer example that uses the standard
[Node.JS crypto library](https://nodejs.org/api/crypto.html#cryptocreatehmacalgorithm-key-options):

```typescript
import { createHmac } from 'node:crypto';

function calculateDigestBase64(secret: string, payload: string): string {
  const hmac = createHmac('sha256', secret);
  hmac.update(payload);
  return hmac.digest('base64');
}

const ORG_WEBHOOK_SECRET = 'the password/key provided by a specific consumer';

// IMPORTANT! We convert the payload to a string before calculating the hash
// to ensure the hash can be calculated in the exact same way on both the consumer and
// producer side. This is necessary because the order of object fields in JSON
// is not guaranteed.
const responseData: string = JSON.stringify({
  jobTitle: 'Senior Backend Engineer',
  companyName: 'Google',
});

// Example response - notice how we calculate the hash with the EXACT string used in the body.
new Response(responseData, {
  headers: {
    'Content-Type': 'application/json',
    // You can use any header here - just make sure it's prefixed with `X-` to denote that it's non-standard.
    'X-Webhook-Signature': calculateDigestBase64(
      ORG_WEBHOOK_SECRET,
      responseData
    ),
  },
});
```

Then the consumer can verify the data using the same algorithm:

```typescript
import { createHmac } from "node:crypto";

function calculateDigestBase64(secret: string, payload: string): string {
  const hmac = createHmac("sha256", secret);
  hmac.update(payload);
  return hmac.digest("base64");
}

// NOTE: This must be the same secret you gave to the producer. In the same way
// a user can't log into an account without the correct password, an organization
// can only verify a payload intended for them with the correct secret.
const ORG_WEBHOOK_SECRET = "the password/key provided by a specific consumer";

// This represents the incoming webhook request from the producer.
// Your system will generally receive this as a POST request to an endpoint
// you've defined in code. If using a low-code tool like n8n, refer to the tool's
// incoming webhook documentation for information on how to retrieve specific
// headers and the raw payload.
const incomingRequest: Request = /* ... */;
const receivedSignature = incomingRequest.headers.get("X-Webhook-Signature");

// Read the body as text to ensure you're verifying the exact send payload.
// If you parse it first, you run the risk of reordering fields, rendering
// the payload impossible to verify.
const rawBody = await incomingRequest.text();
const expectedSignature = calculateDigestBase64(ORG_WEBHOOK_SECRET, rawBody);

if (receivedSignature === expectedSignature) {
  // Success! The data is authentic and hasn't been tampered with.
  // Now we can safely parse and process the payload.
  const payload = JSON.parse(rawBody);
  console.log("Verified webhook data:", payload);
} else {
  console.error("Verification failed.");
}
```

### Why sign instead of encrypt?

For our use case, encryption doesn't provide any real benefits over signing.

- Encryption is much slower than "signing" with a hash.
- As a data provider, we only send non-sensitive data to consumers, at the exact endpoints they give us. Encrypting would just force Bob do do extra work unnecessarily. I'm sure most users would just ask us "why does my data look like nonsense?".
- Signature verification is ideal because it's optional for the consumer (i.e. the raw plaintext payload is still available unchanged). Imagine trying to get a non-technical worker to decrypt a payload in a table-like workflow system such as Clay or AirTable - is that even possible?

### Debugging Bob's setup issues - can we tell him why his webhooks are failing?

Here's a scenario that happens all too often: Bob says,
"Hey, I haven't received any data in three days. What's going on?"

In the early stages of our business, our response was often "we have no idea either"!
Obviously, that sucks as a consumer. Don't be like us - implement proper error tracking
so you can tell Bob what's likely going wrong. What would Bob rather hear, an
"I don't know", or "you gave us the test URL for your n8n flow, and it's deactivated".
Real story btw.

[Our webhook system](src/submodules/webhooks/src/scraper/WebhookQueue.ts) stores the last error message for each webhook endpoint:

```typescript
worker.lastErrorMessage = `Worker ${worker.key}: failed to send batch ${
  job.batchId ?? 'unknown'
} to ${webhookUrl}: ${JSON.stringify(errorData)}`;
```

### Proactively detect errors

Not all users will notice their errors as early as Bob did. Track webhook failure
patterns - if a webhook fails a certain percentage of the time or has failed a certain
number of times in a row, automatically notify the consumer.

For example, our system tracks `numFailedInARow` for each given webhook endpoint,
making it easy to detect when an endpoint has gone completely offline as opposed to
having intermittent issues.

An advanced system would have comprehensive failure analytics. Failure rates over time, categorize errors (network issues vs. endpoint problems vs. configuration errors), and provide Bob with a dashboard showing his webhook health. This kind of observability becomes critical when you're managing hundreds of different webhook endpoints with varying reliability characteristics.

## Final thoughts

There are a couple advanced features we didn't cover in this article that are worth mentioning:

- **Payload ordering delivery guarantees:** Some use cases require not just exactly-once delivery, but for records to be delivered in a specific order. (Think sorting in the web app.) Imagine a world where Bob needs to receive data in the correct sequence for whatever reason. This adds significant complexity to the retry and queuing logic.

- **Even more advanced filtering:** Some users wanted additional filters on top of the presets we provided. Maybe it's possible to embed a scripting engine to allow users to write their own custom filters. While powerful, we didn't implement this because the time-to-effort ratio just didn't make sense yet.

- **Webhook replay guarantees:** Occasionally, Bob realizes he missed some data—maybe his endpoint was misconfigured, or he needed to test a new integration and wants to reprocess old events. Robust systems offer an API so Bob can request the replay of historical webhooks over a specific time range or batch.

- **Multi-region delivery guarantees:** For larger customers spread across the globe, delivery speed matters. If Bob is in Europe, but our system only delivers from US servers, every webhook takes just a bit longer. Advanced systems solve this by delivering webhooks from the region nearest Bob’s endpoint and seamlessly failing over to a backup region if the primary fails.

All that being said, _use an existing webhook service._

Webhook service providers have put much more time and effort into solving the problems we described, and can provide much better
robustness guarantees than a quick custom system like this ever could.

Webhooks evolved naturally in our product, and before we knew it, we were dealing with complexity we no longer wanted to handle. What started as a simple "send HTTP POST when data is ready" feature grew into a distributed system requiring careful state management, error handling, retry logic, monitoring, and operational overhead we hadn't anticipated.

We eventually switched to [WebhookRelay](https://webhookrelay.com/), but understanding how webhooks work under the hood made us better customers of webhook services and helped us design better integration experiences for Bob.

Sometimes the best way to appreciate a complex system is to try building it yourself first. Just don't plan on running it in production forever :)
