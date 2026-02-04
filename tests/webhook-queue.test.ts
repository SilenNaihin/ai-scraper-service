import { WebhookQueue } from '../src/submodules/webhooks/src/scraper/WebhookQueue';
import { JobResultLike } from '../src/submodules/webhooks/src/scraper/types';

jest.mock('../src/submodules/webhooks/src/helpers/general-helpers', () => ({
  waitForMs: jest.fn().mockResolvedValue(undefined),
}));

describe('WebhookQueue', () => {
  function createJob(batchId: string, url: string, title = `job-${batchId}`): JobResultLike {
    return {
      batchId,
      webhookUrl: url,
      title,
    };
  }

  beforeEach(() => {
    jest.restoreAllMocks();
  });

  it('assigns jobs to worker queues keyed by normalized URL', () => {
    const queue = new WebhookQueue();
    queue.setTestingMode(true);

    const urlOne = 'https://example.com/webhook';
    const urlTwo = 'https://example.com/other';

    queue.enqueue([
      createJob('batch-1', urlOne),
      createJob('batch-2', `${urlOne}/`),
      createJob('batch-3', urlTwo),
    ]);

    const keyOne = queue['calculateWorkerKey']?.(urlOne);
    const keyTwo = queue['calculateWorkerKey']?.(`${urlOne}/`);
    const keyThree = queue['calculateWorkerKey']?.(urlTwo);

    expect(keyOne).toBe(keyTwo);
    expect(keyOne).not.toBe(keyThree);

    const workerQueueOne = queue.getWorkerQueueForTesting(keyOne as string);
    const workerQueueTwo = queue.getWorkerQueueForTesting(keyThree as string);

    expect(workerQueueOne.map((job) => job.batchId)).toEqual(['batch-1', 'batch-2']);
    expect(workerQueueTwo.map((job) => job.batchId)).toEqual(['batch-3']);
  });

  it('retries failed jobs after a successful send on the same worker', async () => {
    const queue = new WebhookQueue();
    queue.setTestingMode(true);

    const fetchMock = jest.fn()
      .mockResolvedValueOnce(new Response(null, { status: 500 }))
      .mockResolvedValueOnce(new Response(null, { status: 200 }))
      .mockResolvedValue(new Response(null, { status: 200 }));

    global.fetch = fetchMock as unknown as typeof fetch;

    queue.enqueue([createJob('batch-1', 'https://retry.test')]);

    const workerKey = queue['calculateWorkerKey']?.('https://retry.test') as string;
    const worker = queue['workers'].get(workerKey);
    expect(worker).toBeDefined();

    await queue['runWorker']?.(worker!);

    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(worker?.numFailedInARow).toBe(0);
    expect(worker?.failed).toHaveLength(0);
  });

  it('persists and restores worker state', () => {
    const queue = new WebhookQueue();
    queue.setTestingMode(true);

    const jobs = [
      createJob('batch-1', 'https://persist.example'),
      createJob('batch-2', 'https://persist.example'),
    ];

    queue.enqueue(jobs);

    const state = queue.getState();

    const newQueue = new WebhookQueue();
    newQueue.setTestingMode(true);
    newQueue.setState(state);

    const workerKey = newQueue['calculateWorkerKey']?.('https://persist.example') as string;
    const workerQueue = newQueue.getWorkerQueueForTesting(workerKey);

    expect(workerQueue.map((job) => job.batchId)).toEqual([
      'batch-1',
      'batch-2',
    ]);
  });

  it('shutdown waits for in-flight job and stops before next send', async () => {
    const queue = new WebhookQueue();
    queue.setTestingMode(true);

    const fetchMock = jest.fn()
      .mockImplementationOnce(() => new Promise((resolve) => setTimeout(() => resolve(new Response(null, { status: 200 })), 10)))
      .mockResolvedValue(new Response(null, { status: 200 }));

    global.fetch = fetchMock as unknown as typeof fetch;

    queue.enqueue([
      createJob('batch-1', 'https://shutdown.test'),
      createJob('batch-2', 'https://shutdown.test'),
    ]);

    const workerKey = queue['calculateWorkerKey']?.('https://shutdown.test') as string;
    const worker = queue['workers'].get(workerKey);

    const runPromise = queue['runWorker']?.(worker!);

    await new Promise((resolve) => setTimeout(resolve, 0));

    const shutdownPromise = queue.shutdown();

    await shutdownPromise;

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const remainingQueue = queue.getWorkerQueueForTesting(workerKey);
    expect(remainingQueue.map((job) => job.batchId)).toEqual(['batch-2']);
  });

  it('enqueue throws during shutdown', async () => {
    const queue = new WebhookQueue();
    queue.setTestingMode(true);

    await queue.shutdown();

    expect(() =>
      queue.enqueue([createJob('batch-1', 'https://cannot-enqueue.test')])
    ).toThrow('Webhook system is shutting down');
  });

  it('shutdown waits for multiple workers', async () => {
    const queue = new WebhookQueue();
    queue.setTestingMode(true);

    const fetchMock = jest.fn()
      .mockImplementationOnce(() => new Promise((resolve) => setTimeout(() => resolve(new Response(null, { status: 200 })), 10)))
      .mockImplementationOnce(() => new Promise((resolve) => setTimeout(() => resolve(new Response(null, { status: 200 })), 10)));

    global.fetch = fetchMock as unknown as typeof fetch;

    queue.enqueue([
      createJob('batch-1', 'https://worker1.test'),
      createJob('batch-2', 'https://worker2.test'),
    ]);

    const workerKey1 = queue['calculateWorkerKey']?.('https://worker1.test') as string;
    const workerKey2 = queue['calculateWorkerKey']?.('https://worker2.test') as string;
    const worker1 = queue['workers'].get(workerKey1);
    const worker2 = queue['workers'].get(workerKey2);

    queue['runWorker']?.(worker1!);
    queue['runWorker']?.(worker2!);

    await new Promise((resolve) => setTimeout(resolve, 0));

    await queue.shutdown();

    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(queue.getWorkerQueueForTesting(workerKey1)).toHaveLength(0);
    expect(queue.getWorkerQueueForTesting(workerKey2)).toHaveLength(0);
  });
});
