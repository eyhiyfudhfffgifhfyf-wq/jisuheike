import { describe, expect, it } from "vitest";
import { convertUsdToCurrency, currentTargets, getEffectiveRate, offsetsFromTargets, type MarketRates } from "../client/src/lib/exchangeRates";

const market: MarketRates = { BTC: 60_000, ETH: 1_500, SOL: 150, USDT: 1, USDC: 1 };
const symbols = Object.keys(market);

describe("dynamic per-currency exchange rate adjustments", () => {
  it("converts a USD deposit amount to the selected currency using its USD price", () => {
    expect(convertUsdToCurrency(100, 2_000)).toBe(0.05);
    expect(convertUsdToCurrency(100, 60_000)).toBeCloseTo(0.0016666667, 10);
    expect(convertUsdToCurrency(100, 0)).toBe(0);
  });

  it("converts an admin target price into a USD offset for the selected currency", () => {
    const targets = { ...market, ETH: 2_000 };
    const offsets = offsetsFromTargets(targets, market, symbols);
    expect(offsets).toEqual({ BTC: 0, ETH: 500, SOL: 0, USDT: 0, USDC: 0 });
  });

  it("tracks the market movement with the stored USD offset for that currency", () => {
    const offsets = offsetsFromTargets({ ...market, ETH: 2_000 }, market, symbols);
    expect(getEffectiveRate({ ...market, ETH: 1_510 }, offsets, "ETH")).toBe(2_010);
    expect(getEffectiveRate({ ...market, BTC: 61_000, ETH: 1_510 }, offsets, "BTC")).toBe(61_000);
    expect(getEffectiveRate({ ...market, USDC: 1.01 }, offsets, "USDC")).toBe(1.01);
  });

  it("returns saved target values for configured currencies", () => {
    expect(currentTargets(symbols, market, { BTC: 0, ETH: 500, SOL: 0, USDT: 0, USDC: 0 })).toEqual({ ...market, ETH: 2_000 });
  });
});
