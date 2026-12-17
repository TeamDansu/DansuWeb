type PaginationProps = {
  page: number;
  displayPage?: number;
  loading: boolean;
  label: string;
  onPageChange: (page: number) => void;
} & ({ totalPages: number; hasMore?: never } | { totalPages?: never; hasMore: boolean });

export default function Pagination({
  page, displayPage = page, totalPages, hasMore, loading, label, onPageChange,
}: PaginationProps) {
  const canGoNext = totalPages === undefined ? hasMore : page < totalPages;
  return (
    <nav className="admin-users__pagination" aria-label={label}>
      <button type="button" aria-label="Previous page" disabled={loading || page <= 1}
        onClick={() => onPageChange(page - 1)}>&lt;</button>
      <span>{totalPages === undefined ? `Page ${displayPage}` : `${displayPage} / ${Math.max(totalPages, 1)}`}</span>
      <button type="button" aria-label="Next page" disabled={loading || !canGoNext}
        onClick={() => onPageChange(page + 1)}>&gt;</button>
    </nav>
  );
}
