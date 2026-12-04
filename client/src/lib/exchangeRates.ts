export type CurrencyConfig = { symbol: string; coinGeckoId: string; depositAddress: string };
export type RateAdjustments = Record<string, number>;
export type MarketRates = Record<string, number>;

export const KNOWN_COINGECKO_IDS: Record<string, string> = {
  BTC: "bitcoin",
  ETH: "ethereum",
  SOL: "solana",
  USDT: "tether",
  USDC: "usd-coin",
};

export function getDefaultCoinGeckoId(symbol: string): string {
  return KNOWN_COINGECKO_IDS[symbol.trim().toUpperCase()] ?? "";
}

export function getEffectiveRate(marketRates: MarketRates, adjustments: RateAdjustments | undefined, currency: string): number {
  const market = marketRates[currency];
  if (!Number.isFinite(market) || market <= 0) return 0;
  return Math.max(0.000001, market + (adjustments?.[currency] ?? 0));
}

export function convertUsdToCurrency(usdAmount: number, usdPerCoin: number): number {
  if (!Number.isFinite(usdAmount) || usdAmount <= 0 || !Number.isFinite(usdPerCoin) || usdPerCoin <= 0) return 0;
  return usdAmount / usdPerCoin;
}

export function offsetsFromTargets(targets: MarketRates, marketRates: MarketRates, symbols: string[]): RateAdjustments {
  return Object.fromEntries(symbols.map((symbol) => [symbol, targets[symbol] - marketRates[symbol]]));
}

export function currentTargets(symbols: string[], marketRates: MarketRates, adjustments: RateAdjustments | undefined): MarketRates {
  return Object.fromEntries(symbols.map((symbol) => [symbol, getEffectiveRate(marketRates, adjustments, symbol)]));
}

export async function fetchMarketRates(currencies: Pick<CurrencyConfig, "symbol" | "coinGeckoId">[]): Promise<MarketRates> {
  if (currencies.length === 0) return {};
  const ids = [...new Set(currencies.map((currency) => currency.coinGeckoId.trim()).filter(Boolean))];
  if (ids.length !== currencies.length) throw new Error("One or more currencies are missing a CoinGecko ID. Complete the market data configuration first.");
  const url = `https://api.coingecko.com/api/v3/simple/price?ids=${encodeURIComponent(ids.join(","))}&vs_currencies=usd`;
  const response = await fetch(url);
  if (!response.ok) throw new Error("Could not fetch the latest market rates. Check the market IDs or try again later.");
  const data = await response.json() as Record<string, { usd?: number } | undefined>;
  const rates: MarketRates = {};
  const missing: string[] = [];
  for (const currency of currencies) {
    const rate = Number(data[currency.coinGeckoId]?.usd);
    if (Number.isFinite(rate) && rate > 0) rates[currency.symbol] = rate;
    else missing.push(currency.symbol);
  }
  if (missing.length > 0) throw new Error(`Could not fetch market prices for ${missing.join(", ")}. Check the CoinGecko IDs.`);
  return rates;
}
