'use client';

import React, { useState } from 'react';
import { LuWebhook, LuInfo, LuSend } from 'react-icons/lu';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from '@/components/ui/tooltip';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { toast } from 'react-hot-toast';

interface WebhookModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const WebhookModal: React.FC<WebhookModalProps> = ({
  isOpen,
  onClose,
}) => {
  const [webhookUrl, setWebhookUrl] = useState('');
  const [recordCount, setRecordCount] = useState(10);
  const [isSaving, setIsSaving] = useState(false);
  const [isSending, setIsSending] = useState(false);

  const validateUrl = () => {
    if (!webhookUrl.trim()) {
      toast.error('Please enter a webhook URL');
      return false;
    }

    try {
      new URL(webhookUrl);
      return true;
    } catch {
      toast.error('Please enter a valid URL');
      return false;
    }
  };

  const handleSave = async () => {
    if (!validateUrl()) return;

    setIsSaving(true);

    // Simulate API call for saving webhook
    await new Promise((resolve) => setTimeout(resolve, 1000));

    toast.success('Webhook saved for continuous updates!');
    setIsSaving(false);
    onClose();
  };

  const handleSendRecords = async () => {
    if (!validateUrl()) return;

    if (recordCount < 1 || recordCount > 1000) {
      toast.error('Please enter a number between 1 and 1000');
      return;
    }

    setIsSending(true);

    // Simulate API call for one-time send
    await new Promise((resolve) => setTimeout(resolve, 1500));

    toast.success(`Successfully sent ${recordCount} records to webhook!`);
    setIsSending(false);
    onClose();
  };

  const handleClose = () => {
    setWebhookUrl('');
    setRecordCount(10);
    setIsSaving(false);
    setIsSending(false);
    onClose();
  };

  return (
    <TooltipProvider>
      <Dialog open={isOpen} onOpenChange={handleClose}>
        <DialogContent className="sm:max-w-lg w-full">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <LuWebhook className="w-5 h-5 text-primary" />
              Add Webhook
              <Tooltip>
                <TooltipTrigger asChild>
                  <LuInfo className="w-4 h-4 text-gray-400 hover:text-gray-600 cursor-help" />
                </TooltipTrigger>
                <TooltipContent className="max-w-xs">
                  <p className="text-xs">
                    <strong>How it works:</strong> We&apos;ll send a POST
                    request to your webhook URL whenever new jobs matching your
                    filters are found. The payload will include job details and
                    metadata.
                  </p>
                </TooltipContent>
              </Tooltip>
            </DialogTitle>
            <DialogDescription>
              Send data to your webhook endpoint - either as a one-time batch or
              continuous updates.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4">
            {/* Webhook URL Input */}
            <div className="space-y-2">
              <Label htmlFor="webhook-url">Webhook URL</Label>
              <Input
                id="webhook-url"
                type="url"
                placeholder="https://your-webhook-endpoint.com/webhook"
                value={webhookUrl}
                onChange={(e) => setWebhookUrl(e.target.value)}
                className="w-full"
              />
            </div>

            {/* Records Count Input */}
            <div className="space-y-2">
              <Label htmlFor="record-count">
                Number of Records (for one-time send)
              </Label>
              <Input
                id="record-count"
                type="number"
                min="1"
                max="99999"
                maxLength={4}
                placeholder="10"
                value={recordCount}
                onChange={(e) => {
                  const value = parseInt(e.target.value) || 1;
                  setRecordCount(Math.min(Math.max(value, 1), 99999));
                }}
                className="w-full"
              />
              <p className="text-xs text-gray-500">Maximum 1000 records</p>
            </div>

            {/* Action buttons */}
            <div className="flex gap-2 pt-2">
              <Button
                variant="outline"
                onClick={handleClose}
                className="flex-1"
                disabled={isSaving || isSending}
              >
                Cancel
              </Button>
              <Button
                variant="outline"
                onClick={handleSendRecords}
                className="flex-1"
                disabled={isSending || isSaving || !webhookUrl.trim()}
              >
                <LuSend className="w-4 h-4 mr-2" />
                {isSending ? 'Sending...' : `Send ${recordCount} Records`}
              </Button>
              <Button
                onClick={handleSave}
                className="flex-1"
                disabled={isSaving || isSending || !webhookUrl.trim()}
              >
                {isSaving ? 'Saving...' : 'Save Webhook'}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </TooltipProvider>
  );
};
