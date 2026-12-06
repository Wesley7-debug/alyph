/**
 * Types and constants shared by the Alyph API and web app.
 * Keep this package free of framework-specific code.
 */

export const ROLES = ["OWNER", "ADMIN", "AGENT"] as const;
export type Role = (typeof ROLES)[number];

export const CONVERSATION_STATUSES = ["OPEN", "PENDING", "CLOSED"] as const;
export type ConversationStatus = (typeof CONVERSATION_STATUSES)[number];

export const MESSAGE_DIRECTIONS = ["INBOUND", "OUTBOUND"] as const;
export type MessageDirection = (typeof MESSAGE_DIRECTIONS)[number];

export const MESSAGE_STATUSES = [
  "QUEUED",
  "SENT",
  "DELIVERED",
  "READ",
  "FAILED",
] as const;
export type MessageStatus = (typeof MESSAGE_STATUSES)[number];

export const TEMPLATE_CATEGORIES = [
  "MARKETING",
  "UTILITY",
  "AUTHENTICATION",
] as const;
export type TemplateCategory = (typeof TEMPLATE_CATEGORIES)[number];

export const TEMPLATE_STATUSES = [
  "DRAFT",
  "PENDING",
  "APPROVED",
  "REJECTED",
] as const;
export type TemplateStatus = (typeof TEMPLATE_STATUSES)[number];

export const WHATSAPP_STATUSES = [
  "DISCONNECTED",
  "DEMO",
  "CONNECTED",
  "ERROR",
] as const;
export type WhatsAppStatus = (typeof WHATSAPP_STATUSES)[number];

/* ------------------------------------------------------------------ */
/* API envelope                                                        */
/* ------------------------------------------------------------------ */

export interface ApiErrorBody {
  error: {
    message: string;
    code?: string;
    details?: unknown;
  };
}

/* ------------------------------------------------------------------ */
/* Auth                                                                */
/* ------------------------------------------------------------------ */

export interface AuthUser {
  id: string;
  email: string;
  name: string;
}

export interface BusinessSummary {
  id: string;
  name: string;
  slug: string;
  timezone: string;
  role: Role;
}

export interface AuthResponse {
  user: AuthUser;
  businesses: BusinessSummary[];
}

export interface RegisterInput {
  name: string;
  email: string;
  password: string;
  businessName: string;
}

export interface LoginInput {
  email: string;
  password: string;
}

/* ------------------------------------------------------------------ */
/* Businesses                                                          */
/* ------------------------------------------------------------------ */

export interface WhatsAppAccountSummary {
  id: string;
  businessId: string;
  phoneNumberId: string | null;
  wabaId: string | null;
  displayName: string | null;
  status: WhatsAppStatus;
  hasAccessToken: boolean;
  verifyToken: string | null;
  updatedAt: string;
}

export interface BusinessDetail extends BusinessSummary {
  createdAt: string;
  whatsapp: WhatsAppAccountSummary | null;
  counts: {
    contacts: number;
    conversations: number;
    templates: number;
  };
}

export interface UpdateBusinessInput {
  name?: string;
  timezone?: string;
}

export interface UpsertWhatsAppInput {
  phoneNumberId?: string;
  wabaId?: string;
  displayName?: string;
  accessToken?: string;
  verifyToken?: string;
}

/* ------------------------------------------------------------------ */
/* Contacts                                                            */
/* ------------------------------------------------------------------ */

export interface Contact {
  id: string;
  businessId: string;
  waId: string;
  name: string;
  email: string | null;
  company: string | null;
  notes: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface CreateContactInput {
  waId: string;
  name: string;
  email?: string;
  company?: string;
  notes?: string;
}

export interface UpdateContactInput {
  waId?: string;
  name?: string;
  email?: string;
  company?: string;
  notes?: string;
}

/* ------------------------------------------------------------------ */
/* Conversations                                                       */
/* ------------------------------------------------------------------ */

export interface Message {
  id: string;
  conversationId: string;
  direction: MessageDirection;
  type: string;
  body: string;
  status: MessageStatus;
  waMessageId: string | null;
  error: string | null;
  createdAt: string;
}

export interface ConversationContact {
  id: string;
  waId: string;
  name: string;
  company: string | null;
}

export interface ConversationSummary {
  id: string;
  status: ConversationStatus;
  unreadCount: number;
  lastMessageAt: string;
  createdAt: string;
  contact: ConversationContact;
  lastMessage: Message | null;
}

export interface ConversationDetail extends ConversationSummary {
  messages: Message[];
}

export interface SendMessageInput {
  body: string;
}

export interface UpdateConversationInput {
  status: ConversationStatus;
}

/* ------------------------------------------------------------------ */
/* Templates                                                           */
/* ------------------------------------------------------------------ */

export interface Template {
  id: string;
  businessId: string;
  name: string;
  category: TemplateCategory;
  language: string;
  body: string;
  status: TemplateStatus;
  createdAt: string;
  updatedAt: string;
}

export interface CreateTemplateInput {
  name: string;
  category: TemplateCategory;
  language: string;
  body: string;
}

/* ------------------------------------------------------------------ */
/* Dashboard                                                           */
/* ------------------------------------------------------------------ */

export interface DashboardStats {
  contacts: number;
  openConversations: number;
  unreadMessages: number;
  messagesToday: number;
}

export interface ActivityPoint {
  date: string;
  inbound: number;
  outbound: number;
}

export interface DashboardResponse {
  stats: DashboardStats;
  activity: ActivityPoint[];
  recentConversations: ConversationSummary[];
  whatsapp: WhatsAppAccountSummary | null;
}
