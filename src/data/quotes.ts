const USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36';

export async function fetchVixClose(): Promise<number | null> {
  try {
    const response = await fetch('https://query1.finance.yahoo.com/v8/finance/chart/%5EVIX?range=10d&interval=1d', {
      headers: { 'User-Agent': USER_AGENT, Accept: 'application/json' },
      signal: AbortSignal.timeout(15000),
    });
    if (!response.ok) return null;
    const json = (await response.json()) as {
      chart?: { result?: Array<{ meta?: { regularMarketPrice?: number }; indicators?: { quote?: Array<{ close?: Array<number | null> }> } }> };
    };
    const closes = json.chart?.result?.[0]?.indicators?.quote?.[0]?.close ?? [];
    for (let i = closes.length - 1; i >= 0; i -= 1) {
      const value = closes[i];
      if (typeof value === 'number' && value > 0) return value;
    }
    const last = json.chart?.result?.[0]?.meta?.regularMarketPrice;
    return typeof last === 'number' && last > 0 ? last : null;
  } catch {
    return null;
  }
}
