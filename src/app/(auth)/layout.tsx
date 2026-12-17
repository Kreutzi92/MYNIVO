import { Logo } from "@/components/brand/logo";

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col items-center justify-center px-5 py-10">
      <div className="mb-8"><Logo /></div>
      <main className="w-full max-w-[400px]">{children}</main>
      <p className="mt-10 text-center text-[12px] text-muted">Dein Leben. Euer Alltag. Alles im Blick.</p>
    </div>
  );
}
