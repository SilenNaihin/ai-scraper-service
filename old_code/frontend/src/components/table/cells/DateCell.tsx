interface DateCellProps {
  date: Date | string | null | undefined;
}

export default function DateCell({ date }: DateCellProps) {
  const formatDate = (dateValue: Date | string | null | undefined) => {
    if (!dateValue) return '';

    try {
      const dateObj =
        typeof dateValue === 'string' ? new Date(dateValue) : dateValue;
      return dateObj.toLocaleDateString();
    } catch {
      return String(dateValue);
    }
  };

  return (
    <div className="flex items-center justify-center px-2 py-2 text-center">
      <span className="text-sm">{formatDate(date)}</span>
    </div>
  );
}
