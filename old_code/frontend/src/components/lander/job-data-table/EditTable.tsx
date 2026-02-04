import dynamic from 'next/dynamic';
import { useRouter } from 'next/navigation';
import React, { useState } from 'react';
import { LuTextSearch, LuChevronRight, LuPlus } from 'react-icons/lu';
import tw from 'tailwind-styled-components';
import {
  DisplayColumn,
  TableSchema,
  returnColumn,
} from '@/components/table/types';
import { AnimatedShinyText } from '../../magicui/animated-shiny-text';

interface EditTableProps {
  displayColumns: DisplayColumn[];
  schema?: TableSchema<'table'>;
  trSettings?: { globalLinks: string[] };
  maxHeight?: string;
  heightPx?: number;
  isLoading?: boolean;
  rawData?: any[];
}

const EditTable: React.FC<EditTableProps> = ({
  displayColumns,
  schema,
  trSettings,
  maxHeight,
  heightPx,
  isLoading = false,
  rawData = [],
}) => {
  const router = useRouter();
  const [autoHide, setAutoHide] = useState(true);
  const [rowHover, setRowHover] = useState<number | null>(null);

  const roundedSimpleTable = schema?.type == 'roundedFixed';

  const TableContainerStyles = {
    maxHeight: maxHeight || 'auto',
    height: heightPx ? `${heightPx}px` : '100%',
  };

  const columns = schema?.columns || [];

  return (
    <TableContainer
      style={
        roundedSimpleTable
          ? {
              border: '1px solid #e5e7eb',
              borderRadius: '0.5rem',
              overflow: 'hidden',
              ...TableContainerStyles,
            }
          : TableContainerStyles
      }
    >
      <div className="relative h-full w-full overflow-x-auto">
        <table className="w-full border-separate border-spacing-0 text-left text-sm text-gray-500">
          <thead className="h-10 bg-gray-50">
            <tr>
              {columns.map((colName: any) => {
                const col = displayColumns.find(
                  (c) => c.header.name === colName
                );
                return (
                  <Th
                    $roundedSimpleTable={roundedSimpleTable}
                    key={colName}
                    scope="col"
                  >
                    <div className="flex items-center gap-2">
                      {colName === 'Primary Contact' ||
                      colName === 'ICP Fit %' ? (
                        <>
                          <AnimatedShinyText
                            shimmerWidth={100}
                            className="flex items-center gap-2 font-medium text-gray-500"
                          >
                            {col?.header.icon}
                            {colName}
                          </AnimatedShinyText>
                        </>
                      ) : (
                        <>
                          {col?.header.icon} {colName}
                        </>
                      )}
                    </div>
                  </Th>
                );
              })}
            </tr>
          </thead>
          <tbody>
            {isLoading ? (
              <tr>
                <td
                  colSpan={columns.length}
                  className="px-6 py-4 text-center text-gray-500"
                >
                  Loading...
                </td>
              </tr>
            ) : displayColumns.length > 0 &&
              displayColumns[0].columnData.length > 0 ? (
              displayColumns[0].columnData.map((_: any, totalIndex: any) => {
                return (
                  <tr
                    key={`row-${totalIndex}`}
                    className="h-full cursor-pointer bg-white hover:bg-gray-50"
                    style={{ height: '100px' }}
                    onClick={(e) => {
                      if (trSettings && trSettings.globalLinks.length > 0) {
                        router.push(trSettings.globalLinks[totalIndex]);
                      }
                    }}
                    onMouseEnter={() => setRowHover(totalIndex)}
                    onMouseLeave={() => setRowHover(null)}
                  >
                    {columns.map((colName: any) => {
                      const col = displayColumns.find(
                        (c) => c.header.name === colName
                      );
                      if (col) {
                        // Special handling for "Enrich" column
                        if (
                          colName === 'Primary Contact' ||
                          colName === 'ICP Fit %'
                        ) {
                          // Only render the merged cell on the first row
                          if (totalIndex === 0) {
                            const totalRows =
                              displayColumns[0].columnData.length;
                            return (
                              <td
                                key={`${colName}-merged`}
                                rowSpan={totalRows}
                                className="relative border-b border-r border-gray-100 bg-white px-6 py-4 last-of-type:border-r-0 hover:bg-blue-100"
                              >
                                <div className="flex h-full w-full cursor-pointer items-center justify-center rounded-md transition-colors ">
                                  <LuPlus className="h-6 w-6 text-blue-500" />
                                </div>
                              </td>
                            );
                          }
                          // Skip rendering for subsequent rows
                          return null;
                        }

                        const rowData = col.columnData[totalIndex];
                        if (col.columnType === 'link' && rowData) {
                          (rowData as any).hovered = rowHover === totalIndex;
                        }

                        return (
                          <React.Fragment key={`${colName}-${totalIndex}`}>
                            {returnColumn(col.columnType, rowData, true)}
                          </React.Fragment>
                        );
                      }
                      return null;
                    })}
                  </tr>
                );
              })
            ) : (
              <tr>
                <td colSpan={columns.length} className="px-6 py-4 text-center">
                  <div className="flex h-full min-h-[200px] flex-col items-center justify-center text-gray-500">
                    <LuTextSearch className="mb-2 h-20 w-20" />
                    <span className="text-2xl">No data available</span>
                  </div>
                </td>
              </tr>
            )}
          </tbody>
        </table>

        {/* Right fade gradient */}
        {/* <div
          className="pointer-events-none absolute right-0 top-0 z-20 h-full w-[100px]"
          style={{
            background: 'linear-gradient(to right, transparent 0%, white 100%)',
          }}
        />

        <div className="absolute right-2 top-1/2 z-30 flex -translate-y-1/2 transform items-center gap-1 text-sm font-medium text-gray-500">
          <span>scroll</span> 
          <LuChevronRight className="h-4 w-4" />
        </div> */}
      </div>
    </TableContainer>
  );
};

export default EditTable;

const TableContainer = tw.div`
  border-white
  flex-grow
`;

interface ThProps {
  $roundedSimpleTable: boolean;
}

const Th = tw.th<ThProps>`
sticky top-0 px-6 py-3  
text-gray-500 font-medium border-r text-nowrap last-of-type:border-r-0
${(p) => (p.$roundedSimpleTable ? 'bg-gray-50' : 'border-t bg-white')}
border-b
border-gray-200
z-10
`;
