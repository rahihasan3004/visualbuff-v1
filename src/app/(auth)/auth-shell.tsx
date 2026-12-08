import type { ReactNode } from "react";
import { AsciiField } from "@/components/ascii-field";
import { LogoMark } from "@/components/site-header";
import { getBrand } from "@/lib/settings";

// Log in / sign up: one framed card, the form on the left and a live ASCII field on the right (hidden on phones).
export async function AuthShell({ children }: { children: ReactNode }) {
  const brand = await getBrand();
  return (
    <div className="px-3 py-8 sm:px-6 sm:py-14">
      <div className="mx-auto grid max-w-6xl overflow-hidden rounded-[1.75rem] border border-white/15 bg-[#0b0b0c] shadow-[0_40px_120px_-40px_rgb(0_0_0/0.9)] md:min-h-[640px] md:grid-cols-[minmax(0,26rem)_1fr]">
        <div className="flex flex-col justify-center px-6 py-12 sm:px-12">
          <LogoMark logo={brand.logo} size={28} />
          <div className="mt-8">{children}</div>
        </div>
        <div className="relative hidden md:block">
          <AsciiField className="absolute inset-0 h-full w-full" />
        </div>
      </div>
    </div>
  );
}
