import { DateTime, DurationLike } from 'luxon';

/**
 * Abstract base class for notification service implementations.
 * Provides a common interface for different notification providers (Slack, Email, SMS, etc.).
 * 
 * In general, this is used internally to notify our internal team when something goes wrong.
 * However, it can be used as a general notifier if needed.
 */
export abstract class NotifierImpl {
  private notificationMap: Map<string, DateTime> = new Map();

  /**
   * Sends a notification message through the concrete implementation.
   * 
   * @param message - The message to send
   * @throws Error if the notification fails to send
   */
  protected abstract fireNotification(message: string): Promise<void>;

  /**
   * Fires a notification only if enough time has passed since the last notification
   * with the same event ID. This prevents notification spam by rate-limiting by
   * "event" ID.
   * 
   * @param notificationEventId - Unique identifier for this notification type.
   *   Should be treated like "global events" (e.g., "scrape-launch-failure").
   * @param minDurationBetweenSends - Minimum time that must pass before sending another notification
   *   with the same event ID
   * @param message - The message to send
   * @returns True if the notification was sent, false if it was throttled
   */
  fireNotificationIfInsideThreshold(
    notificationEventId: string,
    minDurationBetweenSends: DurationLike,
    message: string
  ): boolean {
    const now = DateTime.now();
    const nextNotificationThreshold= this.notificationMap.get(notificationEventId)?.plus(minDurationBetweenSends);

    if (!nextNotificationThreshold || nextNotificationThreshold < now) {
      this.fireNotification(message);
      this.notificationMap.set(notificationEventId, now);
      return true;
    }
    return false;
  }
}

