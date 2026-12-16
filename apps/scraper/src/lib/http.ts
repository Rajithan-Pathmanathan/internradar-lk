// politeFetch: the ONLY way scrapers may make HTTP requests. It enforces the CLAUDE.md rules:
// robots.txt check, honest User-Agent, max 1 request in flight per host, 3–5 s random gap
// (or the site's Crawl-delay if longer), limited retries, 30 s timeout, raw-response cache.
import { setTimeout as sleep } from "node:timers/promises";
import robotsParser from "robots-parser";
import { saveRaw } from "./cache.ts";

const UA_TOKEN = "InternRadarLK"; // the name robots.txt rules are matched against

function userAgent() {
  const ua = process.env.SCRAPER_USER_AGENT;
  if (!ua) throw new Error("SCRAPER_USER_AGENT is not set in .env");
  return ua;
}

export class RobotsDisallowed extends Error {}
export class HttpError extends Error {
  constructor(readonly status: number, url: string) {
    super(`HTTP ${status} for ${url}`);
  }
}

type Robots = { isAllowed(url: string): boolean; crawlDelayMs: number };
const robotsByOrigin = new Map<string, Promise<Robots>>();

async function loadRobots(origin: string): Promise<Robots> {
  const robotsUrl = `${origin}/robots.txt`;
  const res = await fetch(robotsUrl, {
    headers: { "user-agent": userAgent() },
    signal: AbortSignal.timeout(30_000),
  }).catch(() => null);
  // RFC 9309: 4xx = no robots.txt = everything allowed; 5xx / unreachable = assume all disallowed.
  if (!res || res.status >= 500) return { isAllowed: () => false, crawlDelayMs: 0 };
  if (!res.ok) return { isAllowed: () => true, crawlDelayMs: 0 };
  const robot = robotsParser(robotsUrl, await res.text());
  return {
    isAllowed: (url) => robot.isAllowed(url, UA_TOKEN) !== false,
    crawlDelayMs: (robot.getCrawlDelay(UA_TOKEN) ?? 0) * 1000,
  };
}

const queueByHost = new Map<string, Promise<unknown>>();
const nextSlotByHost = new Map<string, number>();
const randomGapMs = () => 3000 + Math.random() * 2000;

export type FetchOptions = { method?: "GET" | "POST"; headers?: Record<string, string>; body?: string; source?: string };

/** Fetch `url` politely and return the body as text. Requests to the same host run one at a time. */
export function politeFetch(url: string, opts: FetchOptions = {}): Promise<string> {
  const host = new URL(url).host;
  const previous = queueByHost.get(host) ?? Promise.resolve();
  const current = previous.catch(() => {}).then(() => fetchNow(url, opts));
  queueByHost.set(host, current);
  return current;
}

async function fetchNow(url: string, opts: FetchOptions): Promise<string> {
  const { origin, host } = new URL(url);
  if (!robotsByOrigin.has(origin)) {
    robotsByOrigin.set(origin, loadRobots(origin));
    nextSlotByHost.set(host, Date.now() + randomGapMs()); // the robots.txt fetch counts as a request
  }
  const robots = await robotsByOrigin.get(origin)!;
  if (!robots.isAllowed(url)) throw new RobotsDisallowed(`robots.txt disallows ${url}`);

  for (let attempt = 0; ; attempt++) {
    await sleep(Math.max(0, (nextSlotByHost.get(host) ?? 0) - Date.now()));
    const res = await fetch(url, {
      method: opts.method ?? "GET",
      body: opts.body,
      headers: { "user-agent": userAgent(), accept: "application/json, text/html;q=0.9", ...opts.headers },
      signal: AbortSignal.timeout(30_000),
    });
    nextSlotByHost.set(host, Date.now() + Math.max(randomGapMs(), robots.crawlDelayMs));
    console.log(JSON.stringify({ event: "http", at: new Date().toISOString(), method: opts.method ?? "GET", url, status: res.status }));

    if ((res.status === 429 || res.status === 503) && attempt < 2) {
      const retryAfterS = Number(res.headers.get("retry-after"));
      const waitMs = retryAfterS > 0 ? retryAfterS * 1000 : [5000, 15000][attempt];
      nextSlotByHost.set(host, Date.now() + waitMs);
      continue;
    }
    if (!res.ok) throw new HttpError(res.status, url);

    const body = await res.text();
    await saveRaw(opts.source ?? host, `${opts.method ?? "GET"} ${url} ${opts.body ?? ""}`, body);
    return body;
  }
}
