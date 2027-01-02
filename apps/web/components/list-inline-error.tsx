import { Button } from "@/components/button";

type Props = { message: string; retrying: boolean; onRetry: () => void };

export function ListInlineError({ message, retrying, onRetry }: Props) {
  return (
    <div className="flex flex-wrap items-center gap-3">
      <p role="alert" className="text-sm">{message}</p>
      <Button variant="quiet" onClick={onRetry} disabled={retrying}>
        {retrying ? "Retrying" : "Try again"}
      </Button>
    </div>
  );
}
