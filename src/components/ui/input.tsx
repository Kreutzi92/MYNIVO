import { cn } from "@/lib/utils";

export const fieldClass =
  "w-full rounded-xl border border-transparent bg-field px-3.5 text-[16px] lg:text-[15px] text-fg placeholder:text-muted/80 outline-none transition focus:border-primary/50 focus:bg-card focus:ring-4 focus:ring-primary/10 aria-[invalid=true]:border-danger/60 disabled:opacity-60";

export function Input({ className, ...props }: React.ComponentProps<"input">) {
  return <input className={cn(fieldClass, "h-11", className)} {...props} />;
}
export function Textarea({ className, ...props }: React.ComponentProps<"textarea">) {
  return <textarea className={cn(fieldClass, "min-h-24 py-3", className)} {...props} />;
}
export function Select({ className, children, ...props }: React.ComponentProps<"select">) {
  return (
    <select className={cn(fieldClass, "h-11 appearance-none bg-size-[16px] bg-position-[right_12px_center] bg-no-repeat pr-9", className)}
      style={{ backgroundImage: "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='%2370757D' stroke-width='2'%3E%3Cpath d='m6 9 6 6 6-6'/%3E%3C/svg%3E\")" }}
      {...props}>
      {children}
    </select>
  );
}
export function Label({ className, ...props }: React.ComponentProps<"label">) {
  return <label className={cn("mb-1.5 block text-[13px] font-medium text-muted", className)} {...props} />;
}
export function Field({ label, error, hint, children, htmlFor, className }: {
  label: string; error?: string; hint?: string; children: React.ReactNode; htmlFor?: string; className?: string;
}) {
  return (
    <div className={className}>
      <Label htmlFor={htmlFor}>{label}</Label>
      {children}
      {error ? <p role="alert" className="mt-1.5 text-[13px] text-danger">{error}</p>
        : hint ? <p className="mt-1.5 text-[12px] text-muted">{hint}</p> : null}
    </div>
  );
}
