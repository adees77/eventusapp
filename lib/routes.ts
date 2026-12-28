import { latinSlug } from "@/lib/text/slug";
/**
 * Every in-app URL in one place. Links, redirects and notifications use these instead of
 * string literals, so renaming or restructuring a route is a one-line change.
 */
export type VendorTab = "posts" | "details" | "services" | "reviews";
export type InvitationTab = "design" | "share";
const ADMIN_USERS = "/admin/users";

const q = (params: Record<string, string | number | undefined | null>) => {
  const s = new URLSearchParams(Object.entries(params).flatMap(([k, v]) => (v === undefined || v === null || v === "" ? [] : [[k, String(v)]])));
  const str = s.toString();
  return str ? `?${str}` : "";
};

export const routes = {
  home: "/",
  appStart: "/open",
  install: "/install",
  welcome: "/welcome",
  /** The client landing for everyone, signed in or not («/» sends signed-in users to their home) */
  landing: "/landing",
  /** Admin panel sign-in (served only on admin.eventusai.app, see proxy.ts) */
  adminLogin: "/admin/login",
  welcomeVendor: "/welcome?as=vendor",
  /** Marketing story for vendors (the second landing tab) */
  forVendors: "/for-vendors",
  privacy: "/privacy",
  terms: "/terms",
  /** Public blog: articles about weddings, toys and celebrations */
  blog: "/blog",
  article: (slug: string) => `/blog/${slug}`,
  /** Where Google sign-in (Supabase OAuth) returns */
  authCallback: "/auth/callback",
  onboarding: "/onboarding",
  onboardingVendor: "/onboarding/vendor",
  assistant: "/assistant",
  /** The assistant with a prefilled request */
  ask: (query: string) => `/assistant${q({ q: query })}`,

  // marketplace
  feed: "/vendors",
  /** The feed filtered and/or with a post open */
  feedWith: (params: { category?: string; post?: string }) => `/vendors${q({ post: params.post, category: params.category })}`,
  post: (postId: string) => `/vendors${q({ post: postId })}`,
  vendor: (slug: string, tab?: VendorTab) => `/vendors/${latinSlug(slug)}${tab && tab !== "posts" ? q({ tab }) : ""}`,
  vendorOffers: (slug: string) => `/vendors/${slug}#offers`,
  book: (offerId: string, params: { date?: string | null; qty?: number } = {}) => `/book/${offerId}${q(params)}`,
  checkout: (bookingId: string) => `/checkout/${bookingId}`,

  // chats
  inbox: "/messages",
  /** `draft` pre-fills the message box (e.g. «Узнать цену» → «Сколько стоит …?») */
  chat: (conversationId: string, opts?: { draft?: string }) => `/messages/${conversationId}${q({ draft: opts?.draft })}`,

  // client cabinet
  dashboard: "/dashboard",
  events: "/dashboard#events",
  bookings: "/dashboard/bookings",
  payments: "/dashboard/payments",
  saved: "/dashboard/saved",
  profile: "/dashboard/profile",
  invitations: "/invitations",
  invitation: (id: string, tab?: InvitationTab) => `/invitations/${id}${tab && tab !== "design" ? q({ tab }) : ""}`,
  /** guests and answers of one invitation: a sheet over the invitations list */
  invitationStats: (id: string) => `/invitations${q({ stats: id })}`,
  publicInvitation: (id: string) => `/i/${id}`,
  printInvitation: (id: string) => `/i/${id}${q({ print: 1 })}`,
  /** Prefix of the guest-facing invitation pages (open without an account) */
  publicInvitationPrefix: "/i/",

  // vendor cabinet
  vendorHome: "/vendor",
  vendorAssistant: "/vendor/assistant",
  support: "/support",
  /** the user's own chat with the support team */
  supportChat: "/support/chat",
  vendorCalendar: "/vendor#calendar",
  vendorBookings: "/vendor/bookings",
  vendorFinance: "/vendor/finance",
  vendorProfile: "/vendor/profile",
  /** verification papers inside the vendor profile settings (notifications about verification lead here) */
  vendorDocuments: "/vendor/profile#documents",
  vendorDetails: "/vendor/details",
  vendorServices: "/vendor/services",
  vendorPosts: "/vendor/posts",
  me: "/me",
  meTab: (tab: VendorTab) => `/me${q({ tab })}`,
  create: "/create",
  createPost: "/create/post",
  createService: "/create/service",
  editService: (offerId: string) => `/create/service${q({ id: offerId })}`,

  // admin
  admin: "/admin",
  /** a vendor's verification paper, opened from the panel */
  adminDocumentFile: (docId: string) => `/api/admin/documents/${docId}`,
  adminDisputes: "/admin/disputes",
  adminBookings: "/admin/bookings",
  adminFinance: "/admin/finance",
  adminVerification: "/admin/verification",
  adminComplaints: "/admin/complaints",
  /** The public profile as the panel sees it (the panel lives on its own host, the main site has no admin session) */
  adminVendor: (slug: string, tab?: VendorTab) => `${ADMIN_USERS}/vendors/${latinSlug(slug)}${q({ tab: tab === "posts" ? undefined : tab })}`,
  /** The short public link a vendor pastes into other social networks: eventusai.app/v/name */
  vendorShort: (slug: string) => `/v/${latinSlug(slug)}`,
  adminUsers: ADMIN_USERS,
  adminUsersForRole: (role: "all" | "client" | "vendor") => `${ADMIN_USERS}${q({ role: role === "all" ? undefined : role })}`,
  /** support chats with clients and vendors */
  adminMessages: "/admin/messages",
  adminBroadcasts: "/admin/messages/broadcasts",
  adminBroadcastNew: "/admin/messages/broadcasts/new",
  adminBroadcast: (id: string) => `/admin/messages/broadcasts/${encodeURIComponent(id)}`,
  adminSupportThread: (userId: string) => `/admin/messages/${encodeURIComponent(userId)}`,
  /** a client↔vendor chat as the panel reads it (disputes, bookings) */
  adminChat: (conversationId: string) => `/admin/messages/chat/${encodeURIComponent(conversationId)}`,
  adminPosts: "/admin/posts",
  adminReviews: "/admin/reviews",
  adminSettings: "/admin/settings",
} as const;
