"use client";

import { useState, useSyncExternalStore } from "react";
import { useRouter } from "next/navigation";
import { useTheme } from "next-themes";
import Header from "@/components/Header";
import { SettingsView, type ThemeChoice } from "@/components/settings/SettingsView";
import { useAuth } from "@/lib/auth-context";

const subscribeNoop = () => () => {};

export default function SettingsPage() {
  const { session, logout, switchChild } = useAuth();
  const { theme, setTheme } = useTheme();
  const router = useRouter();

  // The stored theme is only known in the browser: the server render (and the
  // hydration pass) assume "system", like the sidebar's theme button.
  const mounted = useSyncExternalStore(subscribeNoop, () => true, () => false);
  const choice: ThemeChoice = mounted && (theme === "light" || theme === "dark") ? theme : "system";

  const [loggingOut, setLoggingOut] = useState(false);
  const [switching, setSwitching] = useState<string | null>(null);
  const [switchError, setSwitchError] = useState<string | null>(null);

  const handleLogout = async () => {
    setLoggingOut(true);
    try {
      await logout();
      router.push("/login");
    } catch {
      // Still signed in: give the button back so it can be tried again.
      setLoggingOut(false);
    }
  };

  const handleSwitch = async (id: string) => {
    setSwitching(id);
    setSwitchError(null);
    try {
      await switchChild(id);
    } catch (err) {
      setSwitchError(err instanceof Error ? err.message : "Changement impossible");
    } finally {
      setSwitching(null);
    }
  };

  return (
    <>
      <Header title="Réglages" />
      <SettingsView
        session={session}
        theme={choice}
        onThemeChange={setTheme}
        switching={switching}
        switchError={switchError}
        onSwitchChild={handleSwitch}
        loggingOut={loggingOut}
        onLogout={handleLogout}
      />
    </>
  );
}
