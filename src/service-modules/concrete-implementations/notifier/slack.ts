import { assertThat } from '../../../common/assert';
import { isDevMode, isProductionMode } from '../../../common/general-helpers';
import { NotifierImpl } from '../../notifier-interface';

/**
 * Only sends notifications in production environments - no-ops in development.
 */
export class SlackNotifierImpl extends NotifierImpl {
  private webhookUrl: string | null;

  constructor() {
    super();
    if (isProductionMode()) {
      const webhookUrl = process.env.SLACK_WEBHOOK_URL;
      if (!webhookUrl) {
        throw new Error('SLACK_WEBHOOK_URL environment variable is required');
      }

      this.webhookUrl = webhookUrl;
    }
    else {
      // Always set this to null in dev mode just to ensure we don't
      // accidentally send to slack.
      this.webhookUrl = null;
    }
  }

  protected async fireNotification(message: string): Promise<void> {
    // Skip notifications in non-production environments
    if (isDevMode()) {
      console.log(`[SLACK NOTIFICATION SKIPPED IN DEV]: ${message}`);
      return;
    }

    assertThat(
      "Webhook URL is always set in production mode",
      this.webhookUrl !== null,
    );

    try {
      const response = await fetch(this.webhookUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ text: message }),
      });

      if (!response.ok) {
        throw new Error(`Slack webhook returned status ${response.status}: ${response.statusText}`);
      }

      const data = await response.text();
      console.log('Slack notification sent:', data);
    } catch (error) {
      if (error instanceof Error) {
        throw new Error(`Slack notification error: ${error.message}`);
      } else {
        throw new Error('Slack notification error: Unknown error occurred');
      }
    }
  }
}

