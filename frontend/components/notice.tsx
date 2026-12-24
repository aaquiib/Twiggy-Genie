import { Icon } from "./icon";

/** An error message, read out by screen readers when it appears. */
export function Notice({ children, action }: { children: React.ReactNode; action?: React.ReactNode }) {
  return (
    <div
      role="alert"
      className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-lg bg-chilli-soft px-3 py-2 text-chilli"
    >
      <Icon name="warning" />
      <p className="min-w-0 flex-1 basis-40">{children}</p>
      {action}
    </div>
  );
}
