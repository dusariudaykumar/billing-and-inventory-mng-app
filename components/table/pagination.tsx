import {
  Pagination,
  PaginationContent,
  PaginationItem,
  PaginationNext,
  PaginationPrevious,
} from '@/components/ui/pagination';
import { generatePaginationItems } from '@/helpers/generatePaginationItems';

type Props = {
  currentPage: number;
  totalPages: number;
  onPageChange: (pageNumber: number) => void;
  showPreviousNext: boolean;
};

export const Paginator: React.FC<Props> = ({
  currentPage,
  totalPages,
  onPageChange,
  showPreviousNext,
}) => {
  return (
    <Pagination>
      <PaginationContent>
        {showPreviousNext && totalPages ? (
          <PaginationItem>
            <PaginationPrevious
              onClick={() => onPageChange(currentPage - 1)}
              disabled={currentPage === 1}
            />
          </PaginationItem>
        ) : null}
        {/* Phone: page numbers do not fit beside Previous and Next, so the page is said in words. */}
        {totalPages ? (
          <li className='whitespace-nowrap px-1 text-sm sm:hidden'>
            Page {currentPage} of {totalPages}
          </li>
        ) : null}
        <li className='hidden sm:block'>
          <ul className='flex flex-row items-center gap-1'>
            {generatePaginationItems(currentPage, totalPages, onPageChange)}
          </ul>
        </li>
        {showPreviousNext && totalPages ? (
          <PaginationItem>
            <PaginationNext
              onClick={() => onPageChange(currentPage + 1)}
              disabled={currentPage === totalPages}
            />
          </PaginationItem>
        ) : null}
      </PaginationContent>
    </Pagination>
  );
};
