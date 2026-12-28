export type BroadcastRole = "all" | "client" | "vendor";
export type BroadcastActivity = "all" | "active" | "inactive";
export type BroadcastDays = 7 | 30 | 90;

export interface BroadcastFilters {
  role: BroadcastRole;
  activity: BroadcastActivity;
  days: BroadcastDays;
  maxPosts: number | null;
  maxRequests: number | null;
}

export interface BroadcastCandidate {
  id: string;
  name: string;
  email: string | null;
  role: Exclude<BroadcastRole, "all">;
  lastActiveAt: string | null;
  posts: number | null;
  requests: number | null;
}

export interface BroadcastSummary {
  id: string;
  text: string;
  createdAt: string;
  sent: number;
  replied: number;
}

export interface BroadcastDetail extends Pick<BroadcastSummary, "id" | "text" | "createdAt"> {
  photos: string[];
  recipients: {
    id: string;
    name: string;
    email: string | null;
    readAt: string | null;
    repliedAt: string | null;
  }[];
}

export async function adminBroadcastRequest<T>(query = "", body?: object): Promise<T> {
  const response = await fetch(`/api/admin/broadcasts${query}`, body ? {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  } : { cache: "no-store" });
  if (!response.ok) throw new Error("Broadcast request failed");
  return response.json() as Promise<T>;
}

export const BROADCAST_PHOTOS_MAX = 3;
export const BROADCAST_PHOTO_LENGTH_MAX = 300_000;
