"use client";

import { useEffect } from "react";
import { create } from "zustand";
import { isInstalledApp } from "@/lib/pwa";

interface InstallPrompt extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

export const useInstallPrompt = create<{ event: InstallPrompt | null; installed: boolean }>(() => ({ event: null, installed: false }));

export function useInstallDetected() {
  return useInstallPrompt((state) => state.installed) || isInstalledApp();
}

export function useCaptureInstallPrompt() {
  useEffect(() => {
    const capture = (event: Event) => {
      event.preventDefault();
      useInstallPrompt.setState({ event: event as InstallPrompt });
    };
    const installed = () => useInstallPrompt.setState({ event: null, installed: true });
    window.addEventListener("beforeinstallprompt", capture);
    window.addEventListener("appinstalled", installed);
    return () => {
      window.removeEventListener("beforeinstallprompt", capture);
      window.removeEventListener("appinstalled", installed);
    };
  }, []);
}

export async function requestInstall() {
  const { event } = useInstallPrompt.getState();
  if (!event) return;
  useInstallPrompt.setState({ event: null });
  try {
    await event.prompt();
    if ((await event.userChoice).outcome === "accepted") useInstallPrompt.setState({ installed: true });
  } catch {
    // The installation steps stay visible if the browser declines the prompt.
  }
}
