# Table System Architecture

## Overview

The table system dynamically builds columns from backend schema, renders data with TanStack Table, and integrates with filter/enrichment systems.

**Data Flow**: `Backend Schema` → `dynamic-column-builder` → `ParentTable` → `EditTable` → `types.tsx` (cell rendering)

## Core Components

### `dynamic-column-builder.tsx`

**Purpose**: Converts backend schema + raw data into `DisplayColumn[]` for rendering.

**Main Export**: `getTableColumns(config)` - async function

- **Input**: `{ rows, activeFilters, enrichments, authContext }`
- **Output**: `DisplayColumn[]` array
- **Process**: Fetches schema → builds schema columns → adds enrichment columns

**Key Functions**:

- `extractFieldValue(row, dataPath)` - Handles nested paths (`company.name`) and arrays (`types[0].name`)
- `determineColumnType(schemaType, fieldName, data)` - Maps schema types to display types
- `formatColumnData(rows, dataPath, columnType)` - Formats raw data for each column type
- `buildDynamicColumn()` - Creates individual `DisplayColumn` from schema metadata
- `buildEnrichmentColumns()` - Creates columns for AI enrichment data

**Schema Integration**: Calls `getTableConfiguration(authContext)` from `schema-client.ts`

**Special Handling**:

- Computed fields (salary ranges, application URLs)
- Hidden vs visible columns based on `default_visible` and `activeFilters`
- Enrichment status rendering (processing, completed, error states)

### `ParentTable.tsx`

**Purpose**: Main table orchestrator. Fetches columns, handles pagination, wraps EditTable.

**Props**: `data, pagination, enrichments, authContext, feedId, onPageChange`

**Flow**:

1. Calls `getTableColumns()` with data + context
2. Sets `displayColumns` state
3. Renders header (row counts, ControlPanel)
4. Passes `displayColumns` to `EditTable`
5. Handles pagination UI

**State Management**: Only manages `displayColumns` - everything else passed through

**Error Handling**: Catches column generation errors, falls back to empty array

### `EditTable.tsx`

**Purpose**: TanStack Table implementation. Handles rendering, interactions, hidden columns.

**Props**: `displayColumns, rawData, selectedRows, isEditing, highlightedRowIndex`

**Key Features**:

- **Hidden Columns**: Separates visible/hidden, expand/collapse button
- **Row States**: Highlighted, rejected, selected with different styling
- **Interactions**: Checkbox selection, drag/drop reordering, column editing
- **Cell Rendering**: Uses `returnColumn()` from `types.tsx`

**Data Preparation**: Transforms `displayColumns` into TanStack format with row IDs from `rawData`

**Column Logic**:

```javascript
// Separate visible vs hidden
const visible = cols.filter((col) => !col.isHidden || col.isFilterActive);
const hidden = cols.filter((col) => col.isHidden && !col.isFilterActive);

// Show based on expansion state
const columnsToShow = hiddenColumnsExpanded ? [...visible, ...hidden] : visible;
```

### `FeedLayout.tsx`

**Purpose**: Layout wrapper handling responsive design, chat sidebar, pipeline controls.

**Structure**:

- Desktop: Side-by-side layout with chat sidebar
- Mobile: Overlay sidebar, full-width table
- Pipeline controls (admin only) above table

**Table Integration**: Passes through all table props to `ParentTable`, computes pagination from API response

### `filters-types.ts`

**Purpose**: Filter system integration with backend schema. Simplified to remove redundancy.

**Key Functions**:

- `loadDynamicFilterConfig(authContext)` - Fetches filter schema from backend
- `getFilterFieldConfig(fieldName)` - Returns config or null (no fallbacks)
- Backend integration via `getFilterOperations()` from `schema-client.ts`

**Philosophy**: Backend schema is single source of truth. No frontend fallbacks.

**Usage**: Used by `FilterDisplay` component for rendering filter UI

## Filter System Documentation

### Overview

The filter system provides a comprehensive, backend-driven approach to filtering job data. All filter definitions, validation rules, and available operations are centralized in the backend schema (`endflow/filters/schema.json`), ensuring consistency across the application.

### Architecture

**Backend Schema → Frontend Components**
```
schema.json → getFilterOperations() → FilterDisplay → URL Parameters → API Calls
```

### Core Components

#### `FilterDisplay.tsx`
- **Purpose**: Renders individual filter UI components
- **Features**: Dynamic field selection, operator dropdowns, type-appropriate value inputs
- **Validation**: Uses backend schema for client-side validation hints
- **State**: Manages individual filter state and change propagation

#### `urlFilterUtils.ts`
- **Purpose**: URL state synchronization utilities
- **Key Functions**:
  - `filtersToURLParams()` - Convert filters to URL search parameters
  - `urlParamsToFilters()` - Parse URL parameters back to filters
  - `mergeFilters()` - Combine auto-injected and user filters
  - `buildFilterURL()` - Generate complete URLs with filter parameters

### Filter Types and Usage

#### Filter Object Structure
```typescript
interface EditableFilter {
  name: string;        // Field name (matches backend schema)
  operator: string;    // Operation (eq, contains, gte, etc.)
  value: string | number | boolean; // Filter value
  type?: 'search' | 'AI' | 'criteria'; // Filter source
}
```

#### Common Filter Patterns

**Text Filters** (company, location, description):
```typescript
{ name: "company", operator: "contains", value: "Google" }
{ name: "vec_text", operator: "contains", value: "Software Engineer Position" }
```

**Choice Filters** (experience_level, type_id):
```typescript
{ name: "experience_level", operator: "eq", value: "SE" }
{ name: "type_id", operator: "eq", value: 1 }
```

**Boolean Filters** (has_remote, include_agencies):
```typescript
{ name: "has_remote", operator: "eq", value: true }
```

**Numeric Filters** (salary, company size, dates):
```typescript
{ name: "min_salary", operator: "gte", value: 100000 }
{ name: "max_age", operator: "lte", value: 30 }
```

### Auto-injected Filters

Certain filters are automatically applied by the backend to ensure consistent behavior:

- `page_size` - Results per page (default: 20)
- `exclude_expired` - Hide expired job postings (always true)
- `country_code` - Country filter (default: "US")
- `include_agencies` - Include agency postings (default: false)

**Note**: `salary_currency` is NOT auto-injected - users must set this manually if needed.

### URL State Management

Filters are synchronized with URL parameters for bookmarkable searches:

**URL Format**: `?filter[field][operator]=value`

**Examples**:
- `/jobs?filter[company][contains]=Google`
- `/jobs?filter[has_remote][eq]=true&filter[experience_level][eq]=SE`

**Implementation in Components**:
```typescript
// Get filters from URL
const searchParams = useSearchParams();
const urlFilters = urlParamsToFilters(searchParams);

// Update URL when filters change
const updateURL = (newFilters: EditableFilter[]) => {
  const params = filtersToURLParams(newFilters);
  router.replace(`${pathname}?${params.toString()}`);
};
```

### Validation

**Backend Validation**: All filters are validated server-side using schema rules
**Frontend Validation**: Optional client-side hints using backend validation rules

**vec_text Validation Example**:
```typescript
// Backend rules enforced on frontend
const validateVecText = (value: string) => {
  if (value.length < 6) return 'Must be at least 6 characters';
  if (!value.toLowerCase().includes('job') && !value.toLowerCase().includes('position')) {
    return 'Must contain "job" or "position"';
  }
  return null;
};
```

### Adding New Filters

**To add a new filter field**:

1. **Add to Backend Schema** (`endflow/filters/schema.json`):
```json
{
  "new_field": {
    "name": "new_field",
    "label": "New Field",
    "type": "text",
    "description": "New field description",
    "operators": ["eq", "contains"],
    "default_operator": "contains",
    "llm_allowed": true,
    "auto_injected": false
  }
}
```

2. **Frontend automatically picks up the change** - No frontend code changes needed!
3. **FilterDisplay renders the new field** - Dynamic dropdown populated from schema
4. **API handles the new parameter** - Backend validates and processes automatically

### Development Tools

**Filter Debug Utilities**:
```typescript
// Log current filter state (development only)
filterDebugUtils.logFilterState(filters, searchParams);

// Test filter conversion
filterDebugUtils.testConversion(filters);
```

**Developer Console**:
- Filter state logging in development mode
- URL parameter debugging
- Round-trip conversion testing

### Best Practices

1. **Always use backend schema** - Don't hardcode filter configurations
2. **Handle empty states gracefully** - Show helpful UI when no filters applied
3. **Validate client-side** - Use backend rules for immediate user feedback  
4. **Sync with URL** - Make searches bookmarkable and shareable
5. **Type safety** - Use TypeScript interfaces for filter objects
6. **Performance** - Debounce filter changes for better UX

### Common Patterns

**Job Browsing Page** (`/jobs`):
- Auto-injected filters for base filtering
- URL state management for bookmarkable searches
- Dynamic filter panel with add/remove functionality

**Data Feed Pages** (`/[feedId]`):
- Filters stored in backend data feed records
- AI-powered filter generation from natural language
- Real-time filter updates with data refreshing

### `types.tsx`

**Purpose**: Core type definitions and cell rendering logic.

**Key Types**:

- `DisplayColumn` - Union of all column types (StringColumn, NumberColumn, etc.)
- `ColumnDataMap` - Maps column type to data shape
- `ColumnType` - String literal union of supported types

**Main Function**: `returnColumn(type, data, table?)`

- Takes column type + data, returns rendered React element
- `table=true` wraps in `<td>`, `table=false` returns content only
- Delegates to specific cell components (StringCell, LinkedCell, etc.)

## Component Interactions

### Schema-Driven Pipeline

```
Backend Schema (schema.json)
  ↓ (via schema-client.ts)
dynamic-column-builder.tsx (getTableColumns)
  ↓ (DisplayColumn[])
ParentTable.tsx (orchestrates)
  ↓ (displayColumns prop)
EditTable.tsx (renders with TanStack)
  ↓ (calls returnColumn for each cell)
types.tsx (renders individual cells)
```

### Data Flow

```
Raw API Data → extractFieldValue() → formatColumnData() → DisplayColumn.columnData → returnColumn() → Rendered Cell
```

### Filter Integration

```
Backend Schema → filters-types.ts → FilterDisplay.tsx → FeedSchema.tsx → ParentTable (activeFilters) → dynamic-column-builder.tsx
```

### State Management

- **ParentTable**: `displayColumns` state from async `getTableColumns()`
- **EditTable**: UI state (hover, editing, drag), receives data via props
- **FeedLayout**: Layout state (sidebar, mobile menu)
- **No global state** - everything flows through props

## Adding New Column Types

1. **Add to `types.tsx`**:
   - Add to `ColumnDataMap` type
   - Add to `ColumnType` union
   - Add case in `returnColumn()`
   - Create cell component if needed

2. **Update `dynamic-column-builder.tsx`**:
   - Add to `determineColumnType()` mapping
   - Handle formatting in `formatColumnData()`

3. **Backend schema**: Add type to schema.json with proper `available_operations`

## Key Design Principles

- **Backend Schema Authority**: All column/filter configs from backend, no frontend fallbacks
- **Async Column Building**: Columns fetched dynamically based on data + context
- **Type Safety**: Strong TypeScript types for all column data shapes
- **Separation of Concerns**: Builder creates, ParentTable orchestrates, EditTable renders
- **Responsive**: Mobile/desktop layouts handled at FeedLayout level
- **Extensible**: New column types added without touching existing logic
