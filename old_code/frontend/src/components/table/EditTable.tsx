import React, { useMemo, useRef, useState } from 'react';
import {
  LuCheck,
  LuGripVertical,
  LuPencil,
  LuTextSearch,
  LuX,
} from 'react-icons/lu';
import tw from 'tailwind-styled-components';
import { DisplayColumn, returnColumn } from './types';
import {
  getCoreRowModel,
  useReactTable,
  ColumnDef,
} from '@tanstack/react-table';

interface EditTableProps {
  displayColumns: DisplayColumn[];
  trSettings?: { globalLinks: string[] };
  isLoading?: boolean;
  customNoResultsIcon?: React.ReactNode;
  customNoResultsText?: React.ReactNode | string;
  selectedRows?: { [page: number]: Set<string> };
  setSelectedRows?: React.Dispatch<
    React.SetStateAction<{ [page: number]: Set<string> }>
  >;
  currentPage?: number;

  rawData?: any[];
  noSelectedFields?: boolean;
  isEditing?: boolean;
  onColumnRename?: (columnIndex: number, newName: string) => void;
  onColumnReorder?: (fromIndex: number, toIndex: number) => void;
  highlightedRowIndex?: number; // Index of the row that should be highlighted (active card)
  rejectedRowIndexes?: Set<number>; // Set of rejected row indexes
  isLastRowRejected?: boolean; // Whether the last row was rejected (for red styling)
  roundedTable?: boolean; // Use rounded border styling
  hiddenColumnsExpanded?: boolean; // Controlled from parent
}

interface TableRow {
  id: string;
  rowIndex: number;
  [key: string]: any;
}

const EditTable: React.FC<EditTableProps> = ({
  displayColumns,
  trSettings,
  isLoading = false,
  customNoResultsIcon,
  customNoResultsText,
  selectedRows = {},
  setSelectedRows,
  currentPage = 0,
  rawData = [],
  noSelectedFields = false,
  isEditing = false,
  onColumnRename,
  onColumnReorder,
  highlightedRowIndex,
  rejectedRowIndexes = new Set(),
  isLastRowRejected = false,
  roundedTable = false,
  hiddenColumnsExpanded = false,
}) => {
  const [rowHover, setRowHover] = useState<number | null>(null);
  const [editingColumn, setEditingColumn] = useState<number | null>(null);
  const [editValue, setEditValue] = useState('');
  const [draggedColumn, setDraggedColumn] = useState<number | null>(null);

  const scrollContainerRef = useRef<HTMLDivElement>(null);

  // Prepare data for TanStack Table
  const tableData = useMemo<TableRow[]>(() => {
    if (!displayColumns.length || !displayColumns[0].columnData.length) {
      console.log('No displayColumns or no data in first column');
      return [];
    }

    const rowCount = displayColumns[0].columnData.length;

    const data = Array.from({ length: rowCount }, (_, index) => {
      // Get the ID from the raw data if available
      let rowId = `row-${index}`;

      if (rawData && rawData[index]) {
        rowId = String(rawData[index].id || rowId);
      } else {
        // Try to find an ID column as fallback
        const idColumn = displayColumns.find((c) => c.header.name === 'ID');
        if (idColumn) {
          const id = idColumn.columnData[index];
          if (id) rowId = String(id);
        }
      }

      const row: TableRow = {
        id: rowId,
        rowIndex: index,
      };

      // Add column data to row
      displayColumns.forEach((col, colIndex) => {
        row[`col_${colIndex}`] = col.columnData[index];
      });

      return row;
    });

    return data;
  }, [displayColumns, rawData]);

  // Separate visible and hidden columns
  const { visibleColumns, hiddenColumns } = useMemo(() => {
    const visible: DisplayColumn[] = [];
    const hidden: DisplayColumn[] = [];

    displayColumns.forEach((col) => {
      if (col.isHidden && !col.isFilterActive) {
        hidden.push(col);
      } else {
        visible.push(col);
      }
    });

    return { visibleColumns: visible, hiddenColumns: hidden };
  }, [displayColumns]);

  // Determine which columns to show based on expansion state
  const columnsToShow = useMemo(() => {
    return hiddenColumnsExpanded
      ? [...visibleColumns, ...hiddenColumns]
      : visibleColumns;
  }, [visibleColumns, hiddenColumns, hiddenColumnsExpanded]);

  // Define table columns for TanStack Table
  const tableColumns = useMemo<ColumnDef<TableRow>[]>(() => {
    const cols: ColumnDef<TableRow>[] = [];

    // Add checkbox column if needed
    if (
      !noSelectedFields &&
      setSelectedRows &&
      displayColumns[0]?.columnData.length > 0
    ) {
      cols.push({
        id: 'select',
        header: '',
        cell: ({ row }) => row.original.id, // We'll render this manually
        size: 48,
        meta: {
          isCheckbox: true,
        },
      });
    }

    // Add data columns (only those that should be shown)
    columnsToShow.forEach((col) => {
      const originalIndex = displayColumns.findIndex(
        (origCol) => origCol === col
      );
      cols.push({
        id: `col_${originalIndex}`,
        header: col.header.name,
        accessorKey: `col_${originalIndex}`,
        meta: {
          columnIndex: originalIndex,
          displayColumn: col,
          isHiddenColumn: col.isHidden && !col.isFilterActive,
        },
      });
    });

    // Note: expand/collapse button is now rendered outside the table

    return cols;
  }, [columnsToShow, displayColumns, noSelectedFields, setSelectedRows]);

  const table = useReactTable({
    data: tableData,
    columns: tableColumns,
    getCoreRowModel: getCoreRowModel(),
  });

  const handleCheckboxChange = (
    e: React.ChangeEvent<HTMLInputElement>,
    rowId: string
  ) => {
    if (!setSelectedRows) return;

    e.stopPropagation();

    // Get contact count from raw lead data
    // const lead = rawData[rowIndex];
    // Default to 1 if we can't determine contact count
    // This ensures we at least count the lead itself
    // const contactCount = lead?.contacts?.length || 1;

    if (e.target.checked) {
      setSelectedRows((prev) => {
        // Get or create the Set for the current page
        const currentPageSet = new Set(prev[currentPage] || []);
        currentPageSet.add(rowId);

        return {
          ...prev,
          [currentPage]: currentPageSet,
        };
      });
    } else {
      setSelectedRows((prev) => {
        // Get or create the Set for the current page
        const currentPageSet = new Set(prev[currentPage] || []);
        currentPageSet.delete(rowId);

        return {
          ...prev,
          [currentPage]: currentPageSet,
        };
      });
    }
  };

  const handleColumnEdit = (columnIndex: number) => {
    setEditingColumn(columnIndex);
    setEditValue(displayColumns[columnIndex]?.header.name || '');
  };

  const handleSaveEdit = () => {
    if (editingColumn !== null && onColumnRename) {
      onColumnRename(editingColumn, editValue);
    }
    setEditingColumn(null);
    setEditValue('');
  };

  const handleCancelEdit = () => {
    setEditingColumn(null);
    setEditValue('');
  };

  const handleDragStart = (e: React.DragEvent, columnIndex: number) => {
    setDraggedColumn(columnIndex);
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('text/plain', columnIndex.toString());
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
  };

  const handleDrop = (e: React.DragEvent, targetIndex: number) => {
    e.preventDefault();
    if (
      draggedColumn !== null &&
      draggedColumn !== targetIndex &&
      onColumnReorder
    ) {
      onColumnReorder(draggedColumn, targetIndex);
    }
    setDraggedColumn(null);
  };

  const handleDragEnter = (e: React.DragEvent) => {
    e.preventDefault();
  };

  return (
    <TableContainer
      className={`w-full h-full ${
        roundedTable ? 'border border-gray-200 rounded-lg overflow-hidden' : ''
      }`}
    >
      <div className="relative h-full w-full">
        <div ref={scrollContainerRef} className="overflow-auto h-full">
          <table className="w-full text-sm text-left text-gray-500 border-separate border-spacing-0 ">
            <thead className="bg-gray-50 h-8">
              {table.getHeaderGroups().map((headerGroup) => (
                <tr key={headerGroup.id}>
                  {headerGroup.headers.map((header) => {
                    const meta = header.column.columnDef.meta as any;
                    const isCheckbox = meta?.isCheckbox;
                    const columnIndex = meta?.columnIndex;
                    const displayColumn = meta?.displayColumn;
                    const isHiddenColumn = meta?.isHiddenColumn;

                    if (isCheckbox) {
                      return (
                        <Th
                          key={header.id}
                          $roundedSimpleTable={roundedTable}
                          scope="col"
                          className="w-12 sticky left-0 z-20 bg-white border-r border-t border-b border-gray-200"
                        >
                          <div className="flex items-center justify-center">
                            <span className="sr-only">Select</span>
                          </div>
                        </Th>
                      );
                    }

                    return (
                      <Th
                        key={header.id}
                        $roundedSimpleTable={roundedTable}
                        scope="col"
                        draggable={isEditing}
                        onDragStart={(e: React.DragEvent) =>
                          isEditing && handleDragStart(e, columnIndex)
                        }
                        onDragOver={handleDragOver}
                        onDragEnter={handleDragEnter}
                        onDrop={(e: React.DragEvent) =>
                          isEditing && handleDrop(e, columnIndex)
                        }
                        className={`${
                          draggedColumn === columnIndex
                            ? 'opacity-50 bg-blue-50'
                            : isHiddenColumn
                              ? 'bg-gray-100'
                              : ''
                        } ${isEditing ? 'hover:bg-gray-50' : ''}`}
                        style={{
                          cursor: isEditing ? 'default' : 'inherit',
                          opacity:
                            isHiddenColumn && !hiddenColumnsExpanded ? 0 : 1,
                          transform:
                            isHiddenColumn && !hiddenColumnsExpanded
                              ? 'scaleX(0)'
                              : 'scaleX(1)',
                          width:
                            isHiddenColumn && !hiddenColumnsExpanded
                              ? 0
                              : 'auto',
                          overflow: 'hidden',
                        }}
                      >
                        <div className="flex items-center gap-2 justify-between w-full">
                          <div className="flex items-center gap-2 min-w-0 flex-1">
                            {displayColumn?.header.icon}
                            {isEditing && editingColumn === columnIndex ? (
                              <div className="flex items-center gap-1">
                                <input
                                  type="text"
                                  value={editValue}
                                  onChange={(e) => setEditValue(e.target.value)}
                                  className="px-1 py-0.5 text-sm border border-gray-300 rounded"
                                  autoFocus
                                  onKeyDown={(e) => {
                                    if (e.key === 'Enter') handleSaveEdit();
                                    if (e.key === 'Escape') handleCancelEdit();
                                  }}
                                />
                                <button
                                  onClick={handleSaveEdit}
                                  className="p-0.5 text-green-600 hover:bg-green-50 rounded"
                                >
                                  <LuCheck className="w-3 h-3" />
                                </button>
                                <button
                                  onClick={handleCancelEdit}
                                  className="p-0.5 text-red-600 hover:bg-red-50 rounded"
                                >
                                  <LuX className="w-3 h-3" />
                                </button>
                              </div>
                            ) : (
                              <div className="min-w-0 flex-1">
                                <span className="truncate block">
                                  {displayColumn?.header.name}
                                </span>
                              </div>
                            )}
                          </div>
                          {isEditing && editingColumn !== columnIndex && (
                            <div className="flex items-center gap-1">
                              <button
                                onClick={() => handleColumnEdit(columnIndex)}
                                className="p-1 text-gray-500 hover:text-gray-700 hover:bg-gray-100 rounded"
                              >
                                <LuPencil className="w-3 h-3" />
                              </button>
                              <div className="cursor-move p-1 text-gray-400 hover:text-gray-600">
                                <LuGripVertical className="w-4 h-4" />
                              </div>
                            </div>
                          )}
                        </div>
                      </Th>
                    );
                  })}
                </tr>
              ))}
            </thead>
            <tbody>
              {isLoading ? (
                <tr>
                  <td
                    colSpan={table.getAllColumns().length}
                    className="px-6 py-4 text-center text-gray-500"
                  >
                    Loading...
                  </td>
                </tr>
              ) : tableData.length > 0 ? (
                table.getRowModel().rows.map((row) => {
                  const totalIndex = row.original.rowIndex;
                  const rowId = row.original.id;

                  const isChecked =
                    selectedRows[currentPage]?.has(rowId) || false;

                  const isHighlighted = highlightedRowIndex === totalIndex;
                  const isRejected = rejectedRowIndexes.has(totalIndex);
                  const shouldShowLastRejected =
                    isLastRowRejected && highlightedRowIndex === totalIndex;

                  // Determine row styling based on state
                  let rowClassName = 'cursor-pointer h-full ';

                  if (shouldShowLastRejected) {
                    // Last row rejected - red styling
                    rowClassName +=
                      'bg-red-50 border-l-4 border-red-400 hover:bg-red-100';
                  } else if (isRejected && !isHighlighted) {
                    // Row was rejected (but not currently highlighted) - faded styling
                    rowClassName += 'bg-gray-50 opacity-50 hover:bg-gray-100';
                  } else if (isHighlighted && isRejected) {
                    // Currently highlighted row that is rejected - red styling
                    rowClassName +=
                      'bg-red-100 border-l-4 border-red-500 hover:bg-red-200';
                  } else if (isHighlighted) {
                    // Currently active card row - green styling (not rejected)
                    rowClassName +=
                      'bg-green-100 border-l-4 border-green-500 hover:bg-green-200';
                  } else if (isChecked) {
                    // Selected row styling
                    rowClassName +=
                      'bg-primary-50 border-l-2 border-primary hover:bg-gray-50';
                  } else {
                    // Default styling
                    rowClassName += 'bg-white hover:bg-gray-50';
                  }

                  return (
                    <tr
                      key={row.id}
                      className={`${rowClassName}`}
                      style={{
                        ...(isHighlighted && isRejected
                          ? {
                              backgroundColor: '#FECACA',
                              borderLeft: '4px solid #EF4444',
                            }
                          : isHighlighted
                            ? {
                                backgroundColor: '#DCFCE7',
                                borderLeft: '4px solid #22C55E',
                              }
                            : {}),
                      }}
                      onClick={(e) => {
                        // Skip navigation if clicking on checkbox
                        if (
                          (e.target as HTMLElement).closest('.lead-checkbox')
                        ) {
                          return;
                        }

                        if (trSettings && trSettings.globalLinks.length > 0) {
                          window.open(
                            trSettings.globalLinks[totalIndex],
                            '_blank'
                          );
                        }
                      }}
                      onMouseEnter={() => setRowHover(totalIndex)}
                      onMouseLeave={() => setRowHover(null)}
                    >
                      {row.getVisibleCells().map((cell) => {
                        const meta = cell.column.columnDef.meta as any;
                        const isCheckbox = meta?.isCheckbox;
                        const displayColumn = meta?.displayColumn;
                        const isHiddenColumn = meta?.isHiddenColumn;

                        if (isCheckbox) {
                          return (
                            <td
                              key={cell.id}
                              className="px-4 py-1 border-b border-t border-r border-gray-100 sticky left-0 z-10 bg-white"
                            >
                              <button
                                className="lead-checkbox flex items-center justify-center cursor-pointer"
                                onClick={(e) => e.stopPropagation()}
                              >
                                <input
                                  type="checkbox"
                                  checked={isChecked}
                                  onChange={(e) =>
                                    handleCheckboxChange(e, rowId)
                                  }
                                  className="h-4 w-4 rounded border-gray-300 text-primary focus:ring-primary"
                                />
                              </button>
                            </td>
                          );
                        }

                        // Get the actual row data for this cell
                        const rowData = cell.getValue();

                        if (displayColumn?.columnType === 'link' && rowData) {
                          (rowData as any).hovered = rowHover === totalIndex;
                        }

                        // For hidden columns, render with custom styling
                        if (isHiddenColumn && displayColumn?.columnType) {
                          const cellContent = returnColumn(
                            displayColumn.columnType,
                            rowData as any,
                            false // Get content without td wrapper
                          );

                          return (
                            <td
                              key={cell.id}
                              className="px-4 py-1 border-b border-r last-of-type:border-r-0 bg-gray-50"
                              style={{
                                opacity: !hiddenColumnsExpanded ? 0 : 1,
                                transform: !hiddenColumnsExpanded
                                  ? 'scaleX(0)'
                                  : 'scaleX(1)',
                                width: !hiddenColumnsExpanded ? 0 : 'auto',
                                overflow: 'hidden',
                              }}
                            >
                              {cellContent}
                            </td>
                          );
                        }

                        // Regular columns - get the complete <td> element
                        const cellElement =
                          displayColumn?.columnType &&
                          returnColumn(
                            displayColumn.columnType,
                            rowData as any,
                            true
                          );

                        return (
                          <React.Fragment key={cell.id}>
                            {cellElement}
                          </React.Fragment>
                        );
                      })}
                    </tr>
                  );
                })
              ) : (
                <tr>
                  <td
                    colSpan={table.getAllColumns().length}
                    className="px-6 py-4 text-center"
                  >
                    <div className="flex flex-col items-center justify-center h-full min-h-[200px] text-gray-500">
                      {customNoResultsIcon || (
                        <LuTextSearch className="w-20 h-20 mb-2" />
                      )}
                      <span className="text-2xl">
                        {customNoResultsText || 'No data available'}
                      </span>
                    </div>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {/* Right fade gradient */}
        {/* {isHorizontallyScrollable && !hasScrolledHorizontally && (
          <div
            className="pointer-events-none absolute right-0 top-0 z-20 h-full w-[100px]"
            style={{
              background:
                'linear-gradient(to right, transparent 0%, white 100%)',
            }}
          />
        )} */}

        {/* Scroll indicator */}
        {/* {isHorizontallyScrollable && !hasScrolledHorizontally && (
          <div className="absolute right-2 top-1/2 z-30 flex -translate-y-1/2 transform items-center gap-1 text-xs font-medium text-gray-500">
            <span>scroll</span>
            <LuChevronRight className="h-3 w-3" />
          </div>
        )} */}
      </div>
    </TableContainer>
  );
};

export default EditTable;

const TableContainer = tw.div`
  w-full
  h-full
  flex-grow
`;

interface ThProps {
  $roundedSimpleTable: boolean;
}

const Th = tw.th<ThProps>`
sticky top-0 px-4 py-1  
text-gray-500 font-medium border-r text-nowrap last-of-type:border-r-0
${(p) => (p.$roundedSimpleTable ? 'bg-gray-50' : 'border-t bg-white')}
border-b
border-gray-200
z-20
max-w-xs
overflow-hidden
text-ellipsis
whitespace-nowrap 
`;
