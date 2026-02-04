import React, { useState } from 'react';
import { TbTableDown } from 'react-icons/tb';
import { LuDownload } from 'react-icons/lu';
import { WhiteButton } from '@/components/shared/WhiteButton';
import { Button } from '@/components/ui/button';
import { motion } from 'motion/react';
// import { useAuth } from '@/components/provider/authProvider';

interface ExportProps {
  data?: any[];
  feedId?: string;
  exportFileName?: string;
  selectedRows?: Set<any>;
  className?: string;
  limit?: number;
  variant?: 'default' | 'control-panel';
}

export function Export({
  data = [],
  feedId,
  exportFileName = 'job_data_export',
  selectedRows,
  className = '',
  limit = 50,
  variant = 'default',
}: ExportProps) {
  const [isExporting, setIsExporting] = useState(false);
  // const { user, token, workspaceId, isLoading } = useAuth();

  const handleExportClick = async () => {
    console.log('🔍 Export: handleExportClick called');
    console.log('🔍 Export: Auth state:', {
      // user: !!user,
      // token: !!token,
      // workspaceId,
      // isLoading,
      feedId,
      dataLength: data?.length,
    });

    // Handle auth loading state - if still loading, wait for it to complete
    // if (isLoading) {
    console.log('🔄 Export: Auth still loading, please wait...');
    return;
    // }

    // Always allow the click - handle missing data gracefully
    if (!data || data.length === 0 || !feedId) {
      console.warn('Export clicked but missing required data:', {
        data: !!data,
        feedId,
      });
      return;
    }

    // Check authentication
    // if (!user || !token || !workspaceId) {
    console.log('Export: User not authenticated, redirecting to login');
    // You could show a toast or redirect to login page here
    return;
    // }

    // await performExport(token, workspaceId);
  };

  const performExport = async (authToken: string, authWorkspaceId: number) => {
    if (!authToken || !authWorkspaceId) return;

    setIsExporting(true);

    try {
      const API_BASE_URL = process.env.NEXT_PUBLIC_API_BASE_URL;

      // Construct query parameters
      const params = new URLSearchParams();
      if (feedId) {
        params.append('data_feed_id', feedId);
      }
      params.append('limit', limit.toString());

      const response = await fetch(
        `${API_BASE_URL}/v1/w/${authWorkspaceId}/data-feeds/export/?${params}`,
        {
          method: 'GET',
          headers: {
            Authorization: `Bearer ${authToken}`,
          },
        }
      );

      if (!response.ok) {
        throw new Error(`Export failed: ${response.statusText}`);
      }

      // Get the file blob
      const blob = await response.blob();

      // Create download link
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.setAttribute('href', url);
      link.setAttribute('download', `${exportFileName}.csv`);
      link.style.visibility = 'hidden';
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);

      // Clean up
      URL.revokeObjectURL(url);
    } catch (error) {
      console.error('Export failed:', error);
      // You might want to show a toast notification here
    } finally {
      setIsExporting(false);
    }
  };

  const isDisabled = isExporting; // Disable when exporting or auth still loading

  if (variant === 'control-panel') {
    return (
      <Button
        variant="ghost"
        size="sm"
        className={className}
        onClick={handleExportClick}
        disabled={isDisabled}
      >
        <motion.div
          whileHover={{ scale: 1.02 }}
          whileTap={{ scale: 0.98 }}
          className="flex items-center gap-1.5"
        >
          <LuDownload className="w-3.5 h-3.5" />
          {isExporting ? 'Exporting...' : 'Export'}
        </motion.div>
      </Button>
    );
  }

  return (
    <WhiteButton
      onClick={handleExportClick}
      finalIsDisabled={isDisabled}
      isProcessing={isExporting}
      selectedRows={selectedRows}
      buttonIcon={<TbTableDown className="w-4 h-4 text-gray-700" />}
      buttonText={isExporting ? 'Exporting...' : 'Export'}
      className={className}
    />
  );
}

export default Export;
