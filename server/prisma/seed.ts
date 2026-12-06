import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";

const prisma = new PrismaClient();

const minutesAgo = (minutes: number) => new Date(Date.now() - minutes * 60_000);

type SeedMessage = {
  direction: "INBOUND" | "OUTBOUND";
  body: string;
  status: string;
  minutes: number;
};

type SeedConversation = {
  contact: {
    waId: string;
    name: string;
    company?: string;
    notes?: string;
  };
  status: string;
  unreadCount: number;
  messages: SeedMessage[];
};

async function main() {
  const email = "demo@alyph.app";
  const existing = await prisma.user.findUnique({ where: { email } });

  if (existing) {
    console.log("Demo data already exists. Run `npm run db:reset` to recreate it.");
    return;
  }

  const passwordHash = await bcrypt.hash("alyph1234", 12);

  const business = await prisma.business.create({
    data: {
      name: "Acme Coffee Roasters",
      slug: "acme-coffee-roasters",
      timezone: "Africa/Nairobi",
      whatsappAccount: {
        create: {
          displayName: "Acme Coffee",
          status: "DEMO",
          verifyToken: "alyph-dev-verify-token",
        },
      },
      memberships: {
        create: {
          role: "OWNER",
          user: {
            create: {
              email,
              name: "Amina Yusuf",
              passwordHash,
            },
          },
        },
      },
      templates: {
        create: [
          {
            name: "order_update",
            category: "UTILITY",
            language: "en_US",
            status: "APPROVED",
            body: "Hi {{1}}, your order {{2}} is on the way and should arrive by {{3}}.",
          },
          {
            name: "welcome_offer",
            category: "MARKETING",
            language: "en_US",
            status: "APPROVED",
            body: "Welcome to Acme Coffee, {{1}}! Enjoy 10% off your first order with code {{2}}.",
          },
          {
            name: "abandoned_cart",
            category: "MARKETING",
            language: "en_US",
            status: "PENDING",
            body: "Hi {{1}}, you left {{2}} in your cart. Reply here and we will help you finish your order.",
          },
        ],
      },
    },
  });

  const conversations: SeedConversation[] = [
    {
      contact: {
        waId: "254712345678",
        name: "Grace Mwangi",
        company: "Mwangis Bakery",
        notes: "Prefers morning deliveries. Orders the house blend every two weeks.",
      },
      status: "OPEN",
      unreadCount: 2,
      messages: [
        {
          direction: "OUTBOUND",
          body: "Hi Grace! Thanks for reaching out to Acme Coffee. How can we help?",
          status: "READ",
          minutes: 62,
        },
        {
          direction: "INBOUND",
          body: "Hi! Do you deliver to Westlands?",
          status: "DELIVERED",
          minutes: 40,
        },
        {
          direction: "INBOUND",
          body: "I'd like 5kg of the house blend if you do.",
          status: "DELIVERED",
          minutes: 38,
        },
      ],
    },
    {
      contact: {
        waId: "254723456789",
        name: "Daniel Ochieng",
        company: "The Daily Grind",
        notes: "Monthly wholesale account.",
      },
      status: "PENDING",
      unreadCount: 0,
      messages: [
        {
          direction: "INBOUND",
          body: "Morning! Can I change this week's order to 12kg?",
          status: "DELIVERED",
          minutes: 220,
        },
        {
          direction: "OUTBOUND",
          body: "Morning Daniel — absolutely. I've updated it to 12kg. Delivery is still Thursday.",
          status: "DELIVERED",
          minutes: 200,
        },
        {
          direction: "INBOUND",
          body: "Perfect, thank you!",
          status: "DELIVERED",
          minutes: 190,
        },
      ],
    },
    {
      contact: {
        waId: "254734567890",
        name: "Fatima Noor",
        company: "Noor Cafe",
        notes: "New lead from the Instagram campaign.",
      },
      status: "OPEN",
      unreadCount: 1,
      messages: [
        {
          direction: "OUTBOUND",
          body: "Hi Fatima, thanks for your interest in wholesale pricing!",
          status: "DELIVERED",
          minutes: 1500,
        },
        {
          direction: "INBOUND",
          body: "Could you share the price list for 20kg+ per month?",
          status: "DELIVERED",
          minutes: 90,
        },
      ],
    },
    {
      contact: {
        waId: "254745678901",
        name: "Brian Kimani",
      },
      status: "CLOSED",
      unreadCount: 0,
      messages: [
        {
          direction: "INBOUND",
          body: "My order arrived this morning. The beans smell incredible.",
          status: "DELIVERED",
          minutes: 2900,
        },
        {
          direction: "OUTBOUND",
          body: "That's great to hear, Brian. Enjoy! Ping us any time you need a refill.",
          status: "READ",
          minutes: 2880,
        },
      ],
    },
    {
      contact: {
        waId: "254756789012",
        name: "Sarah Wanjiku",
        company: "Wanjiku Events",
        notes: "Catering enquiry for a 120-person event.",
      },
      status: "OPEN",
      unreadCount: 0,
      messages: [
        {
          direction: "INBOUND",
          body: "Hi, do you supply coffee for events? We have 120 guests on the 18th.",
          status: "DELIVERED",
          minutes: 480,
        },
        {
          direction: "OUTBOUND",
          body: "Hi Sarah! Yes we do. I'll send over our event packages shortly.",
          status: "SENT",
          minutes: 470,
        },
      ],
    },
  ];

  for (const item of conversations) {
    const contact = await prisma.contact.create({
      data: {
        businessId: business.id,
        waId: item.contact.waId,
        name: item.contact.name,
        company: item.contact.company,
        notes: item.contact.notes,
      },
    });

    const lastMessage = item.messages[item.messages.length - 1];

    await prisma.conversation.create({
      data: {
        businessId: business.id,
        contactId: contact.id,
        status: item.status,
        unreadCount: item.unreadCount,
        lastMessageAt: minutesAgo(lastMessage.minutes),
        createdAt: minutesAgo(item.messages[0].minutes + 5),
        messages: {
          create: item.messages.map((message) => ({
            businessId: business.id,
            direction: message.direction,
            type: "text",
            body: message.body,
            status: message.status,
            createdAt: minutesAgo(message.minutes),
          })),
        },
      },
    });
  }

  console.log("Seeded Alyph demo data.");
  console.log("  Email:    demo@alyph.app");
  console.log("  Password: alyph1234");
}

main()
  .catch((error) => {
    console.error(error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
