"use client";

import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import { safeStorage } from "@/lib/utils";
import type { ChatMessage } from "./protocol";

export interface Thread {
  id: string;
  userId: string;
  title: string;
  createdAt: string;
  updatedAt: string;
  messages: ChatMessage[];
  /** "vendor": a conversation with the vendor's own assistant (cabinet), kept apart from the client's planner */
  persona?: "vendor";
}

interface ChatState {
  threads: Thread[];
  /** the thread each user had open last: coming back to the assistant reopens it */
  active: Record<string, string | null>;
  setActive: (userId: string, threadId: string | null) => void;
  create: (userId: string, firstText: string, persona?: "vendor") => string;
  /** a finished transcript written elsewhere (onboarding) becomes a regular thread and opens next */
  importThread: (userId: string, title: string, messages: ChatMessage[], persona?: "vendor") => string;
  append: (threadId: string, message: ChatMessage) => void;
  remove: (threadId: string) => void;
  clearAll: () => void;
}

const uid = () => `t-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;

export const useChatStore = create<ChatState>()(
  persist(
    (set) => ({
      threads: [],
      active: {},
      setActive: (userId, threadId) => set((s) => ({ active: { ...s.active, [userId]: threadId } })),
      create: (userId, firstText, persona) => {
        const id = uid();
        const ts = new Date().toISOString();
        const title = firstText.trim().replace(/\s+/g, " ").slice(0, 60);
        set((s) => ({
          threads: [{ id, userId, title, createdAt: ts, updatedAt: ts, messages: [], ...(persona && { persona }) }, ...s.threads],
          active: persona ? s.active : { ...s.active, [userId]: id },
        }));
        return id;
      },
      importThread: (userId, title, messages, persona) => {
        const id = uid();
        const ts = new Date().toISOString();
        set((s) => ({
          threads: [{ id, userId, title: title.slice(0, 60), createdAt: ts, updatedAt: ts, messages, ...(persona && { persona }) }, ...s.threads],
          // the vendor's own helper lives in the cabinet: it never becomes the open client thread
          active: persona ? s.active : { ...s.active, [userId]: id },
        }));
        return id;
      },
      append: (threadId, message) =>
        set((s) => ({
          threads: s.threads.map((t) =>
            t.id === threadId ? { ...t, messages: [...t.messages, message], updatedAt: new Date().toISOString() } : t,
          ),
        })),
      remove: (threadId) =>
        set((s) => ({
          threads: s.threads.filter((t) => t.id !== threadId),
          active: Object.fromEntries(Object.entries(s.active).map(([u, id]) => [u, id === threadId ? null : id])),
        })),
      clearAll: () => set({ threads: [], active: {} }),
    }),
    {
      name: "eventus-chats-v1",
      storage: createJSONStorage(() => safeStorage("localStorage")),
      partialize: (s) => ({ threads: s.threads.slice(0, 30), active: s.active }),
    },
  ),
);
