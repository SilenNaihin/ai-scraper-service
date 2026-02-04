'use client';

import React from 'react';
import { motion } from 'motion/react';
import {
  LuActivity,
  LuZap,
  LuTriangleAlert,
  LuBrain,
  LuTrendingUp,
  LuTrendingDown,
  LuClock,
  LuCircleAlert,
  LuCircleCheck,
  LuInfo,
  LuCpu,
  LuHardDrive,
  LuMemoryStick,
} from 'react-icons/lu';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Separator } from '@/components/ui/separator';

interface AnalyticsData {
  uptime: {
    percentage: number;
    period: string;
    totalDowntime: string;
    incidents: Array<{
      timestamp: string;
      duration: string;
      reason: string;
      resolved: boolean;
    }>;
    status: string;
  };
  tokens: {
    totalUsed: number;
    totalCost: number;
    period: string;
    byModel: Record<
      string,
      {
        tokens: number;
        cost: number;
        requests: number;
      }
    >;
    trend: string;
    percentageChange: string;
  };
  errors: {
    total: number;
    period: string;
    byType: Record<string, number>;
    recent: Array<{
      timestamp: string;
      type: string;
      message: string;
      resolved: boolean;
    }>;
    errorRate: number;
  };
  load: {
    avgResponseTime: number;
    peakResponseTime: number;
    period: string;
    requests: {
      total: number;
      successful: number;
      failed: number;
      avgPerDay: number;
    };
    performance: {
      status: string;
      cpuUsage: number;
      memoryUsage: number;
      diskUsage: number;
    };
  };
  cardinality: {
    alerts: Array<{
      id: string;
      type: string;
      title: string;
      message: string;
      priority: string;
      timestamp: string;
      actionable: boolean;
      action?: string;
    }>;
    dataQuality: {
      score: number;
      issues: Array<{
        field: string;
        issue: string;
        impact: string;
      }>;
    };
    recommendations: Array<{
      type: string;
      title: string;
      description: string;
      priority: string;
    }>;
  };
}

interface AnalyticsModalProps {
  isOpen: boolean;
  onClose: () => void;
  data: AnalyticsData;
}

const formatNumber = (num: number): string => {
  if (num >= 1000000) return `${(num / 1000000).toFixed(1)}M`;
  if (num >= 1000) return `${(num / 1000).toFixed(1)}K`;
  return num.toString();
};

const formatCurrency = (amount: number): string => {
  return `$${amount.toFixed(2)}`;
};

const getAlertIcon = (type: string) => {
  switch (type) {
    case 'warning':
      return <LuTriangleAlert className="w-4 h-4 text-gray-600" />;
    case 'success':
      return <LuCircleCheck className="w-4 h-4 text-accent" />;
    case 'info':
      return <LuInfo className="w-4 h-4 text-gray-600" />;
    default:
      return <LuCircleAlert className="w-4 h-4 text-gray-500" />;
  }
};

const getAlertBadgeColor = (priority: string) => {
  switch (priority) {
    case 'high':
      return 'bg-gray-100 text-gray-800 border-gray-300';
    case 'medium':
      return 'bg-gray-50 text-gray-700 border-gray-200';
    case 'low':
      return 'bg-accent/5 text-accent border-accent/20';
    default:
      return 'bg-gray-100 text-gray-700 border-gray-200';
  }
};

export const AnalyticsModal: React.FC<AnalyticsModalProps> = ({
  isOpen,
  onClose,
  data,
}) => {
  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="w-[95vw] sm:max-w-[95vw] max-w-[95vw] max-h-[90vh] overflow-y-auto border-0 shadow-2xl">
        <DialogHeader className="border-b border-gray-100 pb-4 mb-6">
          <DialogTitle className="flex items-center gap-3 text-2xl font-medium text-gray-900">
            <div className="p-2 bg-accent/10 rounded-lg">
              <LuActivity className="w-5 h-5 text-accent" />
            </div>
            Analytics Dashboard
          </DialogTitle>
        </DialogHeader>

        <div className="space-y-6">
          {/* Uptime Section */}
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.3 }}
          >
            <Card className="border-gray-200/50 shadow-sm">
              <CardHeader>
                <CardTitle className="flex items-center gap-3 text-lg font-medium text-gray-900">
                  <LuClock className="w-5 h-5 text-gray-600" />
                  System Uptime
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                  <div className="text-center">
                    <div className="text-3xl font-bold text-gray-900 mb-1">
                      {data.uptime.percentage}%
                    </div>
                    <div className="text-sm text-gray-500">
                      {data.uptime.period}
                    </div>
                  </div>
                  <div className="text-center">
                    <div className="text-2xl font-semibold text-gray-900 mb-1">
                      {data.uptime.totalDowntime}
                    </div>
                    <div className="text-sm text-gray-500">Total downtime</div>
                  </div>
                  <div className="text-center">
                    <Badge
                      variant="outline"
                      className={`${data.uptime.status === 'healthy' ? 'bg-accent/5 text-accent border-accent/20' : 'bg-gray-50 text-gray-700 border-gray-200'}`}
                    >
                      {data.uptime.status}
                    </Badge>
                  </div>
                </div>
                {data.uptime.incidents.length > 0 && (
                  <div className="mt-6 pt-6 border-t border-gray-100">
                    <h4 className="text-sm font-medium text-gray-700 mb-3">
                      Recent Incidents
                    </h4>
                    <div className="space-y-2">
                      {data.uptime.incidents
                        .slice(0, 3)
                        .map((incident, index) => (
                          <div
                            key={index}
                            className="flex items-center justify-between text-sm bg-gray-50/50 p-3 rounded-lg border border-gray-100"
                          >
                            <span className="text-gray-700">
                              {incident.reason}
                            </span>
                            <span className="text-gray-500 font-mono text-xs">
                              {incident.duration}
                            </span>
                          </div>
                        ))}
                    </div>
                  </div>
                )}
              </CardContent>
            </Card>
          </motion.div>

          {/* Tokens Section */}
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.3, delay: 0.1 }}
          >
            <Card className="border-gray-200/50 shadow-sm">
              <CardHeader>
                <CardTitle className="flex items-center gap-3 justify-between">
                  <div className="flex items-center gap-3">
                    <LuZap className="w-5 h-5 text-gray-600" />
                    <span className="text-lg font-medium text-gray-900">
                      Token Usage
                    </span>
                  </div>
                  <div className="flex items-center gap-2 text-sm">
                    {data.tokens.trend === 'up' ? (
                      <LuTrendingUp className="w-4 h-4 text-accent" />
                    ) : (
                      <LuTrendingDown className="w-4 h-4 text-gray-600" />
                    )}
                    <span className="text-gray-700 font-medium">
                      {data.tokens.percentageChange}
                    </span>
                  </div>
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-6">
                  <div className="text-center">
                    <div className="text-3xl font-bold text-gray-900 mb-1">
                      {formatNumber(data.tokens.totalUsed)}
                    </div>
                    <div className="text-sm text-gray-500">
                      Total tokens ({data.tokens.period})
                    </div>
                  </div>
                  <div className="text-center">
                    <div className="text-3xl font-bold text-gray-900 mb-1">
                      {formatCurrency(data.tokens.totalCost)}
                    </div>
                    <div className="text-sm text-gray-500">Total cost</div>
                  </div>
                </div>

                <div className="space-y-3 pt-6 border-t border-gray-100">
                  <h4 className="text-sm font-medium text-gray-700 mb-4">
                    Usage by Model
                  </h4>
                  {Object.entries(data.tokens.byModel).map(([model, stats]) => (
                    <div
                      key={model}
                      className="flex items-center justify-between p-4 bg-gray-50/50 rounded-lg border border-gray-100"
                    >
                      <div className="flex flex-col">
                        <span className="font-medium text-gray-900">
                          {model}
                        </span>
                        <span className="text-sm text-gray-500">
                          {stats.requests} requests
                        </span>
                      </div>
                      <div className="flex flex-col text-right">
                        <span className="font-medium text-gray-900">
                          {formatNumber(stats.tokens)} tokens
                        </span>
                        <span className="text-sm text-gray-500">
                          {formatCurrency(stats.cost)}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>
          </motion.div>

          {/* Errors and Load Section - Side by Side */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Errors */}
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.3, delay: 0.2 }}
            >
              <Card className="border-gray-200/50 shadow-sm">
                <CardHeader>
                  <CardTitle className="flex items-center gap-3 text-lg font-medium text-gray-900">
                    <LuTriangleAlert className="w-5 h-5 text-gray-600" />
                    Error Analysis
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="grid grid-cols-2 gap-6 mb-6">
                    <div className="text-center">
                      <div className="text-2xl font-bold text-gray-900 mb-1">
                        {data.errors.total}
                      </div>
                      <div className="text-sm text-gray-500">Total errors</div>
                    </div>
                    <div className="text-center">
                      <div className="text-2xl font-bold text-gray-900 mb-1">
                        {data.errors.errorRate}%
                      </div>
                      <div className="text-sm text-gray-500">Error rate</div>
                    </div>
                  </div>

                  <div className="space-y-3 mb-6 pt-6 border-t border-gray-100">
                    <h4 className="text-sm font-medium text-gray-700 mb-3">
                      Error Types
                    </h4>
                    {Object.entries(data.errors.byType).map(([type, count]) => (
                      <div
                        key={type}
                        className="flex justify-between items-center text-sm py-1"
                      >
                        <span className="text-gray-600 capitalize">
                          {type.replace('_', ' ')}
                        </span>
                        <span className="font-medium text-gray-900">
                          {count}
                        </span>
                      </div>
                    ))}
                  </div>

                  {data.errors.recent.length > 0 && (
                    <div className="pt-6 border-t border-gray-100">
                      <h4 className="text-sm font-medium text-gray-700 mb-3">
                        Recent Errors
                      </h4>
                      <div className="space-y-3">
                        {data.errors.recent.slice(0, 2).map((error, index) => (
                          <div
                            key={index}
                            className="text-sm bg-gray-50/50 p-3 rounded-lg border border-gray-100"
                          >
                            <div className="flex items-center justify-between mb-2">
                              <Badge
                                variant="outline"
                                className="text-xs bg-gray-100 text-gray-700 border-gray-200"
                              >
                                {error.type}
                              </Badge>
                              <span
                                className={`w-2 h-2 rounded-full ${error.resolved ? 'bg-accent' : 'bg-gray-400'}`}
                              />
                            </div>
                            <p className="text-gray-600 text-xs leading-relaxed">
                              {error.message}
                            </p>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </CardContent>
              </Card>
            </motion.div>

            {/* Load */}
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.3, delay: 0.3 }}
            >
              <Card className="border-gray-200/50 shadow-sm">
                <CardHeader>
                  <CardTitle className="flex items-center gap-3 text-lg font-medium text-gray-900">
                    <LuActivity className="w-5 h-5 text-gray-600" />
                    System Load
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="grid grid-cols-2 gap-6 mb-6">
                    <div className="text-center">
                      <div className="text-2xl font-bold text-gray-900 mb-1">
                        {data.load.avgResponseTime}ms
                      </div>
                      <div className="text-sm text-gray-500">
                        Avg response time
                      </div>
                    </div>
                    <div className="text-center">
                      <div className="text-2xl font-bold text-gray-900 mb-1">
                        {formatNumber(data.load.requests.total)}
                      </div>
                      <div className="text-sm text-gray-500">
                        Total requests
                      </div>
                    </div>
                  </div>

                  <div className="space-y-4 pt-6 border-t border-gray-100">
                    <div className="flex items-center gap-3">
                      <LuCpu className="w-4 h-4 text-gray-600" />
                      <div className="flex-1">
                        <div className="flex justify-between text-sm mb-2">
                          <span className="text-gray-700">CPU Usage</span>
                          <span className="font-medium text-gray-900">
                            {data.load.performance.cpuUsage}%
                          </span>
                        </div>
                        <div className="w-full bg-gray-200 rounded-full h-2">
                          <div
                            className="bg-accent h-2 rounded-full transition-all duration-300"
                            style={{
                              width: `${data.load.performance.cpuUsage}%`,
                            }}
                          />
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-3">
                      <LuMemoryStick className="w-4 h-4 text-gray-600" />
                      <div className="flex-1">
                        <div className="flex justify-between text-sm mb-2">
                          <span className="text-gray-700">Memory Usage</span>
                          <span className="font-medium text-gray-900">
                            {data.load.performance.memoryUsage}%
                          </span>
                        </div>
                        <div className="w-full bg-gray-200 rounded-full h-2">
                          <div
                            className="bg-gray-600 h-2 rounded-full transition-all duration-300"
                            style={{
                              width: `${data.load.performance.memoryUsage}%`,
                            }}
                          />
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-3">
                      <LuHardDrive className="w-4 h-4 text-gray-600" />
                      <div className="flex-1">
                        <div className="flex justify-between text-sm mb-2">
                          <span className="text-gray-700">Disk Usage</span>
                          <span className="font-medium text-gray-900">
                            {data.load.performance.diskUsage}%
                          </span>
                        </div>
                        <div className="w-full bg-gray-200 rounded-full h-2">
                          <div
                            className="bg-gray-400 h-2 rounded-full transition-all duration-300"
                            style={{
                              width: `${data.load.performance.diskUsage}%`,
                            }}
                          />
                        </div>
                      </div>
                    </div>
                  </div>
                </CardContent>
              </Card>
            </motion.div>
          </div>

          {/* Cardinality Analysis */}
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.3, delay: 0.4 }}
          >
            <Card className="border-gray-200/50 shadow-sm">
              <CardHeader>
                <CardTitle className="flex items-center gap-3 text-lg font-medium text-gray-900">
                  <LuBrain className="w-5 h-5 text-gray-600" />
                  Cardinality Analysis
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
                  {/* Data Quality Score */}
                  <div>
                    <div className="mb-6">
                      <div className="flex items-center justify-between mb-3">
                        <h4 className="text-sm font-medium text-gray-700">
                          Data Quality Score
                        </h4>
                        <span className="text-2xl font-bold text-gray-900">
                          {data.cardinality.dataQuality.score}/100
                        </span>
                      </div>
                      <div className="w-full bg-gray-200 rounded-full h-3">
                        <div
                          className="bg-accent h-3 rounded-full transition-all duration-300"
                          style={{
                            width: `${data.cardinality.dataQuality.score}%`,
                          }}
                        />
                      </div>
                    </div>

                    {data.cardinality.dataQuality.issues.length > 0 && (
                      <div className="pt-6 border-t border-gray-100">
                        <h4 className="text-sm font-medium text-gray-700 mb-3">
                          Quality Issues
                        </h4>
                        <div className="space-y-3">
                          {data.cardinality.dataQuality.issues.map(
                            (issue, index) => (
                              <div
                                key={index}
                                className="text-sm bg-gray-50/50 p-3 rounded-lg border border-gray-100"
                              >
                                <div className="flex items-center justify-between mb-2">
                                  <span className="font-medium text-gray-900">
                                    {issue.field}
                                  </span>
                                  <Badge
                                    variant="outline"
                                    className={`text-xs ${getAlertBadgeColor(issue.impact)}`}
                                  >
                                    {issue.impact}
                                  </Badge>
                                </div>
                                <p className="text-gray-600 text-xs leading-relaxed">
                                  {issue.issue}
                                </p>
                              </div>
                            )
                          )}
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Alerts */}
                  <div>
                    <h4 className="text-sm font-medium text-gray-700 mb-4">
                      Active Alerts
                    </h4>
                    <div className="space-y-3 max-h-80 overflow-y-auto">
                      {data.cardinality.alerts.map((alert) => (
                        <div
                          key={alert.id}
                          className="border border-gray-100 rounded-lg p-4 bg-gray-50/30"
                        >
                          <div className="flex items-start gap-3">
                            {getAlertIcon(alert.type)}
                            <div className="flex-1 min-w-0">
                              <div className="flex items-center justify-between mb-2">
                                <h5 className="text-sm font-medium text-gray-900 truncate">
                                  {alert.title}
                                </h5>
                                <Badge
                                  variant="outline"
                                  className={`text-xs ${getAlertBadgeColor(alert.priority)}`}
                                >
                                  {alert.priority}
                                </Badge>
                              </div>
                              <p className="text-xs text-gray-600 mb-3 leading-relaxed">
                                {alert.message}
                              </p>
                              {alert.actionable && alert.action && (
                                <Button
                                  variant="outline"
                                  size="sm"
                                  className="text-xs h-7 bg-white hover:bg-gray-50"
                                >
                                  {alert.action}
                                </Button>
                              )}
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>

                <Separator className="my-8 border-gray-100" />

                {/* Recommendations */}
                <div>
                  <h4 className="text-sm font-medium text-gray-700 mb-4">
                    Recommendations
                  </h4>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {data.cardinality.recommendations.map((rec, index) => (
                      <div
                        key={index}
                        className="border border-gray-100 rounded-lg p-4 bg-gray-50/30"
                      >
                        <div className="flex items-center justify-between mb-3">
                          <h5 className="text-sm font-medium text-gray-900">
                            {rec.title}
                          </h5>
                          <Badge
                            variant="outline"
                            className={`text-xs ${getAlertBadgeColor(rec.priority)}`}
                          >
                            {rec.priority}
                          </Badge>
                        </div>
                        <p className="text-xs text-gray-600 leading-relaxed">
                          {rec.description}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>
              </CardContent>
            </Card>
          </motion.div>
        </div>
      </DialogContent>
    </Dialog>
  );
};
