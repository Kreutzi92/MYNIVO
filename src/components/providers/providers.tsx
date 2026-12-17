"use client";
import { ThemeProvider } from "next-themes";
import { MotionConfig } from "motion/react";
import { Toaster } from "sonner";

export function Providers({ children, reducedMotion }: { children: React.ReactNode; reducedMotion?: boolean }) {
  return (
    <ThemeProvider attribute="class" defaultTheme="system" enableSystem disableTransitionOnChange>
      <MotionConfig reducedMotion={reducedMotion ? "always" : "user"}>
        {children}
        <Toaster position="top-center" toastOptions={{ classNames: { toast: "glass-pop !rounded-2xl !bg-[var(--pop)] !border-[var(--card-edge)] !text-fg !shadow-pop" } }} />
      </MotionConfig>
    </ThemeProvider>
  );
}
