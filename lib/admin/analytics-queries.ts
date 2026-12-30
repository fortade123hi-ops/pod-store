import "server-only";

import {
  ANALYTICS_FUNNEL_EVENTS,
  type AnalyticsEventName,
  type AnalyticsFunnelEventName,
} from "@/lib/analytics/shared";
import { createAdminClient } from "@/lib/supabase/admin";

/**
 * Privileged read-only funnel analytics for the admin dashboard.
 *
 * Reads the anonymous `analytics_events` table with the service-role client
 * (the table has RLS enabled with no anon/authenticated access). Pages MUST
 * verify the caller with `requireAdminPage()` before calling this module.
 * No personal data exists in the table — only random ids, event names,
 * product references, coarse device class and first-touch attribution.
 */

const PAGE_SIZE = 1000;
const MAX_PAGES = 100; // safety cap: 100k events per requested window
const TOP_LIMIT = 12;
const SOURCE_LIMIT = 10;
const DAY_MS = 24 * 60 * 60 * 1000;
const DAMASCUS_TIME_ZONE = "Asia/Damascus";

export const ANALYTICS_RANGES = [7, 30] as const;
export type AnalyticsRangeDays = (typeof ANALYTICS_RANGES)[number];

type EventRow = {
  event_name: string;
  visitor_id: string;
  session_id: string;
  product_slug: string | null;
  utm_source: string | null;
  utm_medium: string | null;
  utm_campaign: string | null;
  referrer_host: string | null;
  device: string | null;
  value_cents: number | null;
  created_at: string;
};

export type AdminAnalyticsFunnelStep = {
  event: AnalyticsFunnelEventName;
  events: number;
  sessions: number;
  /** Sessions at this step ÷ sessions at the first step (0–100). */
  fromFirstPercent: number;
  /** Sessions at this step ÷ sessions at the previous step, or null. */
  fromPreviousPercent: number | null;
};

export type AdminAnalyticsProductRow = {
  slug: string;
  title: string | null;
  views: number;
  viewSessions: number;
  adds: number;
  addSessions: number;
  /** add sessions ÷ view sessions (0–100), or null when never viewed. */
  addRatePercent: number | null;
};

export type AdminAnalyticsSourceRow = {
  source: string;
  medium: string | null;
  pageViews: number;
  sessions: number;
};

export type AdminAnalyticsDeviceRow = {
  device: "mobile" | "tablet" | "desktop" | "unknown";
  events: number;
  sessions: number;
  sharePercent: number;
};

export type AdminAnalyticsDayRow = {
  /** `YYYY-MM-DD` in Asia/Damascus. */
  date: string;
  pageViews: number;
  productViews: number;
  adds: number;
  checkouts: number;
  orders: number;
};

export type AdminAnalyticsSummary = {
  generatedAt: string;
  rangeDays: AnalyticsRangeDays;
  since: string;
  truncated: boolean;
  totals: {
    events: number;
    sessions: number;
    visitors: number;
    pageViews: number;
    productViews: number;
    trackedOrders: number;
    trackedOrderValueCents: number;
  };
  funnel: AdminAnalyticsFunnelStep[];
  topProducts: AdminAnalyticsProductRow[];
  sources: AdminAnalyticsSourceRow[];
  devices: AdminAnalyticsDeviceRow[];
  daily: AdminAnalyticsDayRow[];
};

function percent(part: number, total: number): number {
  if (total <= 0 || part <= 0) return 0;
  return Math.min(100, Math.round((part / total) * 100));
}

const dayFormatter = new Intl.DateTimeFormat("en-CA", {
  timeZone: DAMASCUS_TIME_ZONE,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

/** `YYYY-MM-DD` for the given timestamp in Damascus local time. */
function dayKey(date: Date): string {
  const parts = dayFormatter.formatToParts(date);
  const year = parts.find((part) => part.type === "year")?.value ?? "0000";
  const month = parts.find((part) => part.type === "month")?.value ?? "00";
  const day = parts.find((part) => part.type === "day")?.value ?? "00";
  return `${year}-${month}-${day}`;
}

async function fetchEvents(
  sinceIso: string,
): Promise<{ rows: EventRow[]; truncated: boolean }> {
  const supabase = createAdminClient();
  const rows: EventRow[] = [];

  for (let page = 0; page < MAX_PAGES; page += 1) {
    const from = page * PAGE_SIZE;
    const { data, error } = await supabase
      .from("analytics_events")
      .select(
        "event_name, visitor_id, session_id, product_slug, utm_source, utm_medium, utm_campaign, referrer_host, device, value_cents, created_at",
      )
      .gte("created_at", sinceIso)
      .order("created_at", { ascending: true })
      .order("id", { ascending: true })
      .range(from, from + PAGE_SIZE - 1);

    if (error) {
      console.error(
        `[admin/analytics] events query failed: ${error.code ?? "unknown"}`,
      );
      throw new Error("تعذر تحميل بيانات التحليلات من قاعدة البيانات.");
    }

    const batch = (data ?? []) as unknown as EventRow[];
    rows.push(...batch);
    if (batch.length < PAGE_SIZE) return { rows, truncated: false };
  }

  console.warn(
    `[admin/analytics] stopped at ${MAX_PAGES * PAGE_SIZE} rows in window`,
  );
  return { rows, truncated: true };
}

async function fetchProductTitles(): Promise<Map<string, string>> {
  try {
    const supabase = createAdminClient();
    const { data, error } = await supabase
      .from("products")
      .select("slug, title")
      .limit(1000);
    if (error) return new Map();
    const map = new Map<string, string>();
    for (const row of (data ?? []) as Array<{
      slug: string;
      title: string;
    }>) {
      map.set(row.slug, row.title);
    }
    return map;
  } catch {
    return new Map();
  }
}

/**
 * Funnel + traffic summary for the last `rangeDays` days:
 * product_view → add_to_cart → begin_checkout → order_placed (unique sessions),
 * top viewed/added products, traffic sources, device split and daily counts.
 */
export async function getAdminAnalyticsSummary(
  rangeDays: AnalyticsRangeDays,
): Promise<AdminAnalyticsSummary> {
  const now = new Date();
  const since = new Date(now.getTime() - rangeDays * DAY_MS);
  const sinceIso = since.toISOString();

  const [{ rows, truncated }, titles] = await Promise.all([
    fetchEvents(sinceIso),
    fetchProductTitles(),
  ]);

  const sessionsByEvent = new Map<AnalyticsFunnelEventName, Set<string>>();
  const sessionsByEventCount = new Map<AnalyticsFunnelEventName, number>();
  for (const event of ANALYTICS_FUNNEL_EVENTS) {
    sessionsByEvent.set(event, new Set());
    sessionsByEventCount.set(event, 0);
  }

  const allSessions = new Set<string>();
  const allVisitors = new Set<string>();
  let pageViews = 0;
  let productViews = 0;
  let trackedOrders = 0;
  let trackedOrderValueCents = 0;

  const productStats = new Map<
    string,
    {
      views: number;
      viewSessions: Set<string>;
      adds: number;
      addSessions: Set<string>;
    }
  >();
  const sourceStats = new Map<
    string,
    {
      source: string;
      medium: string | null;
      pageViews: number;
      sessions: Set<string>;
    }
  >();
  const deviceStats = new Map<
    "mobile" | "tablet" | "desktop" | "unknown",
    { events: number; sessions: Set<string> }
  >();

  const dailyMap = new Map<string, AdminAnalyticsDayRow>();
  for (let offset = rangeDays - 1; offset >= 0; offset -= 1) {
    const key = dayKey(new Date(now.getTime() - offset * DAY_MS));
    dailyMap.set(key, {
      date: key,
      pageViews: 0,
      productViews: 0,
      adds: 0,
      checkouts: 0,
      orders: 0,
    });
  }

  const normalizeProductSlug = (slug: string | null): string =>
    slug && slug.trim().length > 0 ? slug.trim().slice(0, 120) : "unknown";

  for (const row of rows) {
    const name = row.event_name as AnalyticsEventName;
    const funnelName = sessionsByEvent.has(name as AnalyticsFunnelEventName)
      ? (name as AnalyticsFunnelEventName)
      : null;

    allSessions.add(row.session_id);
    allVisitors.add(row.visitor_id);
    if (funnelName) {
      sessionsByEvent.get(funnelName)!.add(row.session_id);
      sessionsByEventCount.set(
        funnelName,
        (sessionsByEventCount.get(funnelName) ?? 0) + 1,
      );
    }

    if (name === "page_view") pageViews += 1;
    if (name === "product_view") productViews += 1;
    if (name === "order_placed") {
      trackedOrders += 1;
      if (typeof row.value_cents === "number" && row.value_cents > 0) {
        trackedOrderValueCents += row.value_cents;
      }
    }

    if (name === "product_view" || name === "add_to_cart") {
      const slug = normalizeProductSlug(row.product_slug);
      let entry = productStats.get(slug);
      if (!entry) {
        entry = {
          views: 0,
          viewSessions: new Set(),
          adds: 0,
          addSessions: new Set(),
        };
        productStats.set(slug, entry);
      }
      if (name === "product_view") {
        entry.views += 1;
        entry.viewSessions.add(row.session_id);
      } else {
        entry.adds += 1;
        entry.addSessions.add(row.session_id);
      }
    }

    if (name === "page_view") {
      const source =
        row.utm_source && row.utm_source.trim().length > 0
          ? row.utm_source.trim()
          : row.referrer_host && row.referrer_host.trim().length > 0
            ? row.referrer_host.trim()
            : "مباشر";
      const medium =
        row.utm_medium && row.utm_medium.trim().length > 0
          ? row.utm_medium.trim()
          : null;
      const key = `${source}\u0000${medium ?? ""}`;
      let entry = sourceStats.get(key);
      if (!entry) {
        entry = { source, medium, pageViews: 0, sessions: new Set() };
        sourceStats.set(key, entry);
      }
      entry.pageViews += 1;
      entry.sessions.add(row.session_id);
    }

    const device =
      row.device === "mobile" ||
      row.device === "tablet" ||
      row.device === "desktop"
        ? row.device
        : "unknown";
    let deviceEntry = deviceStats.get(device);
    if (!deviceEntry) {
      deviceEntry = { events: 0, sessions: new Set() };
      deviceStats.set(device, deviceEntry);
    }
    deviceEntry.events += 1;
    deviceEntry.sessions.add(row.session_id);

    const created = new Date(row.created_at);
    if (!Number.isNaN(created.getTime())) {
      const bucket = dailyMap.get(dayKey(created));
      if (bucket) {
        if (name === "page_view") bucket.pageViews += 1;
        else if (name === "product_view") bucket.productViews += 1;
        else if (name === "add_to_cart") bucket.adds += 1;
        else if (name === "begin_checkout") bucket.checkouts += 1;
        else if (name === "order_placed") bucket.orders += 1;
      }
    }
  }

  const firstStepSessions =
    sessionsByEvent.get(ANALYTICS_FUNNEL_EVENTS[0])?.size ?? 0;

  const funnel: AdminAnalyticsFunnelStep[] = ANALYTICS_FUNNEL_EVENTS.map(
    (event, index) => {
      const sessions = sessionsByEvent.get(event)?.size ?? 0;
      const previous =
        index === 0
          ? null
          : (sessionsByEvent.get(ANALYTICS_FUNNEL_EVENTS[index - 1])?.size ?? 0);
      return {
        event,
        events: sessionsByEventCount.get(event) ?? 0,
        sessions,
        fromFirstPercent:
          index === 0 ? percent(sessions, Math.max(sessions, 1)) : percent(sessions, firstStepSessions),
        fromPreviousPercent:
          previous === null ? null : percent(sessions, previous),
      };
    },
  );

  const topProducts: AdminAnalyticsProductRow[] = Array.from(
    productStats.entries(),
  )
    .map(([slug, entry]) => {
      const viewSessions = entry.viewSessions.size;
      const addSessions = entry.addSessions.size;
      return {
        slug,
        title: titles.get(slug) ?? null,
        views: entry.views,
        viewSessions,
        adds: entry.adds,
        addSessions,
        addRatePercent:
          viewSessions > 0 ? percent(addSessions, viewSessions) : null,
      };
    })
    .sort(
      (a, b) =>
        b.viewSessions - a.viewSessions ||
        b.addSessions - a.addSessions ||
        b.views - a.views,
    )
    .slice(0, TOP_LIMIT);

  const sources: AdminAnalyticsSourceRow[] = Array.from(sourceStats.values())
    .map((entry) => ({
      source: entry.source.slice(0, 120),
      medium: entry.medium,
      pageViews: entry.pageViews,
      sessions: entry.sessions.size,
    }))
    .sort((a, b) => b.sessions - a.sessions || b.pageViews - a.pageViews)
    .slice(0, SOURCE_LIMIT);

  const deviceOrder = ["mobile", "tablet", "desktop", "unknown"] as const;
  const devices: AdminAnalyticsDeviceRow[] = deviceOrder
    .map((device) => {
      const entry = deviceStats.get(device);
      const events = entry?.events ?? 0;
      const sessions = entry?.sessions.size ?? 0;
      return {
        device,
        events,
        sessions,
        sharePercent: percent(events, rows.length),
      };
    })
    .filter((row) => row.events > 0);

  const daily = Array.from(dailyMap.values());

  return {
    generatedAt: now.toISOString(),
    rangeDays,
    since: sinceIso,
    truncated,
    totals: {
      events: rows.length,
      sessions: allSessions.size,
      visitors: allVisitors.size,
      pageViews,
      productViews,
      trackedOrders,
      trackedOrderValueCents,
    },
    funnel,
    topProducts,
    sources,
    devices,
    daily,
  };
}
