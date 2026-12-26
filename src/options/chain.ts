import type { OptionChainInput } from '../analysis/greeks';
import { fetchCboeOptionChain } from './cboe';
import { fetchYahooOptionChain } from './yahooOptions';

export async function fetchOptionChain(ticker: string, now = new Date()): Promise<OptionChainInput | null> {
  try {
    return await fetchCboeOptionChain(ticker, now);
  } catch {
    // Cboe delayed quotes are preferred; Yahoo is the public fallback.
  }
  try {
    return await fetchYahooOptionChain(ticker, now);
  } catch {
    return null;
  }
}
