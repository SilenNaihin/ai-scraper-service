import { NotifierImpl } from '../../notifier-interface';

/**
 * A mock notifier implementation that logs messages instead of sending them.
 * Useful for testing and development without making actual notification calls.
 */
export class MockNotifier extends NotifierImpl {
  protected async fireNotification(message: string): Promise<void> {
    console.log(`[MOCK NOTIFICATION]: ${message}`);
    return Promise.resolve();
  }
}
