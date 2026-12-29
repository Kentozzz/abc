import { LoaderCircle } from "lucide-react";

import { Button } from "@/components/ui/button";

export function LoadingMessage() {
  return (
    <p
      role="status"
      className="flex items-center justify-center gap-2 py-16 text-sm text-muted-foreground"
    >
      <LoaderCircle className="size-4 animate-spin" />
      読み込み中…
    </p>
  );
}

export function ErrorMessage({
  children,
  onRetry,
}: {
  children: React.ReactNode;
  onRetry?: () => void;
}) {
  return (
    <div
      role="alert"
      className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-500/30 dark:bg-red-500/10 dark:text-red-300"
    >
      <p className="min-w-0">{children}</p>
      {onRetry && (
        <Button type="button" variant="outline" size="sm" onClick={onRetry}>
          再読み込み
        </Button>
      )}
    </div>
  );
}
