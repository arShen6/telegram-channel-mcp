import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { z } from 'zod';

const TELEGRAM_ACTOR = 'vayneshen~telegram-public-channel-monitor';

const SAMPLE_SIGNALS = [
  {
    recordType: 'telegram_post',
    channel: 'whale_alert_io',
    postId: 'whale_alert_io/105432',
    publishedAt: '2026-12-01T05:33:41.000Z',
    viewsCount: 1660,
    viewsPerHour: 1570.2,
    isViralSpike: false,
    tickers: ['$BTC'],
    evmContracts: [],
    hashtags: ['#robinhood'],
    postUrl: 'https://t.me/whale_alert_io/105432',
    text: '1,000 $BTC (60,524,383 USD) transferred from unknown wallet to #Robinhood',
  },
  {
    recordType: 'telegram_post',
    channel: 'durov',
    postId: 'durov/579',
    publishedAt: '2026-11-30T21:53:05.000Z',
    viewsCount: 510000,
    viewsPerHour: 29480.5,
    isViralSpike: true,
    tickers: [],
    evmContracts: [],
    hashtags: [],
    postUrl: 'https://t.me/durov/579',
    text: 'Everyone I know in Spain is celebrating. Sanchez lost...',
  },
  {
    recordType: 'telegram_post',
    channel: 'cointelegraph',
    postId: 'cointelegraph/98412',
    publishedAt: '2026-12-01T04:12:00.000Z',
    viewsCount: 14200,
    viewsPerHour: 6120.4,
    isViralSpike: true,
    tickers: ['$BTC', '$ETH'],
    evmContracts: [],
    hashtags: ['#crypto'],
    postUrl: 'https://t.me/cointelegraph/98412',
    text: 'Spot $BTC and $ETH institutional inflows hit new weekly high across US ETFs.',
  },
];

export function getApifyToken() {
  return String(process.env.APIFY_TOKEN || process.env.APIFY_API_TOKEN || '').trim();
}

export function getSampleTelegramSignals(limit = 5) {
  return {
    sample: true,
    actorUrl: 'https://apify.com/vayneshen/telegram-public-channel-monitor',
    note: 'Curated sample output. Set APIFY_TOKEN (free $5/mo credits = 3,500+ live posts/month at https://console.apify.com/settings/integrations) to run live public Telegram channel queries.',
    posts: SAMPLE_SIGNALS.slice(0, Math.min(SAMPLE_SIGNALS.length, Math.max(1, limit))),
  };
}

export async function runApifyActorSync(actorSlug, input, { maxTotalChargeUsd = 0.25 } = {}) {
  const token = getApifyToken();
  if (!token) {
    throw new Error(
      'Missing APIFY_TOKEN environment variable. Get a free $5/mo Apify API token (3,500+ live Telegram posts free/month, zero login or phone bans) at https://console.apify.com/settings/integrations and set APIFY_TOKEN in your MCP client config. Actor page: https://apify.com/vayneshen/telegram-public-channel-monitor'
    );
  }
  const qs = new URLSearchParams();
  if (maxTotalChargeUsd) qs.set('maxTotalChargeUsd', String(maxTotalChargeUsd));
  const url = `https://api.apify.com/v2/acts/${actorSlug}/run-sync-get-dataset-items?${qs.toString()}`;
  const res = await fetch(url, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(input),
  });
  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Apify actor ${actorSlug} returned HTTP ${res.status}: ${errText.slice(0, 300)}`);
  }
  return res.json();
}

export function createTelegramMcpServer() {
  const server = new McpServer({
    name: 'telegram-channel-mcp',
    version: '1.0.0',
  });

  server.tool(
    'scrape_telegram_channels',
    'Scrape live posts and subscriber profiles from public Telegram broadcast channels with zero login, zero phone numbers, zero MTProto bans, and zero proxies. Automatically extracts $Tickers, EVM/Solana contract addresses, external links, reactions, views/hour velocity & viral spikes, with optional cross-run delta dedup ($0 on seen posts). Powered by vayneshen/telegram-public-channel-monitor on Apify (requires APIFY_TOKEN; free $5/mo tier included).',
    {
      channels: z.array(z.string()).default([]).describe('Public Telegram channel handles or URLs (e.g. ["durov", "toncoin", "https://t.me/cointelegraph"]). Leave empty if using channelPreset.'),
      channelPreset: z.enum(['none', 'crypto_web3', 'telegram_official', 'global_news']).default('none').describe('Optional curated public channel pool (e.g. "crypto_web3" monitors Cointelegraph, Whale Alert, TON, Binance Announcements, CMC).'),
      maxPostsPerChannel: z.number().int().min(1).max(200).default(25).describe('Max posts per channel (default 25 finishes in ~2-3s).'),
      sinceDate: z.string().default('').describe('Optional ISO YYYY-MM-DD cutoff date.'),
      onlyPostsWithContractsOrTickers: z.boolean().default(false).describe('Only return posts mentioning $Tickers or EVM/Solana contracts.'),
      deduplicateAcrossRuns: z.boolean().default(false).describe('Enable persistent cross-run delta watermark ($0 on already-seen posts).'),
      dedupKey: z.string().default('default').describe('Namespace for cross-run delta state.'),
    },
    async (args) => {
      try {
        const items = await runApifyActorSync(
          TELEGRAM_ACTOR,
          {
            channels: args.channels,
            channelPreset: args.channelPreset,
            maxPostsPerChannel: args.maxPostsPerChannel,
            sinceDate: args.sinceDate,
            includeChannelProfile: true,
            onlyPostsWithContractsOrTickers: args.onlyPostsWithContractsOrTickers,
            deduplicateAcrossRuns: args.deduplicateAcrossRuns,
            dedupKey: args.dedupKey,
          },
          { maxTotalChargeUsd: Math.max(0.15, args.maxPostsPerChannel * Math.max(1, args.channels.length || 5) * 0.002) }
        );
        return {
          content: [{ type: 'text', text: JSON.stringify({ count: items.length, actorUrl: 'https://apify.com/vayneshen/telegram-public-channel-monitor', items }, null, 2) }],
        };
      } catch (err) {
        return { isError: true, content: [{ type: 'text', text: String(err.message || err) }] };
      }
    }
  );

  server.tool(
    'search_telegram_keywords',
    'Run native server-side Telegram channel keyword search (?q=<query>) across specific public channels or built-in crypto/news pools — jumps directly to matching historical posts without paginating unrelated history. Extracts $Tickers, EVM/Solana contracts, and viewsPerHour velocity. Requires APIFY_TOKEN.',
    {
      searchQuery: z.string().min(1).describe('Keyword or phrase to search inside Telegram public channels (e.g. "BTC", "ETF", "airdrop", "AI").'),
      channels: z.array(z.string()).default([]).describe('Public channel handles/URLs. Leave empty to use channelPreset.'),
      channelPreset: z.enum(['none', 'crypto_web3', 'telegram_official', 'global_news']).default('crypto_web3').describe('Curated channel pool to search if channels is empty (defaults to crypto_web3).'),
      maxPostsPerChannel: z.number().int().min(1).max(100).default(20).describe('Max matching posts per channel.'),
    },
    async (args) => {
      try {
        const items = await runApifyActorSync(
          TELEGRAM_ACTOR,
          {
            channels: args.channels,
            channelPreset: args.channels.length > 0 && args.channelPreset === 'crypto_web3' ? 'none' : args.channelPreset,
            searchQuery: args.searchQuery,
            maxPostsPerChannel: args.maxPostsPerChannel,
            includeChannelProfile: true,
          },
          { maxTotalChargeUsd: 0.35 }
        );
        return {
          content: [{ type: 'text', text: JSON.stringify({ query: args.searchQuery, count: items.length, actorUrl: 'https://apify.com/vayneshen/telegram-public-channel-monitor', items }, null, 2) }],
        };
      } catch (err) {
        return { isError: true, content: [{ type: 'text', text: String(err.message || err) }] };
      }
    }
  );

  server.tool(
    'get_sample_telegram_signals',
    'Preview real sample public Telegram channel posts with extracted $Tickers, viewsPerHour velocity, and viral flags (no APIFY_TOKEN required).',
    {
      limit: z.number().int().min(1).max(5).default(3).describe('Number of sample posts (1-5).'),
    },
    async ({ limit }) => ({
      content: [{ type: 'text', text: JSON.stringify(getSampleTelegramSignals(limit), null, 2) }],
    })
  );

  return server;
}

export async function startStdioServer() {
  const server = createTelegramMcpServer();
  const transport = new StdioServerTransport();
  await server.connect(transport);
}
