import React, { useState } from 'react';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { LuChevronLeft, LuChevronRight } from 'react-icons/lu';
import { formattedInt } from '@/lib/utils';

interface PaginationProps {
  currentPage: number;
  totalPages: number;
  totalItems: number;
  pageSize: number;
  onPageChange: (page: number) => void;
  showPlusSymbol?: boolean;
}

export const SimplePagination: React.FC<PaginationProps> = ({
  currentPage,
  totalPages,
  totalItems,
  pageSize,
  onPageChange,
  showPlusSymbol = false,
}) => {
  const [isDropdownOpen, setIsDropdownOpen] = useState(false);

  const handlePageChange = (newPage: number) => {
    if (newPage >= 1 && newPage <= totalPages) {
      onPageChange(newPage);
      setIsDropdownOpen(false);
    }
  };

  const isFirstPage = currentPage === 1;
  const isLastPage = currentPage === totalPages;

  // Generate page numbers for dropdown (limit to reasonable amount)
  const maxPagesToShow = 100;
  const pagesToShow = Math.min(totalPages, maxPagesToShow);
  const pageNumbers = Array.from({ length: pagesToShow }, (_, i) => i + 1);

  return (
    <nav
      className="flex items-center justify-center gap-2"
      aria-label="Pagination"
    >
      <div className="flex items-center">
        {/* Previous Button */}
        <button
          onClick={() => handlePageChange(currentPage - 1)}
          disabled={isFirstPage}
          className={`p-1.5 rounded-md transition-all duration-200 ${
            isFirstPage
              ? 'text-gray-300 cursor-not-allowed'
              : 'text-gray-600 hover:text-gray-900 hover:bg-gray-50 active:bg-gray-100'
          }`}
          title="Previous page"
          aria-label="Previous page"
        >
          <LuChevronLeft className="w-4 h-4" />
        </button>

        {/* Page Selector Dropdown */}
        <DropdownMenu open={isDropdownOpen} onOpenChange={setIsDropdownOpen}>
          <DropdownMenuTrigger asChild>
            <button className="py-1 px-2 text-sm font-medium text-gray-700 bg-white border border-gray-200 rounded-md hover:bg-gray-50 hover:border-gray-300 focus:outline-none focus:ring-2 focus:ring-accent/20 focus:border-accent transition-all duration-200 flex items-center justify-center">
              {`${formattedInt(currentPage)} of ${formattedInt(
                totalPages
              )}${showPlusSymbol ? '+' : ''}`}
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent className="w-40 max-h-60">
            <DropdownMenuLabel className="text-xs">
              Go to page
            </DropdownMenuLabel>
            <DropdownMenuSeparator />
            <div className="max-h-48 overflow-y-auto">
              {pageNumbers.map((pageNum) => (
                <DropdownMenuItem
                  key={pageNum}
                  className={`cursor-pointer ${
                    pageNum === currentPage
                      ? 'bg-gray-50 text-gray-900 font-medium'
                      : 'text-gray-700'
                  }`}
                  onClick={() => handlePageChange(pageNum)}
                >
                  {pageNum}
                </DropdownMenuItem>
              ))}
              {totalPages > maxPagesToShow && (
                <DropdownMenuItem disabled className="text-gray-400">
                  ... and {totalPages - maxPagesToShow} more
                </DropdownMenuItem>
              )}
            </div>
          </DropdownMenuContent>
        </DropdownMenu>

        {/* Next Button */}
        <button
          onClick={() => handlePageChange(currentPage + 1)}
          disabled={isLastPage}
          className={`p-1.5 rounded-md transition-all duration-200 ${
            isLastPage
              ? 'text-gray-300 cursor-not-allowed'
              : 'text-gray-600 hover:text-gray-900 hover:bg-gray-50 active:bg-gray-100'
          }`}
          title="Next page"
          aria-label="Next page"
        >
          <LuChevronRight className="w-4 h-4" />
        </button>
      </div>
    </nav>
  );
};

export default SimplePagination;
