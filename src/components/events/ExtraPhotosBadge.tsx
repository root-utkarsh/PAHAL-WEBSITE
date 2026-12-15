import { Images } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { formatExtraPhotosLabel } from "@/lib/event-gallery";
import { cn } from "@/lib/utils";

export function ExtraPhotosBadge({
  count,
  className,
}: {
  count?: number;
  className?: string;
}) {
  if (!count || count <= 0) return null;

  return (
    <Badge
      className={cn(
        "z-10 inline-flex items-center gap-1 bg-black/70 text-white backdrop-blur-xs border-none text-xs font-medium hover:bg-black/80",
        className
      )}
    >
      <Images className="h-3 w-3" aria-hidden="true" />
      {formatExtraPhotosLabel(count)}
    </Badge>
  );
}
