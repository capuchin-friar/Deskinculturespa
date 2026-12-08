import { ProductModel } from "./models/product";
import { ServiceModel } from "./models/service";
import { PackageModel } from "./models/package";
import consultations from "../../../src/json/consultations.json";
import { productPricing } from "@/src/utils/productPrice";

export type ChatLink = { label: string; href: string };

export type ChatReply = {
  reply: string;
  links: ChatLink[];
};

type CatalogItem = {
  kind: "product" | "service" | "package" | "consultation";
  title: string;
  text: string;
  href: string;
  price?: string;
};

type Faq = {
  id: string;
  patterns: RegExp[];
  reply: string;
  links: ChatLink[];
};

const STOP = new Set([
  "the", "and", "for", "you", "your", "are", "is", "can", "how", "what", "where",
  "when", "who", "do", "does", "with", "this", "that", "have", "from", "about",
  "please", "want", "need", "like", "a", "an", "to", "of", "in", "on", "or",
]);

function money(value: unknown) {
  const amount = Number(value);
  if (!Number.isFinite(amount)) return "";
  return new Intl.NumberFormat("en-NG", {
    style: "currency",
    currency: "NGN",
    maximumFractionDigits: 0,
  }).format(amount);
}

function slugify(value: unknown) {
  return String(value || "")
    .toLowerCase()
    .trim()
    .replace(/\s+/g, "-")
    .replace(/[^a-z0-9-]/g, "");
}

function tokens(value: string) {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter((word) => word.length > 1 && !STOP.has(word));
}

function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

const FAQS: Faq[] = [
  {
    id: "location",
    patterns: [/where/, /address/, /location/, /visit/, /awka/, /store/, /find you/],
    reply:
      "Our Awka store is at No 195 Ifite-Road, Ifite-Awka, Green House. You can also call +234 810 132 1973 or email chinelodavids@gmail.com.",
    links: [
      { label: "Contact us", href: "/contact" },
      { label: "Book a visit", href: "/booking" },
    ],
  },
  {
    id: "contact",
    patterns: [/phone/, /call/, /email/, /contact/, /whatsapp/, /reach/],
    reply:
      "Call us on +234 810 132 1973 or email chinelodavids@gmail.com. You can also send a note on the contact page.",
    links: [{ label: "Contact page", href: "/contact" }],
  },
  {
    id: "shipping",
    patterns: [/ship/, /deliver/, /return/, /refund/, /policy/],
    reply:
      "Orders are processed after payment. Delivery time depends on your location. Opened or used products cannot be returned, and sales are final once payment is confirmed. If an item arrives damaged or incorrect, contact us promptly.",
    links: [{ label: "Shipping & returns", href: "/shipping-returns" }],
  },
  {
    id: "consultation",
    patterns: [/consult/, /skin check/, /specialist/, /advice/],
    reply:
      "Treatments usually start with a consultation so we can recommend the right care. You can book a skincare or body consultation, then continue to services. If you prefer, you can skip the consultation and browse treatments yourself.",
    links: [
      { label: "Consultations", href: "/consultation" },
      { label: "View services", href: "/services" },
    ],
  },
  {
    id: "booking",
    patterns: [/book/, /appoint/, /schedule/, /slot/, /visit/, /treatment/, /service/, /facial/, /massage/],
    reply:
      "To book a treatment, open Services, choose a category, add it to your booking, then pick a time. A consultation first is recommended. Packages and consultations have their own booking flows.",
    links: [
      { label: "Browse services", href: "/services" },
      { label: "Packages", href: "/packages" },
      { label: "Consultations", href: "/consultation" },
    ],
  },
  {
    id: "shop",
    patterns: [/shop/, /store/, /product/, /buy/, /serum/, /cream/, /skincare/, /order/],
    reply:
      "Shop DeSkinCulture products in the store. Add items to your bag and check out when you are ready. Sign in is required for cart and checkout.",
    links: [
      { label: "Visit the store", href: "/store" },
      { label: "Your bag", href: "/store/cart" },
    ],
  },
  {
    id: "packages",
    patterns: [/package/, /bundle/, /membership/],
    reply:
      "Spa packages bundle treatments at a set price for a period of time. Open Packages to see what is included, then book and choose a visit date.",
    links: [{ label: "View packages", href: "/packages" }],
  },
  {
    id: "account",
    patterns: [/login/, /sign in/, /account/, /order history/, /password/],
    reply:
      "Sign in to view your orders, bookings, consultations, and account details. New here? Create an account first.",
    links: [
      { label: "Sign in", href: "/login" },
      { label: "Register", href: "/register" },
    ],
  },
  {
    id: "pay",
    patterns: [/pay/, /paystack/, /checkout/, /card/],
    reply:
      "Payments are made securely with Paystack at checkout or when you pay for a booking. After a successful payment, your order or appointment is saved to your account.",
    links: [{ label: "Go to store", href: "/store" }],
  },
];

async function loadCatalog(): Promise<CatalogItem[]> {
  const items: CatalogItem[] = [];

  try {
    const products = (await ProductModel._getAllProducttDoc()) as unknown[];
    for (const raw of products || []) {
      const row = asRecord(raw);
      if (String(row.status || "active").toLowerCase() === "inactive") continue;
      const title = String(row.name || "").trim();
      if (!title) continue;
      const sale = productPricing(row).sale;
      items.push({
        kind: "product",
        title,
        text: [title, row.brand, row.category, row.subcategory, row.description].filter(Boolean).join(" "),
        href: `/store/${row.id}`,
        price: money(sale),
      });
    }
  } catch (error) {
    console.error("Chatbot could not load products", error);
  }

  try {
    const services = (await ServiceModel._getAllServiceDoc()) as unknown[];
    for (const raw of services || []) {
      const row = asRecord(raw);
      const category = String(row.category || "").trim();
      if (!category || category.toLowerCase() === "consultation") continue;
      const title = String(row.subcategory || category).trim();
      const sale = productPricing(row).sale;
      const minutes = Number(row.duration_minutes);
      items.push({
        kind: "service",
        title,
        text: [category, title, row.description].filter(Boolean).join(" "),
        href: `/services/${slugify(category)}`,
        price: [money(sale), Number.isFinite(minutes) && minutes > 0 ? `${minutes} min` : ""]
          .filter(Boolean)
          .join(" · "),
      });
    }
  } catch (error) {
    console.error("Chatbot could not load services", error);
  }

  try {
    const packages = (await PackageModel.getActivePackageDoc()) as unknown[];
    for (const raw of packages || []) {
      const row = asRecord(raw);
      const title = String(row.name || "").trim();
      if (!title) continue;
      const sale = productPricing(row).sale;
      items.push({
        kind: "package",
        title,
        text: [title, row.description, Array.isArray(row.includes) ? row.includes.join(" ") : ""].join(" "),
        href: "/packages",
        price: money(sale),
      });
    }
  } catch (error) {
    console.error("Chatbot could not load packages", error);
  }

  for (const consultation of consultations) {
    items.push({
      kind: "consultation",
      title: consultation.name,
      text: `${consultation.name} ${consultation.subtitle} ${consultation.description}`,
      href: `/consultation/${consultation.id}`,
    });
  }

  return items;
}

function scoreItem(query: string, item: CatalogItem) {
  const q = query.toLowerCase();
  const title = item.title.toLowerCase();
  const hay = `${item.title} ${item.text}`.toLowerCase();
  let score = 0;
  if (title.includes(q) || q.includes(title)) score += 40;
  for (const token of tokens(query)) {
    if (title.includes(token)) score += 10;
    else if (hay.includes(token)) score += 3;
  }
  return score;
}

function matchFaq(query: string) {
  const q = query.toLowerCase();
  for (const faq of FAQS) {
    if (faq.patterns.some((pattern) => pattern.test(q))) return faq;
  }
  return null;
}

function formatCatalog(items: CatalogItem[]) {
  const lines = items.map((item) => {
    const kind =
      item.kind === "product"
        ? "Product"
        : item.kind === "service"
          ? "Treatment"
          : item.kind === "package"
            ? "Package"
            : "Consultation";
    const price = item.price ? ` — ${item.price}` : "";
    return `• ${kind}: ${item.title}${price}`;
  });
  return [
    "Here is what I found on DeSkinCulture:",
    ...lines,
    "Tap a link below to open it, or ask me something more specific.",
  ].join("\n");
}

const FALLBACK: ChatReply = {
  reply:
    "I can help with treatments, products, packages, consultations, bookings, shipping, and how to reach us. Try one of the suggestions, or tell me what you are looking for.",
  links: [
    { label: "Services", href: "/services" },
    { label: "Store", href: "/store" },
    { label: "Consultations", href: "/consultation" },
    { label: "Contact", href: "/contact" },
  ],
};

export async function answerFromKnowledge(question: string): Promise<ChatReply> {
  const query = question.trim();
  if (!query) return FALLBACK;

  const catalog = await loadCatalog();
  const ranked = catalog
    .map((item) => ({ item, score: scoreItem(query, item) }))
    .filter((entry) => entry.score >= 12)
    .sort((a, b) => b.score - a.score)
    .slice(0, 4)
    .map((entry) => entry.item);

  const faq = matchFaq(query);

  if (ranked.length > 0 && (!faq || ranked[0] && scoreItem(query, ranked[0]) >= 18)) {
    const links = ranked.map((item) => ({ label: item.title, href: item.href }));
    if (faq) links.push(...faq.links.filter((link) => !links.some((current) => current.href === link.href)));
    return {
      reply: ranked.length === 1
        ? `I found ${ranked[0].title}${ranked[0].price ? ` (${ranked[0].price})` : ""}. Open it below, or ask if you want booking or product help.`
        : formatCatalog(ranked),
      links: links.slice(0, 5),
    };
  }

  if (faq) return { reply: faq.reply, links: faq.links };
  return FALLBACK;
}

export function knowledgeSystemPrompt() {
  return `You are the DeSkinCulture spa assistant on deskinculture.com.
Answer briefly, warmly, and only about this spa: treatments, products, packages, consultations, bookings, shipping, location, and contact.
Location: No 195 Ifite-Road, Ifite-Awka, Green House (Awka store).
Phone: +234 810 132 1973. Email: chinelodavids@gmail.com.
Do not invent prices, hours, or medical advice. If unsure, point the guest to /contact, /services, /store, /consultation, or /packages.
Keep answers under 90 words.`;
}
