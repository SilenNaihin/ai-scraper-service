import { Badge } from '@/components/ui/badge';
import { Check, X } from 'lucide-react';

interface BooleanCellProps {
  value: boolean;
}

export default function BooleanCell({ value }: BooleanCellProps) {
  return (
    <div className="flex items-center justify-center px-2 py-2">
      <Badge
        variant="secondary"
        className={
          value
            ? 'bg-green-100 text-green-800 border-green-200 hover:bg-green-200'
            : 'bg-red-100 text-red-800 border-red-200 hover:bg-red-200'
        }
      >
        {value ? <Check className="w-3 h-3" /> : <X className="w-3 h-3" />}
      </Badge>
    </div>
  );
}
