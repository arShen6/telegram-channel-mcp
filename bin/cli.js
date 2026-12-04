#!/usr/bin/env node
import { getSampleTelegramSignals, runApifyActorSync, startStdioServer } from '../src/server.js';

const args = process.argv.slice(2);

if (args.includes('--help') || args.includes('-h')) {
  console.log(`telegram-channel-mcp — Public Telegram Channel Scraper & Keyword Monitor MCP Server (No Login / Zero Ban)

Usage:
  npx telegram-channel-mcp                                 Start MCP stdio server (Claude Desktop, Cursor, Windsurf, Claude Code)
  npx telegram-channel-mcp --sample                        Print real curated sample posts with $Tickers & views/hr (no token needed)
  APIFY_TOKEN=... npx telegram-channel-mcp --live [--channels durov,toncoin] [--q BTC] [--limit 20]

Get a free $5/mo Apify API token (thousands of live Telegram posts free/month):
  https://apify.com/vayneshen/telegram-public-channel-monitor
`);
  process.exit(0);
}

if (args.includes('--sample')) {
  console.log(JSON.stringify(getSampleTelegramSignals(5), null, 2));
  console.error('\nTip: Run live public Telegram channel queries with APIFY_TOKEN (free $5/mo tier at https://apify.com/vayneshen/telegram-public-channel-monitor):');
  console.error('  APIFY_TOKEN=your_token npx telegram-channel-mcp --live --channels cointelegraph,whale_alert_io --q BTC --limit 20');
  process.exit(0);
} else if (args.includes('--live')) {
  const getArg = (flag, def) => {
    const i = args.indexOf(flag);
    return i >= 0 && args[i + 1] ? args[i + 1] : def;
  };
  const chArg = getArg('--channels', 'durov,telegram');
  const searchQuery = getArg('--q', '');
  const maxPostsPerChannel = Number(getArg('--limit', '20')) || 20;
  const channels = chArg.split(',').map((s) => s.trim()).filter(Boolean);

  runApifyActorSync('vayneshen~telegram-public-channel-monitor', {
    channels,
    searchQuery,
    maxPostsPerChannel,
    includeChannelProfile: true,
  })
    .then((items) => console.log(JSON.stringify(items, null, 2)))
    .catch((err) => {
      console.error(err.message);
      process.exit(1);
    });
} else {
  startStdioServer().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
