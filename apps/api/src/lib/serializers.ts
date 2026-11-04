import type {
  Business,
  Contact,
  Conversation,
  Membership,
  Message,
  Template,
  User,
  WhatsAppAccount,
} from "@prisma/client";
import type {
  AuthUser,
  BusinessDetail,
  BusinessSummary,
  Contact as ContactDto,
  ConversationDetail,
  ConversationStatus,
  ConversationSummary,
  Message as MessageDto,
  MessageDirection,
  MessageStatus,
  Role,
  Template as TemplateDto,
  TemplateCategory,
  TemplateStatus,
  WhatsAppAccountSummary,
  WhatsAppStatus,
} from "@alyph/shared";

export function toAuthUser(
  user: Pick<User, "id" | "email" | "name">,
): AuthUser {
  return { id: user.id, email: user.email, name: user.name };
}

export function toBusinessSummary(
  membership: Membership & { business: Business },
): BusinessSummary {
  return {
    id: membership.business.id,
    name: membership.business.name,
    slug: membership.business.slug,
    timezone: membership.business.timezone,
    role: membership.role as Role,
  };
}

export function toWhatsAppSummary(
  account: WhatsAppAccount | null,
): WhatsAppAccountSummary | null {
  if (!account) return null;

  return {
    id: account.id,
    businessId: account.businessId,
    phoneNumberId: account.phoneNumberId,
    wabaId: account.wabaId,
    displayName: account.displayName,
    status: account.status as WhatsAppStatus,
    hasAccessToken: Boolean(account.accessToken),
    verifyToken: account.verifyToken,
    updatedAt: account.updatedAt.toISOString(),
  };
}

type BusinessWithCounts = Business & {
  whatsappAccount: WhatsAppAccount | null;
  _count: { contacts: number; conversations: number; templates: number };
};

export function toBusinessDetail(
  business: BusinessWithCounts,
  role: Role,
): BusinessDetail {
  return {
    id: business.id,
    name: business.name,
    slug: business.slug,
    timezone: business.timezone,
    role,
    createdAt: business.createdAt.toISOString(),
    whatsapp: toWhatsAppSummary(business.whatsappAccount),
    counts: {
      contacts: business._count.contacts,
      conversations: business._count.conversations,
      templates: business._count.templates,
    },
  };
}

export function toContact(contact: Contact): ContactDto {
  return {
    id: contact.id,
    businessId: contact.businessId,
    waId: contact.waId,
    name: contact.name,
    email: contact.email,
    company: contact.company,
    notes: contact.notes,
    createdAt: contact.createdAt.toISOString(),
    updatedAt: contact.updatedAt.toISOString(),
  };
}

export function toMessage(message: Message): MessageDto {
  return {
    id: message.id,
    conversationId: message.conversationId,
    direction: message.direction as MessageDirection,
    type: message.type,
    body: message.body,
    status: message.status as MessageStatus,
    waMessageId: message.waMessageId,
    error: message.error,
    createdAt: message.createdAt.toISOString(),
  };
}

type ConversationWithRelations = Conversation & {
  contact: Contact;
  messages: Message[];
};

export function toConversationSummary(
  conversation: ConversationWithRelations,
): ConversationSummary {
  const lastMessage = conversation.messages[0] ?? null;

  return {
    id: conversation.id,
    status: conversation.status as ConversationStatus,
    unreadCount: conversation.unreadCount,
    lastMessageAt: conversation.lastMessageAt.toISOString(),
    createdAt: conversation.createdAt.toISOString(),
    contact: {
      id: conversation.contact.id,
      waId: conversation.contact.waId,
      name: conversation.contact.name,
      company: conversation.contact.company,
    },
    lastMessage: lastMessage ? toMessage(lastMessage) : null,
  };
}

export function toConversationDetail(
  conversation: ConversationWithRelations,
): ConversationDetail {
  return {
    ...toConversationSummary({
      ...conversation,
      messages: conversation.messages.slice(-1),
    }),
    messages: conversation.messages.map(toMessage),
  };
}

export function toTemplate(template: Template): TemplateDto {
  return {
    id: template.id,
    businessId: template.businessId,
    name: template.name,
    category: template.category as TemplateCategory,
    language: template.language,
    body: template.body,
    status: template.status as TemplateStatus,
    createdAt: template.createdAt.toISOString(),
    updatedAt: template.updatedAt.toISOString(),
  };
}
