"use client";

import { useEffect } from "react";
import { usePathname, useRouter } from "next/navigation";
import { useAuth } from "@/lib/auth-context";
import Sidebar, { SidebarProvider } from "./Sidebar";
import MobileNav from "./MobileNav";
import { LogoMark } from "./Logo";
import { Spinner } from "./kit";

export default function AppShell({ children }: { children: React.ReactNode }) {
  const { isLoading, isAuthenticated } = useAuth();
  const pathname = usePathname();
  const router = useRouter();
  const isLoginPage = pathname === "/login";
  // Readable without an account (legal notice must be reachable from the login screen).
  const isPublic = isLoginPage || pathname === "/legal";

  useEffect(() => {
    if (isLoading) return;
    if (!isAuthenticated && !isPublic) router.replace("/login");
    if (isAuthenticated && isLoginPage) router.replace("/");
  }, [isLoading, isAuthenticated, isLoginPage, isPublic, router]);

  // Public pages render bare for visitors; signed-in users get them inside the app.
  if (isLoginPage || (isPublic && !isAuthenticated)) return <>{children}</>;

  if (isLoading || !isAuthenticated) {
    return (
      <div className="flex min-h-dvh flex-col items-center justify-center gap-4" aria-busy="true">
        <LogoMark size={36} animated />
        <span className="sc-fade-in text-subtle [animation-delay:400ms]">
          <Spinner size={14} />
        </span>
        <span className="sr-only">Chargement…</span>
      </div>
    );
  }

  return (
    <SidebarProvider>
      <Sidebar />
      {/* Left margin comes from --sb-w in globals.css, the sidebar's own width. */}
      <div className="sc-shell min-h-dvh pb-[calc(3rem+env(safe-area-inset-bottom))] md:pb-0">
        {/* Keyed on the route so each page fades in instead of snapping. */}
        <div key={pathname} className="sc-fade">
          {children}
        </div>
      </div>
      <MobileNav />
    </SidebarProvider>
  );
}
