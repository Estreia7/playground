import { IconChevron } from "../ui/art";

/* The rest of a player's page: one card of lines that open. Each closed line
   still says the gist of what is inside, so most people never need to. */

export function Folds({ children }: { children: React.ReactNode }) {
  return <div className="mb-6 divide-y divide-pd-line overflow-hidden rounded-2xl border border-pd-line bg-pd-card">{children}</div>;
}

export function Fold({ title, hint, open = false, children }: { title: string; hint?: string; open?: boolean; children: React.ReactNode }) {
  return (
    <details className="group" open={open}>
      <summary className="flex min-h-14 cursor-pointer list-none items-center gap-3 px-4 py-2 active:bg-pd-sunken [&::-webkit-details-marker]:hidden">
        <h2 className="shrink-0 font-bold">{title}</h2>
        <span className="min-w-0 flex-1 truncate text-right text-sm text-pd-muted group-open:invisible">{hint}</span>
        <IconChevron size={18} className="shrink-0 text-pd-muted transition-transform group-open:rotate-180 motion-reduce:transition-none" />
      </summary>
      <div className="px-4 pb-4 pt-1">{children}</div>
    </details>
  );
}
