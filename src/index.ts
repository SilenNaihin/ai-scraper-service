import 'dotenv/config';
import express from 'express';
import { v4 as uuidv4 } from 'uuid';
import {
  scraperConsumer,
  JobResult,
} from './common/scraper-consumer/scraper-consumer';
import {
  ProcessedJobResult,
  processJob,
} from './submodules/job-workflows/process-job';
import { convertUserInputToScrapeConfig } from './submodules/text-to-filters/job-api-filter-adapter';
import { extractEnrichmentsFromUserInput } from './submodules/text-to-filters/enrichment-extraction';
import { EnrichmentCache } from './enrichment-cache';
import {
  EnrichmentDefinition,
  EnrichmentDefinitionWithSerpStrategy,
  planEnrichmentCrawlStrategies,
} from './submodules/text-to-filters/define-enrichments';
import { BraveSerpImpl } from './service-modules/concrete-implementations/serp/brave';
import {
  enqueueResultsForWebhook,
  initializeWebhookSystem,
} from './webhook-dispatcher';
import { MockNotifier } from './service-modules/concrete-implementations/notifier/mock';
import { ApolloPeopleSearch } from './submodules/job-workflows/service-modules/concrete-implementations/people-search/ApolloPeopleSearch';
import { NotifierImpl } from './service-modules/notifier-interface';
import { PeopleSearchImpl } from './submodules/job-workflows/service-modules/people-search-interface';
import { OpenAILLMImpl } from './service-modules/concrete-implementations/llm/openai';
// import { DebugFileWriter } from './common/DebugFileWriter';

// const dummyJob: JobResult = {
//   listing_url: "https://www.google.com",
//   job_board_urls: ["https://www.google.com"],
//   title: "Dummy Job",
//   company_name: "Media Bistro",
//   company_location: "Dummy Location",
//   company_domain: "mediabistro.com",
//   attributes: {
//     job_type: ["FULL_TIME"],
//     posted_on: "2025-11-04T17:08:14.036488+00:00"
//   },
//   description: "Dummy Description",
// };

interface ServiceConfigSet {
  llmImpl: OpenAILLMImpl;
  serpImpl: BraveSerpImpl;
  peopleSearchImpl: PeopleSearchImpl;
  notifier: NotifierImpl;
  enrichmentCache: EnrichmentCache;
}

async function initServices(): Promise<ServiceConfigSet> {
  const llmImpl = new OpenAILLMImpl();
  const serpImpl = new BraveSerpImpl();
  const notifier = new MockNotifier();
  const enrichmentCache = new EnrichmentCache();
  const peopleSearchImpl = new ApolloPeopleSearch(llmImpl, notifier);

  console.log('All services initialized successfully');

  return {
    llmImpl,
    serpImpl,
    peopleSearchImpl,
    notifier,
    enrichmentCache,
  };
}

async function runJobsPipelineForQuery(
  services: ServiceConfigSet,
  plainEnglishQuery: string
): Promise<ProcessedJobResult[]> {
  // Generate unique ID for this scrape run (for debug file organization)
  // const scrapeId = uuidv4();
  // console.log(`Starting pipeline run with scrape ID: ${scrapeId}`);
  
  // Step 1: Convert user input to job search filters
  const scrapeConfig = await convertUserInputToScrapeConfig(
    plainEnglishQuery,
    services.llmImpl
  );

  // Step 2: Extract enrichment definitions from user input
  // This is done AFTER filter conversion to avoid creating enrichments for fields already in filters
  const { data: enrichmentDefinitions, error: enrichmentError } = 
    await extractEnrichmentsFromUserInput(
      plainEnglishQuery,
      scrapeConfig,
      services.llmImpl
    );

  if (enrichmentError) {
    throw new Error(`Failed to extract enrichments: ${enrichmentError.message}`);
  }

  const enrichmentNames = enrichmentDefinitions.length > 0
    ? enrichmentDefinitions.map(e => e.newColumnName).join(', ')
    : 'none';
  
  console.log(
    `Extracted ${enrichmentDefinitions.length} enrichment(s): ${enrichmentNames}`
  );

  // Step 3: Fetch jobs from scraper
  const response = await scraperConsumer.findJobs(scrapeConfig);
  const initialResults: JobResult[] = response.results;

  // Step 4: Pre-planning phase - Convert enrichment definitions to crawl strategies.
  // These remain the same for all jobs/entities.
  const plannedEnrichments: EnrichmentDefinitionWithSerpStrategy[] =
    enrichmentDefinitions.length > 0
      ? await planEnrichmentCrawlStrategies(
          services.llmImpl,
          enrichmentDefinitions
        )
      : [];

  // TODO: For large numbers of results, the enrichments will need to be queued.
  // This is mainly the case for the general crawler. Need to keep this in mind for anything
  // that's rate limited.
  // TODO: Consider limiting the number of enrichments per request for cost/performance reasons.
  const processedResults = await Promise.all(
    initialResults.map((job, index) => {
      // Create debug writer for each job (1-based indexing for readability)
      // const debugWriter = new DebugFileWriter(
      //   scrapeId,
      //   index + 1,
      //   job.company_name
      // );
      
      return processJob(
        services.llmImpl,
        services.serpImpl,
        services.enrichmentCache,
        services.peopleSearchImpl,
        job,
        plannedEnrichments
        // debugWriter
      );
    })
  );

  return processedResults;
}

const app = express();
const PORT = process.env.PORT || 4000;

// Add a helpful homepage
app.get('/', (req, res) => {
  res.setHeader('Content-Type', 'text/html');
  res.send(`
    <!DOCTYPE html>
    <html>
    <head>
      <title>e2e-agentic-company Job Processing Pipeline</title>
      <style>
        body { font-family: system-ui, -apple-system, sans-serif; max-width: 800px; margin: 2rem auto; padding: 0 1rem; line-height: 1.6; }
        .endpoint { background: #f5f5f5; padding: 1rem; border-radius: 6px; margin: 1rem 0; }
        .method { color: #0066cc; font-weight: bold; }
        code { background: #f0f0f0; padding: 0.2rem 0.4rem; border-radius: 3px; font-size: 0.9em; }
        pre { background: #f5f5f5; padding: 1rem; border-radius: 6px; overflow-x: auto; }
        .status { color: #28a745; font-weight: bold; }
        h1 { color: #333; }
        h2 { color: #666; border-bottom: 2px solid #eee; padding-bottom: 0.5rem; }
      </style>
    </head>
    <body>
      <h1>🚀 e2e-agentic-company</h1>
      <p class="status">✅ Job Processing Pipeline API is running</p>
      
      <h2>What is this?</h2>
      <p>This is an end-to-end agentic job processing pipeline that:</p>
      <ul>
        <li>Takes natural language job search queries</li>
        <li>Finds matching jobs using web scraping</li>
        <li>Enriches each job with company information</li>
        <li>Finds relevant contacts at each company</li>
        <li>Returns structured results ready for hiring workflows</li>
      </ul>

      <h2>Try It Now</h2>
      <div class="endpoint" style="padding: 1.5rem; margin: 1.5rem 0;">
        <form id="jobSearchForm" style="margin-bottom: 1.5rem;">
          <div style="margin-bottom: 1rem;">
            <label for="userInput" style="display: block; margin-bottom: 0.5rem; font-weight: bold;">
              Job Search Query:
            </label>
            <div style="display: flex; gap: 0.5rem; align-items: stretch;">
              <input 
                type="text" 
                id="userInput" 
                placeholder="e.g., remote React developer jobs posted this week"
                style="flex: 1; padding: 0.75rem; border: 1px solid #ddd; border-radius: 4px; font-size: 1rem; box-sizing: border-box;"
                required
              />
              <button 
                type="button" 
                id="exampleBtn"
                style="background: #f8f9fa; color: #666; border: 1px solid #ddd; padding: 0.75rem 1rem; border-radius: 4px; font-size: 0.9rem; cursor: pointer; white-space: nowrap;"
              >
                Use Example
              </button>
            </div>
          </div>
          <button 
            type="submit" 
            id="submitBtn"
            style="background: #0066cc; color: white; border: none; padding: 0.75rem 1.5rem; border-radius: 4px; font-size: 1rem; cursor: pointer; width: auto;"
          >
            Search Jobs
          </button>
        </form>
        
        <div id="loadingIndicator" style="display: none; color: #666; margin: 1rem 0;">
          🔄 Processing your request... This may take 30-60 seconds.
        </div>
        
        <div id="errorMessage" style="display: none; color: #dc3545; background: #f8d7da; padding: 1rem; border-radius: 4px; margin: 1rem 0;"></div>
        
        <div id="resultContainer" style="display: none;">
          <h3>Response:</h3>
          <pre id="resultJson" style="background: #f5f5f5; padding: 1rem; border-radius: 6px; overflow-x: auto; max-height: 500px; overflow-y: auto; white-space: pre-wrap; font-size: 0.9em;"></pre>
        </div>
      </div>

      <h2>API Documentation</h2>
      <div class="endpoint">
        <div><span class="method">POST</span> <code>/run-pipeline-for-query</code></div>
        <p><strong>Description:</strong> Process a natural language job search query</p>
        
        <h3>Example cURL:</h3>
        <pre>curl -X POST http://localhost:4000/run-pipeline-for-query \\
  -H "Content-Type: application/json" \\
  -d '{
    "user_input": "remote React developer jobs posted this week and show me their tech stack and funding information"
  }'</pre>
        
        <p><strong>Note:</strong> Enrichments (additional company data like tech stack, funding info, etc.) are now automatically extracted from your natural language query. Simply describe what information you want in the <code>user_input</code> field.</p>
      </div>

      <h2>Services Status</h2>
      <ul>
        <li>🌐 <strong>Python Scraper Service:</strong> <a href="http://localhost:8000" target="_blank">http://localhost:8000</a></li>
        <li>📦 <strong>TypeScript Processing Pipeline:</strong> <a href="http://localhost:4000" target="_blank">http://localhost:4000</a> (this service)</li>
      </ul>

      <h2>Documentation</h2>
      <p>For more details, see the <a href="https://github.com/your-repo/e2e-agentic-company" target="_blank">project README</a> and individual module documentation.</p>
      
      <script>
        // Example queries that users can try
        const exampleQueries = [
          'remote React developer jobs posted this week',
          'senior Python engineer jobs in San Francisco',
          'frontend developer jobs at startup companies',
          'machine learning engineer positions posted today',
          'full stack developer jobs with React and Node.js'
        ];
        
        // Use example button functionality
        document.getElementById('exampleBtn').addEventListener('click', () => {
          const userInput = document.getElementById('userInput');
          const randomExample = exampleQueries[Math.floor(Math.random() * exampleQueries.length)];
          userInput.value = randomExample;
          userInput.focus();
        });
        
        document.getElementById('jobSearchForm').addEventListener('submit', async (e) => {
          e.preventDefault();
          
          const userInput = document.getElementById('userInput').value.trim();
          const submitBtn = document.getElementById('submitBtn');
          const loadingIndicator = document.getElementById('loadingIndicator');
          const errorMessage = document.getElementById('errorMessage');
          const resultContainer = document.getElementById('resultContainer');
          const resultJson = document.getElementById('resultJson');
          
          // Validation
          if (!userInput) {
            errorMessage.textContent = 'Please enter a job search query.';
            errorMessage.style.display = 'block';
            return;
          }
          
          // Reset UI
          errorMessage.style.display = 'none';
          resultContainer.style.display = 'none';
          loadingIndicator.style.display = 'block';
          submitBtn.disabled = true;
          submitBtn.textContent = 'Searching...';
          
          try {
            const response = await fetch('/run-pipeline-for-query', {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
              },
              body: JSON.stringify({
                user_input: userInput
              }),
            });
            
            const data = await response.json();
            
            if (!response.ok) {
              throw new Error(data.error || 'Request failed');
            }
            
            // Display results
            resultJson.textContent = JSON.stringify(data, null, 2);
            resultContainer.style.display = 'block';
            
          } catch (error) {
            errorMessage.textContent = 'Error: ' + error.message;
            errorMessage.style.display = 'block';
          } finally {
            loadingIndicator.style.display = 'none';
            submitBtn.disabled = false;
            submitBtn.textContent = 'Search Jobs';
          }
        });
        
        // Style the submit button on hover
        const submitBtn = document.getElementById('submitBtn');
        const exampleBtn = document.getElementById('exampleBtn');
        
        submitBtn.addEventListener('mouseenter', () => {
          if (!submitBtn.disabled) {
            submitBtn.style.background = '#0052a3';
          }
        });
        submitBtn.addEventListener('mouseleave', () => {
          if (!submitBtn.disabled) {
            submitBtn.style.background = '#0066cc';
          }
        });
        
        // Style the example button on hover
        exampleBtn.addEventListener('mouseenter', () => {
          exampleBtn.style.background = '#e9ecef';
          exampleBtn.style.borderColor = '#adb5bd';
        });
        exampleBtn.addEventListener('mouseleave', () => {
          exampleBtn.style.background = '#f8f9fa';
          exampleBtn.style.borderColor = '#ddd';
        });
      </script>
    </body>
    </html>
  `);
});

async function bootstrap() {
  try {
    await initializeWebhookSystem();
  } catch (error) {
    console.error('Failed to initialize webhook system:', error);
    process.exit(1);
  }

  let services: ServiceConfigSet;
  try {
    services = await initServices();
  } catch (error) {
    console.error('Failed to initialize services:', error);
    process.exit(1);
  }

  app.use(express.json());

  app.post('/run-pipeline-for-query', async (req, res) => {
    try {
      const { user_input, webhook_url } = req.body;

      if (!user_input || typeof user_input !== 'string') {
        return res.status(400).json({
          error: 'user_input is required and must be a string',
        });
      }

      const batchId: string = uuidv4();
      const webhookUrl: string | null =
        typeof webhook_url === 'string' && webhook_url.length > 0
          ? webhook_url
          : null;

      // Enrichments are now extracted from the natural language user_input
      // within the runJobsPipelineForQuery function
      const results: ProcessedJobResult[] = await runJobsPipelineForQuery(
        services,
        user_input
      );

      if (webhookUrl) {
        enqueueResultsForWebhook({
          batchId,
          webhookUrl,
          results,
        });

        return res.json({
          success: true,
          batch_id: batchId,
          queued: results.length,
          webhook_url: webhookUrl,
        });
      }

      res.json({
        success: true,
        batch_id: batchId,
        user_input,
        results: results.map((r) => r.toJson()),
        count: results.length,
      });
    } catch (error) {
      console.error('ERROR ENCOUNTERED IN THE WORKFLOW:', error);
      res.status(500).json({
        success: false,
        error:
          error instanceof Error ? error.message : 'Unknown error occurred',
      });
    }
  });

  app.listen(PORT, () => {
    console.log(`Server running on port ${PORT}`);
    console.log(
      `POST to http://localhost:${PORT}/run-pipeline-for-query with { "user_input": "your job search" }`
    );
  });

  // TODO: Sending to webhooks will be done last. For testing, we'll have a separate
  // server endpoint to receive the results. It isn't needed for now though.
}

bootstrap();
