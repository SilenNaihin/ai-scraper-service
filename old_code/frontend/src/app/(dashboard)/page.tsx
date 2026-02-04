'use client';

import { useState, useEffect, useCallback, useRef } from 'react';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Separator } from '@/components/ui/separator';
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from '@/components/ui/collapsible';
import {
  RefreshCw,
  FileText,
  CheckCircle,
  XCircle,
  AlertCircle,
  Play,
  Copy,
  ChevronDown,
  ChevronRight,
} from 'lucide-react';
import { Input } from '@/components/ui/input';
import toast from 'react-hot-toast';
import ParentTable from '@/components/table/ParentTable';

interface TestFlow {
  file: string;
  method: string;
  url: string;
  status_code: string;
  has_assertions: boolean;
  assertion_count: number;
  filters_applied?: number;
  processing_status?: string;
  results_count?: number;
  data?: Record<string, unknown>[];
}

interface ProcessedTest {
  workflow_run_name: string;
  user_input: string;
  test_flow: TestFlow[];
  total_steps: number;
  has_assertions: boolean;
  character_count: number;
  quality_score?: number;
  reasoning?: string;
  filters_tested: string[];
  enrichments_tested: string[];
  filters_json?: Record<string, unknown>[]; // The actual filter objects
  processed_at: string;
  error?: string;
}

interface ProcessedData {
  tests: Record<string, ProcessedTest>;
  summary: {
    total_collections: number;
    processed_at: string;
    filters_tested: string[];
    untested_filters: string[];
    coverage_insights: {
      filter_coverage_percentage: number;
    };
    data_quality: {
      total_results_across_tests: number;
      tests_with_zero_results: number;
      avg_results_per_test: number;
      unique_companies: number;
      unique_locations: number;
      tests_by_result_count: {
        low: number;
        medium: number;
        high: number;
      };
    };
    test_recommendations: {
      priority: string;
      filters_needed?: string[];
      filters?: string[]; // Legacy support
      description: string;
      reasoning?: string;
      reason?: string; // Legacy support
      type?: string; // Legacy support
    }[];
  };
}

const QualityBadgeVariant = (score: number | null | undefined) => {
  if (score === null || score === undefined) return 'outline';
  if (score >= 4) return 'default';
  if (score >= 3) return 'secondary';
  return 'destructive';
};

const StatusBadge = ({ status }: { status: string }) => {
  const getVariant = (status: string) => {
    switch (status) {
      case 'completed':
        return 'default';
      case 'filters_definition_completed':
        return 'secondary';
      case 'enrichments_completion_done':
        return 'outline';
      default:
        return 'destructive';
    }
  };

  return <Badge variant={getVariant(status)}>{status}</Badge>;
};

export default function AdminPage() {
  const [data, setData] = useState<ProcessedData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedTest, setSelectedTest] = useState<string | null>(null);
  const [qualityFilter, setQualityFilter] = useState<string>('all');
  const [complexityFilter, setComplexityFilter] = useState<string>('all');
  const [enrichmentFilter, setEnrichmentFilter] = useState<string>('all');
  const [showCommand, setShowCommand] = useState<string | null>(null);

  // Scroll position management
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  // Collapsible sections state
  const [filtersOpen, setFiltersOpen] = useState<boolean>(false);
  const [flowStepsOpen, setFlowStepsOpen] = useState<Record<number, boolean>>(
    {}
  );

  const loadData = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);

      const response = await fetch('/e2e_analysis/processed_tests.json');

      if (!response.ok) {
        throw new Error(`Failed to load test data: ${response.statusText}`);
      }

      const processedData = await response.json();
      setData(processedData);

      // Auto-select first test if none selected
      if (!selectedTest && processedData.tests) {
        const firstTestKey = Object.keys(processedData.tests)[0];
        if (firstTestKey) {
          setSelectedTest(firstTestKey);
        }
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load test data');
      console.error('Error loading test data:', err);
    } finally {
      setLoading(false);
    }
  }, [selectedTest]);

  useEffect(() => {
    loadData();
  }, []);

  // Function to classify if test needs AI enrichment or can work with pure filters
  const classifyTestRequirement = (
    test: ProcessedTest
  ): 'pure_filters' | 'needs_enrichment' => {
    if (!test.user_input) {
      return 'pure_filters'; // Default for missing input
    }

    const userInput = test.user_input.toLowerCase();

    // Check if it explicitly uses enrichments
    if (test.enrichments_tested && test.enrichments_tested.length > 0) {
      return 'needs_enrichment';
    }

    // Things that typically require AI enrichment or external data
    // Based on text_to_enrichments.py capabilities: funding stage, company research, hiring manager analysis, etc.
    const enrichmentKeywords = [
      'series a',
      'series b',
      'series c',
      'seed stage',
      'growth stage',
      'late stage',
      'funded',
      'funding round',
      'venture capital',
      'vc backed',
      'hiring manager',
      'diversity',
      'bias',
      'confidence rating',
      'research',
      'background check',
      'web search',
      'end client',
    ];

    // Analyze user input for enrichment signals
    const hasEnrichmentSignals = enrichmentKeywords.some((keyword) =>
      userInput.includes(keyword)
    );

    return hasEnrichmentSignals ? 'needs_enrichment' : 'pure_filters';
  };

  const filteredTests = data?.tests
    ? Object.entries(data.tests)
        .filter(([name, test]) => {
          // Text search - handle potential undefined values
          const nameMatch = name
            .toLowerCase()
            .includes(searchTerm.toLowerCase());
          const inputMatch =
            test.user_input?.toLowerCase().includes(searchTerm.toLowerCase()) ||
            false;
          const filtersMatch =
            test.filters_tested?.some((filter) =>
              filter.toLowerCase().includes(searchTerm.toLowerCase())
            ) || false;
          const enrichmentsMatch =
            test.enrichments_tested?.some((enrichment) =>
              enrichment.toLowerCase().includes(searchTerm.toLowerCase())
            ) || false;

          const matchesSearch =
            nameMatch || inputMatch || filtersMatch || enrichmentsMatch;

          // Quality filter - fix the logic for unscored tests
          let matchesQuality = false;
          if (qualityFilter === 'all') {
            matchesQuality = true;
          } else if (qualityFilter === 'unscored') {
            matchesQuality =
              test.quality_score === null || test.quality_score === undefined;
          } else if (qualityFilter === 'low') {
            matchesQuality =
              test.quality_score !== null &&
              test.quality_score !== undefined &&
              test.quality_score <= 2;
          } else if (qualityFilter === 'medium') {
            matchesQuality =
              test.quality_score !== null &&
              test.quality_score !== undefined &&
              test.quality_score === 3;
          } else if (qualityFilter === 'high') {
            matchesQuality =
              test.quality_score !== null &&
              test.quality_score !== undefined &&
              test.quality_score >= 4;
          }

          // Complexity filter - ensure character count is properly calculated
          const charCount =
            test.character_count || test.user_input?.length || 0;
          let matchesComplexity = false;
          if (complexityFilter === 'all') {
            matchesComplexity = true;
          } else if (complexityFilter === 'simple') {
            matchesComplexity = charCount <= 50;
          } else if (complexityFilter === 'moderate') {
            matchesComplexity = charCount > 50 && charCount <= 100;
          } else if (complexityFilter === 'complex') {
            matchesComplexity = charCount > 100;
          }

          // Enrichment requirement filter
          let matchesEnrichment = false;
          if (enrichmentFilter === 'all') {
            matchesEnrichment = true;
          } else {
            try {
              const testRequirement = classifyTestRequirement(test);
              matchesEnrichment =
                (enrichmentFilter === 'pure_filters' &&
                  testRequirement === 'pure_filters') ||
                (enrichmentFilter === 'needs_enrichment' &&
                  testRequirement === 'needs_enrichment');
            } catch (error) {
              console.warn('Error classifying test requirement:', error);
              matchesEnrichment = enrichmentFilter === 'all';
            }
          }

          return (
            matchesSearch &&
            matchesQuality &&
            matchesComplexity &&
            matchesEnrichment
          );
        })
        .sort(([nameA, a], [nameB, b]) => {
          // Check if tests have data output
          const hasDataA = a.test_flow.some(
            (step) => step.data && step.data.length > 0
          );
          const hasDataB = b.test_flow.some(
            (step) => step.data && step.data.length > 0
          );

          // First, prioritize tests with data output
          if (hasDataA && !hasDataB) {
            return -1; // A has data, B doesn't - A comes first
          }
          if (!hasDataA && hasDataB) {
            return 1; // B has data, A doesn't - B comes first
          }

          // If both have data or both don't have data, sort by quality score (lowest first), then by name
          const scoreA = a.quality_score ?? 0;
          const scoreB = b.quality_score ?? 0;
          if (scoreA !== scoreB) {
            return scoreA - scoreB;
          }
          return nameA.localeCompare(nameB);
        })
    : [];

  const selectedTestData =
    selectedTest && data?.tests[selectedTest] ? data.tests[selectedTest] : null;

  // Handle test selection
  const handleTestSelect = useCallback((testName: string) => {
    setSelectedTest(testName);
  }, []);

  // Toggle flow step open state
  const toggleFlowStep = (stepIndex: number) => {
    setFlowStepsOpen((prev) => ({
      ...prev,
      [stepIndex]: !prev[stepIndex],
    }));
  };

  const handleRunTest = (testName: string) => {
    const command = `uv run manage.py workflow ${testName}`;
    setShowCommand(command);

    // Copy to clipboard with toast feedback
    navigator.clipboard
      .writeText(command)
      .then(() => {
        toast.success('Command copied to clipboard!', {
          duration: 3000,
          position: 'bottom-right',
        });
      })
      .catch((err) => {
        console.error('Failed to copy command:', err);
        toast.error('Failed to copy command to clipboard', {
          duration: 3000,
          position: 'bottom-right',
        });
      });
  };

  // Clear command when test selection changes
  useEffect(() => {
    setShowCommand(null);
  }, [selectedTest]);

  if (loading) {
    return (
      <div className="container mx-auto p-6">
        <div className="flex items-center justify-center min-h-[400px]">
          <div className="flex items-center space-x-2">
            <RefreshCw className="h-6 w-6 animate-spin" />
            <span>Loading test analysis...</span>
          </div>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="container mx-auto p-6">
        <Card className="border-destructive">
          <CardHeader>
            <CardTitle className="flex items-center space-x-2 text-destructive">
              <XCircle className="h-5 w-5" />
              <span>Error Loading Test Data</span>
            </CardTitle>
            <CardDescription>{error}</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="space-y-4">
              <p className="text-sm text-muted-foreground">
                The e2e test analysis data could not be loaded. This might be
                because:
              </p>
              <ul className="list-disc list-inside space-y-1 text-sm text-muted-foreground">
                <li>The test processing script hasn&apos;t been run yet</li>
                <li>The processed data files are missing or corrupted</li>
                <li>There was an error during test processing</li>
              </ul>
              <div className="pt-4">
                <Button onClick={loadData} variant="outline">
                  <RefreshCw className="h-4 w-4 mr-2" />
                  Retry Loading
                </Button>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>
    );
  }

  if (!data) {
    return (
      <div className="container mx-auto p-6">
        <Card>
          <CardHeader>
            <CardTitle>No Test Data Available</CardTitle>
            <CardDescription>
              Run the test processing script to generate analysis data.
            </CardDescription>
          </CardHeader>
        </Card>
      </div>
    );
  }

  return (
    <div className="container mx-auto p-6 space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold">E2E Test Analysis</h1>
          <p className="text-muted-foreground">
            AI-generated analysis of e2e test coverage and functionality
          </p>
        </div>
        <Button onClick={loadData} variant="outline" size="sm">
          <RefreshCw className="h-4 w-4 mr-2" />
          Refresh
        </Button>
      </div>

      {/* Coverage Overview */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium">
              Filter Coverage
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">
              {data.summary.coverage_insights.filter_coverage_percentage}%
            </div>
            <p className="text-xs text-muted-foreground">
              {data.summary.filters_tested.length} of{' '}
              {data.summary.filters_tested.length +
                data.summary.untested_filters.length}{' '}
              filters tested
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium">
              Filters Tested
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">
              {data.summary.filters_tested.length}
            </div>
            <p className="text-xs text-muted-foreground">
              {data.summary.filters_tested.slice(0, 3).join(', ')}
              {data.summary.filters_tested.length > 3 && '...'}
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Missing Coverage Alert */}
      {data.summary.untested_filters.length > 0 && (
        <Card className="border-orange-200 bg-orange-50">
          <CardContent className="py-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <AlertCircle className="h-4 w-4 text-orange-500" />
                <span className="text-sm font-medium">Untested Filters</span>
              </div>
              <div className="flex flex-wrap gap-1">
                {data.summary.untested_filters.map((filter) => (
                  <Badge key={filter} variant="outline" className="text-xs">
                    {filter}
                  </Badge>
                ))}
              </div>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Test Recommendations */}
      {data.summary.test_recommendations &&
        data.summary.test_recommendations.length > 0 && (
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-medium flex items-center gap-2">
                <CheckCircle className="h-4 w-4 text-blue-500" />
                Suggested Tests
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="space-y-2">
                {data.summary.test_recommendations
                  .slice(0, 5)
                  .map((rec, index) => (
                    <div
                      key={index}
                      className="flex items-center justify-between py-2 border-b last:border-b-0"
                    >
                      <div className="flex-1">
                        <div className="flex items-center gap-2 mb-1">
                          <Badge
                            variant={
                              rec.priority === 'high'
                                ? 'destructive'
                                : rec.priority === 'medium'
                                  ? 'default'
                                  : 'secondary'
                            }
                            className="text-xs"
                          >
                            {rec.priority}
                          </Badge>
                          <span className="text-sm font-medium">
                            {rec.description}
                          </span>
                        </div>
                        <div className="flex flex-wrap gap-1">
                          {rec.filters_needed?.map((filter) => (
                            <Badge
                              key={filter}
                              variant="outline"
                              className="text-xs"
                            >
                              {filter}
                            </Badge>
                          )) || (
                            <span className="text-xs text-muted-foreground">
                              No specific filters
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                  ))}
              </div>
            </CardContent>
          </Card>
        )}

      {/* Quality Insights */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-sm font-medium flex items-center gap-2">
            <FileText className="h-4 w-4 text-gray-500" />
            Test Quality Overview
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="space-y-4">
            {/* Implementation Type Breakdown */}
            <div>
              <h4 className="text-sm font-medium mb-2">Implementation Types</h4>
              <div className="flex gap-4 text-sm">
                {(() => {
                  const pureFilters = Object.values(data.tests).filter(
                    (test) => classifyTestRequirement(test) === 'pure_filters'
                  ).length;
                  const needsAI = Object.values(data.tests).filter(
                    (test) =>
                      classifyTestRequirement(test) === 'needs_enrichment'
                  ).length;

                  return (
                    <>
                      <div className="flex items-center gap-1">
                        <Badge variant="secondary" className="text-xs">
                          🔍
                        </Badge>
                        <span>
                          Pure Filters: <strong>{pureFilters}</strong>
                        </span>
                      </div>
                      <div className="flex items-center gap-1">
                        <Badge variant="default" className="text-xs">
                          🤖
                        </Badge>
                        <span>
                          Needs AI: <strong>{needsAI}</strong>
                        </span>
                      </div>
                    </>
                  );
                })()}
              </div>
            </div>

            <Separator />

            {/* Lowest Quality Tests */}
            <div className="space-y-3">
              <h4 className="text-sm font-medium">Lowest Quality Tests</h4>
              {(() => {
                // Get tests with quality scores, sorted by quality (lowest first)
                const testsWithQuality = Object.entries(data.tests)
                  .filter(
                    ([, test]) =>
                      test.quality_score !== null &&
                      test.quality_score !== undefined
                  )
                  .sort(
                    ([, a], [, b]) =>
                      (a.quality_score || 0) - (b.quality_score || 0)
                  )
                  .slice(0, 3);

                if (testsWithQuality.length === 0) {
                  return (
                    <p className="text-sm text-muted-foreground">
                      No quality scores available yet
                    </p>
                  );
                }

                return testsWithQuality.map(([testName, test]) => (
                  <div
                    key={testName}
                    className="flex items-center justify-between py-2 border-b last:border-b-0"
                  >
                    <div className="flex-1">
                      <div className="flex items-center gap-2 mb-1">
                        <Badge
                          variant={QualityBadgeVariant(test.quality_score)}
                          className="text-xs"
                        >
                          {test.quality_score}/5
                        </Badge>
                        <span className="text-sm font-medium">{testName}</span>
                      </div>
                      <p className="text-xs text-muted-foreground line-clamp-1">
                        {test.reasoning || 'No reasoning provided'}
                      </p>
                    </div>
                  </div>
                ));
              })()}
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Main Content */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Test List */}
        <div className="space-y-4">
          <div className="space-y-2">
            <h2 className="text-lg font-semibold">Test Collections</h2>
            <Input
              placeholder="Search tests..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full"
            />

            {/* Filter Controls */}
            <div className="grid grid-cols-1 gap-2 text-xs">
              <div className="flex items-center gap-2">
                <span className="text-muted-foreground">Quality:</span>
                <select
                  value={qualityFilter}
                  onChange={(e) => setQualityFilter(e.target.value)}
                  className="px-2 py-1 border rounded text-xs"
                >
                  <option value="all">All</option>
                  <option value="unscored">Unscored</option>
                  <option value="low">Low (1-2)</option>
                  <option value="medium">Medium (3)</option>
                  <option value="high">High (4-5)</option>
                </select>
              </div>

              <div className="flex items-center gap-2">
                <span className="text-muted-foreground">Length:</span>
                <select
                  value={complexityFilter}
                  onChange={(e) => setComplexityFilter(e.target.value)}
                  className="px-2 py-1 border rounded text-xs"
                >
                  <option value="all">All</option>
                  <option value="simple">Simple (≤50 chars)</option>
                  <option value="moderate">Moderate (51-100)</option>
                  <option value="complex">Complex (100+)</option>
                </select>
              </div>

              <div className="flex items-center gap-2">
                <span className="text-muted-foreground">Type:</span>
                <select
                  value={enrichmentFilter}
                  onChange={(e) => setEnrichmentFilter(e.target.value)}
                  className="px-2 py-1 border rounded text-xs"
                >
                  <option value="all">All</option>
                  <option value="pure_filters">Pure Filters</option>
                  <option value="needs_enrichment">Needs Enrichment</option>
                </select>
              </div>
            </div>
          </div>

          <div
            className="space-y-2 max-h-[600px] overflow-y-auto"
            ref={scrollContainerRef}
          >
            {filteredTests.map(([testName, test]) => (
              <div
                key={testName}
                className={`border rounded-lg p-4 cursor-pointer transition-colors hover:bg-muted/50 ${
                  selectedTest === testName ? 'bg-muted border-primary' : ''
                }`}
                onClick={() => handleTestSelect(testName)}
              >
                <div className="space-y-3">
                  <div className="flex items-start space-x-2">
                    <div className="flex-1 min-w-0">
                      <h3 className="text-sm font-medium truncate">
                        {testName}
                      </h3>
                      <p className="text-xs text-muted-foreground line-clamp-2 mt-1">
                        {test.user_input}
                      </p>
                    </div>
                  </div>
                  <div className="space-y-2">
                    <div className="flex items-center gap-2">
                      <span className="text-xs text-muted-foreground">
                        {test.character_count || test.user_input?.length || 0}{' '}
                        chars
                      </span>
                      {test.quality_score !== null &&
                      test.quality_score !== undefined ? (
                        <Badge
                          variant={QualityBadgeVariant(test.quality_score)}
                          className="text-xs"
                        >
                          {test.quality_score}/5
                        </Badge>
                      ) : (
                        <Badge variant="outline" className="text-xs">
                          No score
                        </Badge>
                      )}
                    </div>
                    <div className="flex items-center justify-between">
                      <Badge
                        variant={
                          classifyTestRequirement(test) === 'pure_filters'
                            ? 'secondary'
                            : 'default'
                        }
                        className="text-xs"
                      >
                        {classifyTestRequirement(test) === 'pure_filters'
                          ? '🔍 Pure Filters'
                          : '🤖 Needs AI'}
                      </Badge>
                      <span className="text-xs text-muted-foreground">
                        {test.filters_tested.length} filters
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Test Details */}
        <div className="lg:col-span-2">
          {selectedTestData ? (
            <Tabs defaultValue="overview" className="space-y-4">
              <TabsList>
                <TabsTrigger value="overview">Overview</TabsTrigger>
                <TabsTrigger value="flow">Test Flow</TabsTrigger>
                <TabsTrigger value="data">Data Output</TabsTrigger>
              </TabsList>

              <TabsContent value="overview" className="space-y-4">
                <Card>
                  <CardHeader>
                    <div className="flex items-center justify-between">
                      <div>
                        <CardTitle className="text-lg">
                          {selectedTestData.workflow_run_name}
                        </CardTitle>
                        <CardDescription className="mt-1">
                          {selectedTestData.user_input}
                        </CardDescription>
                      </div>
                      <div className="flex items-center space-x-2">
                        <Button
                          onClick={() =>
                            handleRunTest(selectedTestData.workflow_run_name)
                          }
                          variant="outline"
                          size="sm"
                          className="flex items-center space-x-2"
                        >
                          <Play className="h-4 w-4" />
                          <span>Run Test</span>
                        </Button>
                      </div>
                    </div>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    <div className="grid grid-cols-3 gap-4">
                      <div>
                        <h4 className="font-medium text-sm">Character Count</h4>
                        <span className="text-sm text-muted-foreground">
                          {selectedTestData.character_count ||
                            selectedTestData.user_input?.length ||
                            0}{' '}
                          characters
                        </span>
                      </div>
                      <div>
                        <h4 className="font-medium text-sm">Quality Score</h4>
                        {selectedTestData.quality_score !== null &&
                        selectedTestData.quality_score !== undefined ? (
                          <div className="flex items-center gap-2">
                            <Badge
                              variant={QualityBadgeVariant(
                                selectedTestData.quality_score
                              )}
                              className="mt-1"
                            >
                              {selectedTestData.quality_score}/5
                            </Badge>
                          </div>
                        ) : (
                          <span className="text-sm text-muted-foreground">
                            Not scored
                          </span>
                        )}
                      </div>
                      <div>
                        <h4 className="font-medium text-sm">
                          Implementation Type
                        </h4>
                        <div className="flex items-center gap-2">
                          <Badge
                            variant={
                              classifyTestRequirement(selectedTestData) ===
                              'pure_filters'
                                ? 'secondary'
                                : 'default'
                            }
                            className="mt-1"
                          >
                            {classifyTestRequirement(selectedTestData) ===
                            'pure_filters'
                              ? '🔍 Pure Filters'
                              : '🤖 Needs AI'}
                          </Badge>
                        </div>
                        <p className="text-xs text-muted-foreground mt-1">
                          {classifyTestRequirement(selectedTestData) ===
                          'pure_filters'
                            ? 'Can be solved with database filters alone'
                            : 'Requires AI enrichment or external data'}
                        </p>
                      </div>
                    </div>

                    {selectedTestData.reasoning && (
                      <>
                        <Separator />
                        <div>
                          <h4 className="font-medium mb-2">
                            Quality Reasoning
                          </h4>
                          <p className="text-sm text-muted-foreground">
                            {selectedTestData.reasoning}
                          </p>
                        </div>
                      </>
                    )}

                    <Separator />

                    <div>
                      <Collapsible
                        open={filtersOpen}
                        onOpenChange={setFiltersOpen}
                      >
                        <CollapsibleTrigger asChild>
                          <div className="flex items-center justify-between w-full cursor-pointer hover:opacity-80 transition-opacity">
                            <h4 className="font-medium">
                              Filters Tested (
                              {selectedTestData.filters_tested.length})
                            </h4>
                            {filtersOpen ? (
                              <ChevronDown className="h-4 w-4" />
                            ) : (
                              <ChevronRight className="h-4 w-4" />
                            )}
                          </div>
                        </CollapsibleTrigger>
                        <CollapsibleContent className="mt-2">
                          <div className="space-y-3">
                            <div className="flex flex-wrap gap-2">
                              {selectedTestData.filters_tested.length > 0 ? (
                                selectedTestData.filters_tested.map(
                                  (filter, index) => (
                                    <Badge key={index} variant="secondary">
                                      {filter}
                                    </Badge>
                                  )
                                )
                              ) : (
                                <span className="text-sm text-muted-foreground">
                                  No filters tested
                                </span>
                              )}
                            </div>
                            {(selectedTestData.filters_json ||
                              selectedTestData.filters_tested.length > 0) && (
                              <div className="bg-muted p-3 rounded-md">
                                <div className="text-xs font-medium mb-2">
                                  {selectedTestData.filters_json
                                    ? 'Actual Filters JSON'
                                    : 'Filter Names Only'}
                                </div>
                                <pre className="text-xs overflow-auto max-h-64">
                                  {JSON.stringify(
                                    selectedTestData.filters_json ||
                                      selectedTestData.filters_tested,
                                    null,
                                    2
                                  )}
                                </pre>
                              </div>
                            )}
                          </div>
                        </CollapsibleContent>
                      </Collapsible>
                    </div>

                    {selectedTestData.error && (
                      <div className="p-3 bg-destructive/10 border border-destructive/20 rounded-md">
                        <h4 className="font-medium text-sm text-destructive mb-1">
                          Processing Error
                        </h4>
                        <p className="text-xs text-destructive">
                          {selectedTestData.error}
                        </p>
                      </div>
                    )}

                    {showCommand && (
                      <div className="p-3 bg-primary/5 border border-primary/20 rounded-md">
                        <div className="flex items-center justify-between mb-2">
                          <h4 className="font-medium text-sm text-primary">
                            Run This Test
                          </h4>
                          <Button
                            onClick={() => {
                              navigator.clipboard
                                .writeText(showCommand)
                                .then(() => {
                                  toast.success('Command copied!', {
                                    duration: 2000,
                                    position: 'bottom-right',
                                  });
                                })
                                .catch(() => {
                                  toast.error('Failed to copy command', {
                                    duration: 2000,
                                    position: 'bottom-right',
                                  });
                                });
                            }}
                            variant="ghost"
                            size="sm"
                            className="h-6 px-2"
                          >
                            <Copy className="h-3 w-3" />
                          </Button>
                        </div>
                        <code className="text-xs bg-muted px-2 py-1 rounded block font-mono">
                          {showCommand}
                        </code>
                        <p className="text-xs text-muted-foreground mt-2">
                          Command copied to clipboard! Run this in your terminal
                          to execute just this test.
                        </p>
                      </div>
                    )}
                  </CardContent>
                </Card>
              </TabsContent>

              <TabsContent value="flow" className="space-y-4">
                <Card>
                  <CardHeader>
                    <div className="flex items-center justify-between">
                      <div>
                        <CardTitle>Test Flow</CardTitle>
                        <CardDescription>
                          Step-by-step breakdown of the test execution
                        </CardDescription>
                      </div>
                      <Button
                        onClick={() =>
                          handleRunTest(selectedTestData.workflow_run_name)
                        }
                        variant="outline"
                        size="sm"
                        className="flex items-center space-x-2"
                      >
                        <Play className="h-4 w-4" />
                        <span>Run Test</span>
                      </Button>
                    </div>
                  </CardHeader>
                  <CardContent>
                    <div className="space-y-3">
                      {selectedTestData.test_flow.map((step, index) => (
                        <div key={index} className="border rounded-md">
                          <Collapsible
                            open={flowStepsOpen[index] || false}
                            onOpenChange={() => toggleFlowStep(index)}
                          >
                            <CollapsibleTrigger asChild>
                              <div className="flex items-center space-x-3 p-3 cursor-pointer hover:bg-muted/50 transition-colors w-full">
                                <div className="flex-shrink-0 w-6 h-6 bg-primary text-primary-foreground rounded-full flex items-center justify-center text-xs font-medium">
                                  {index + 1}
                                </div>
                                <div className="flex-1 min-w-0">
                                  <div className="flex items-center space-x-2 mb-1">
                                    <span className="font-medium text-sm">
                                      {step.file}
                                    </span>
                                    <Badge
                                      variant="outline"
                                      className="text-xs"
                                    >
                                      {step.method}
                                    </Badge>
                                    {step.status_code && (
                                      <Badge
                                        variant={
                                          String(step.status_code).startsWith(
                                            '2'
                                          )
                                            ? 'default'
                                            : 'destructive'
                                        }
                                        className="text-xs"
                                      >
                                        {step.status_code}
                                      </Badge>
                                    )}
                                  </div>
                                  <p className="text-xs text-muted-foreground truncate">
                                    {step.url}
                                  </p>
                                  {step.processing_status && (
                                    <div className="mt-1">
                                      <StatusBadge
                                        status={step.processing_status}
                                      />
                                    </div>
                                  )}
                                  <div className="flex items-center space-x-4 mt-1 text-xs text-muted-foreground">
                                    {step.filters_applied && (
                                      <span>
                                        {step.filters_applied} filters
                                      </span>
                                    )}
                                    {step.results_count !== undefined && (
                                      <span>{step.results_count} results</span>
                                    )}
                                    {step.has_assertions && (
                                      <span>
                                        {step.assertion_count} assertions
                                      </span>
                                    )}
                                  </div>
                                </div>
                                <div className="flex-shrink-0">
                                  {flowStepsOpen[index] ? (
                                    <ChevronDown className="h-4 w-4" />
                                  ) : (
                                    <ChevronRight className="h-4 w-4" />
                                  )}
                                </div>
                              </div>
                            </CollapsibleTrigger>
                            <CollapsibleContent>
                              <div className="px-3 pb-3 border-t bg-muted/20">
                                <div className="pt-3">
                                  <h5 className="text-xs font-medium mb-2">
                                    Step JSON Data
                                  </h5>
                                  <div className="bg-muted p-3 rounded-md">
                                    <pre className="text-xs overflow-auto max-h-96">
                                      {JSON.stringify(step, null, 2)}
                                    </pre>
                                  </div>
                                </div>
                              </div>
                            </CollapsibleContent>
                          </Collapsible>
                        </div>
                      ))}
                    </div>
                  </CardContent>
                </Card>
              </TabsContent>

              <TabsContent value="data" className="space-y-4">
                <Card>
                  <CardHeader>
                    <div className="flex items-center justify-between">
                      <div>
                        <CardTitle>Data Output</CardTitle>
                        <CardDescription>
                          Actual data returned from test execution
                        </CardDescription>
                      </div>
                      <Button
                        onClick={() =>
                          handleRunTest(selectedTestData.workflow_run_name)
                        }
                        variant="outline"
                        size="sm"
                        className="flex items-center space-x-2"
                      >
                        <Play className="h-4 w-4" />
                        <span>Run Test</span>
                      </Button>
                    </div>
                  </CardHeader>
                  <CardContent>
                    {(() => {
                      // Find the step with actual data
                      const dataStep = selectedTestData.test_flow.find(
                        (step) => step.data && step.data.length > 0
                      );

                      if (!dataStep || !dataStep.data) {
                        return (
                          <div className="text-center py-8 text-muted-foreground">
                            <p>No data results available for this test</p>
                          </div>
                        );
                      }

                      return (
                        <ParentTable
                          data={dataStep.data}
                          isLoading={false}
                          hasData={true}
                          title={`Test Results (${dataStep.data.length} records)`}
                          exportFileName={`${selectedTestData.workflow_run_name}_results`}
                        />
                      );
                    })()}
                  </CardContent>
                </Card>
              </TabsContent>
            </Tabs>
          ) : (
            <Card>
              <CardHeader>
                <CardTitle>Select a Test</CardTitle>
                <CardDescription>
                  Choose a test collection from the list to view detailed
                  analysis.
                </CardDescription>
              </CardHeader>
            </Card>
          )}
        </div>
      </div>
    </div>
  );
}
