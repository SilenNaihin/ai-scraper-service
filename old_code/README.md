# E2E Testing Infrastructure

This directory contains the end-to-end testing infrastructure for evaluating text-to-filters translation quality and overall system performance.

## Key Components

### `scripts/process_e2e_tests.py`

The main script for running full end-to-end evaluation of the text-to-filters system. This script:

- Processes all e2e test collections
- Generates AI-powered quality scores for each test
- Analyzes filter coverage and classification accuracy
- Outputs comprehensive analysis to `frontend/public/e2e_analysis/`

**Note:** The code is messy but functional - focus on the evaluation logic rather than code quality.

### `scripts/workflow_evaluation_controllers.py`

Django API endpoint for evaluating tests within the usual pipeline. This provides the runtime evaluation capabilities that integrate with the main application workflow.

### `frontend/public/e2e_analysis/`

Contains the results of running the e2e_tests pipeline, including:

- `processed_tests.json` - Complete analysis results (2.3MB)
- `tests/` - Individual test analysis files

## Quick Start

1. **Install dependencies:**

   ```bash
   cd frontend
   npm install
   ```

2. **Start the dashboard:**

   ```bash
   npm run dev
   ```

3. **View results:**
   Navigate to `localhost:3000` to see the admin dashboard displaying test analysis, quality scores, and filter coverage insights.
