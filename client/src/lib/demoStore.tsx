import { createContext, useContext, useEffect, useRef, useState } from "react";
import type { CurrencyConfig, MarketRates, RateAdjustments } from "./exchangeRates";
import type { Language } from "./i18n";

export type DemoUser = { id: string; email: string; name: string; balance: number; balances?: Record<string, number>; banned: boolean; password: string; wallet: string; withdrawalPinSalt?: string; withdrawalPinHash?: string };
export type DemoComment = { id: string; email: string; body: string; image?: string; adminReply?: string; approved: boolean; generated: boolean; pinned?: boolean };
export type ExchangeRates = { marketRates: MarketRates; adjustments: RateAdjustments; updatedAt: string; source: "fallback" | "live" };
export type TransactionRecord = { id: string; email: string; type: "deposit" | "withdraw"; amount: number; address: string; currency?: string; currencyAmount?: number; currencyRate?: number; createdAt: string; status: "submitted" | "pending" | "approved" | "rejected" | "cancelled"; proofImage?: string; rejectionReason?: string; cancellationReason?: string };
export type SiteCopy = {
  brandName: string;
  heroKicker: string;
  heroHeadline: string;
  heroAccent: string;
  heroIntro: string;
  featureHeading: string;
  featureIntro: string;
  features: { title: string; body: string }[];
  editorialHeading: string;
  communityHeading: string;
  communityIntro: string;
  demoBanner: string;
  financialDisclosure: string;
  aboutHeading: string;
  aboutIntro: string;
  aboutBody: string;
  footerNote: string;
};
export type DemoState = {
  users: DemoUser[];
  currentEmail: string | null;
  comments: DemoComment[];
  transactions: TransactionRecord[];
  announcement: string;
  currencies: CurrencyConfig[];
  telegramText: string;
  telegramUrl: string;
  contentTitle: string;
  contentCopy: string;
  mediaSectionTitle: string;
  mediaSectionContent: string;
  mediaSectionVideo: string;
  showMediaSection: boolean;
  showPopup: boolean;
  popupTitle: string;
  popupContent: string;
  popupImage: string;
  heroImage: string;
  logoImage: string;
  titleImage: string;
  showOfficialContentButton: boolean;
  exchangeRates: ExchangeRates;
  copy: SiteCopy;
  language?: Language;
  copyByLanguage?: Partial<Record<Language, SiteCopy>>;
};

const STORAGE_KEY = "jisuheike-demo-v1";
export const DEMO_DEPOSIT_ADDRESS = "DEMO-TRC20-ONLY-DO-NOT-SEND";
export const HERO_IMAGE = "/manus-storage/public/async-images/WmWvCLGeGfw3J94J8yoDdD/image-1.webp";
export const DEFAULT_CURRENCIES: CurrencyConfig[] = [
  { symbol: "BTC", coinGeckoId: "bitcoin", depositAddress: "" },
  { symbol: "ETH", coinGeckoId: "ethereum", depositAddress: "" },
  { symbol: "SOL", coinGeckoId: "solana", depositAddress: "" },
  { symbol: "USDT", coinGeckoId: "tether", depositAddress: DEMO_DEPOSIT_ADDRESS },
];
const DEFAULT_MARKET_RATES: MarketRates = { BTC: 100000, ETH: 3500, SOL: 150, USDT: 1 };

const initialState: DemoState = {
  users: [],
  currentEmail: null,
  comments: [{ id: "sample-comment", email: "community-demo@jisuheike.test", body: "This is an approved demo comment shown only to illustrate the community layout. It does not represent a real user experience.", approved: true, generated: true }],
  transactions: [],
  announcement: "Demo notice: this page is an interactive prototype and does not provide real financial services.",
  currencies: DEFAULT_CURRENCIES,
  telegramText: "Telegram contact · demo link, editable in the admin console",
  telegramUrl: "https://t.me/",
  contentTitle: "See the risks. Respect the boundaries.",
  contentCopy: "Explore digital security and technology culture through clear information and responsible discussion. Accounts, deposits, and withdrawals are local simulations.",
  mediaSectionTitle: "",
  mediaSectionContent: "",
  mediaSectionVideo: "",
  showMediaSection: false,
  showPopup: false,
  popupTitle: "Announcement",
  popupContent: "",
  popupImage: "",
  heroImage: HERO_IMAGE,
  logoImage: "",
  titleImage: "",
  showOfficialContentButton: false,
  exchangeRates: { marketRates: DEFAULT_MARKET_RATES, adjustments: { BTC: 0, ETH: 0, SOL: 0, USDT: 0 }, updatedAt: "", source: "fallback" },
  language: "en",
  copy: {
    brandName: "Jisuheike",
    heroKicker: "CYBER CULTURE / DEMO PORTAL",
    heroHeadline: "See the risks,",
    heroAccent: "respect the boundaries.",
    heroIntro: "Explore digital security and technology culture through clear information and responsible discussion. This is an interactive website prototype, not a real financial or security service.",
    featureHeading: "Make every step clearer",
    featureIntro: "From security awareness to community moderation, clear labels distinguish facts, demos, and personal opinions.",
    features: [
      { title: "Security awareness first", body: "When sharing digital security and technology culture, choose clear, careful, and responsible communication." },
      { title: "Account interaction demo", body: "Explore account, balance, and address management locally; all values and flows are non-redeemable." },
      { title: "Review before publishing", body: "User comments require demo admin approval; admin-generated examples are always labeled." },
    ],
    editorialHeading: "Technology culture, transparently expressed",
    communityHeading: "Community comments",
    communityIntro: "Only approved content is shown, without timestamps. All admin-generated content carries a demo label.",
    demoBanner: "PROTOTYPE PREVIEW / LOCAL DEMO · balances, deposits, and withdrawals are local simulations and do not connect to real wallets",
    financialDisclosure: "USDT, TRC-20, and all balance, deposit, and withdrawal displays are demo interfaces. No real assets are processed, addresses are not verified, and demo addresses must never receive transfers.",
    aboutHeading: "Clarity first, boundaries always",
    aboutIntro: "An interface demo project about digital security.",
    aboutBody: "\"Jisuheike\" is an interactive prototype about digital security, with a responsive home page, account screens, comment moderation, and a local admin panel. It does not represent a security audit firm, trading platform, or regulated financial service.\n\nRegistration, sign-in, passwords, comments, balances, and admin settings are stored only in this browser for demo purposes. There is no real identity verification, server-side account isolation, or cross-device sync. Do not enter personal passwords or sensitive information.\n\nUSDT, TRC-20, deposits, withdrawals, and balance elements are interface demos only. This site does not connect wallets, verify on-chain addresses, accept deposits, or execute transfers. Demo addresses must not be used for payments or collections.\n\nAdmin-generated example comments carry an \"Official content\" label to distinguish them from user submissions; they are not real user experiences or recommendations.",
    footerNote: "Digital security interaction prototype · no financial services",
  },
};

function readState(): DemoState {
  if (typeof window === "undefined") return initialState;
  try {
    const saved = window.localStorage.getItem(STORAGE_KEY);
    if (!saved) return initialState;
    const parsed = JSON.parse(saved) as Partial<DemoState> & { depositAddress?: string };
    const { depositAddress: legacyDepositAddress, ...persistedState } = parsed;
    const savedRates = (parsed.exchangeRates ?? {}) as Partial<ExchangeRates> & Record<string, unknown>;
    const savedAdjustments = (savedRates.adjustments ?? {}) as RateAdjustments;
    const savedMarketRates = (savedRates.marketRates ?? {}) as MarketRates;
    const currencies: CurrencyConfig[] = Array.isArray(parsed.currencies)
      ? (parsed.currencies as CurrencyConfig[]).filter((currency, index, list) => Boolean(
        currency && /^[A-Z0-9]{2,12}$/.test(currency.symbol) && /^[a-z0-9-]+$/.test(currency.coinGeckoId)
        && typeof currency.depositAddress === "string" && list.findIndex((entry) => entry?.symbol === currency.symbol) === index,
      )).map((currency) => currency.symbol === "USDT" && !currency.depositAddress && legacyDepositAddress ? { ...currency, depositAddress: legacyDepositAddress } : currency)
      : DEFAULT_CURRENCIES.map((currency) => ({ ...currency, depositAddress: currency.symbol === "USDT" && legacyDepositAddress ? legacyDepositAddress : currency.depositAddress }));
    const marketRates: MarketRates = Object.fromEntries(currencies.map((currency) => {
      const legacyRate = Number(savedRates[currency.symbol]);
      const savedRate = Number(savedMarketRates[currency.symbol] ?? legacyRate ?? DEFAULT_MARKET_RATES[currency.symbol] ?? 0);
      return [currency.symbol, Number.isFinite(savedRate) && savedRate > 0 ? savedRate : 0];
    }));
    const adjustments: RateAdjustments = Object.fromEntries(currencies.map((currency) => [currency.symbol, Number.isFinite(Number(savedAdjustments[currency.symbol])) ? Number(savedAdjustments[currency.symbol]) : 0]));
    return {
      ...initialState,
      ...persistedState,
      currentEmail: parsed.currentEmail === "demo@jisuheike.test" ? null : parsed.currentEmail ?? null,
      users: Array.isArray(parsed.users) ? parsed.users.filter((user) => user.email !== "demo@jisuheike.test").map((user) => {
        const rawBalances = user.balances && typeof user.balances === "object" ? user.balances : {};
        const balances = Object.fromEntries(Object.entries(rawBalances).filter(([symbol, value]) => /^[A-Z0-9]{2,12}$/.test(symbol) && Number.isFinite(Number(value)) && Number(value) >= 0).map(([symbol, value]) => [symbol, Number(value)]));
        const legacyBalance = Number.isFinite(user.balance) && user.balance >= 0 ? user.balance : 0;
        if (Object.keys(balances).length === 0 && legacyBalance > 0) balances.USDT = legacyBalance;
        return { ...user, balance: legacyBalance, balances };
      }) : initialState.users,
      comments: Array.isArray(parsed.comments) ? parsed.comments : initialState.comments,
      transactions: Array.isArray(parsed.transactions) ? parsed.transactions.map((record) => {
        const oldStatus = record.status ?? (record.type === "withdraw" ? "pending" : "submitted");
        const validAmount = Number.isFinite(record.amount) && record.amount > 0;
        return {
          ...record,
          amount: validAmount ? record.amount : 0,
          status: validAmount ? (record.type === "deposit" && oldStatus === "submitted" ? "pending" : oldStatus) : "cancelled",
          cancellationReason: validAmount ? record.cancellationReason : "Invalid amount record; safely cancelled without crediting the account.",
        };
      }) : initialState.transactions,
      currencies: currencies.length ? currencies : DEFAULT_CURRENCIES,
      exchangeRates: { marketRates, adjustments, updatedAt: typeof savedRates.updatedAt === "string" ? savedRates.updatedAt : "", source: savedRates.source === "live" ? "live" : "fallback" },
      language: parsed.language === "es" || parsed.language === "pt" || parsed.language === "ko" || parsed.language === "ja" ? parsed.language : "en",
      copy: { ...initialState.copy, ...(parsed.copy ?? {}), features: Array.isArray(parsed.copy?.features) ? parsed.copy.features : initialState.copy.features },
      copyByLanguage: { en: initialState.copy, ...(parsed.copyByLanguage && typeof parsed.copyByLanguage === "object" ? parsed.copyByLanguage : {}), [parsed.language === "es" || parsed.language === "pt" || parsed.language === "ko" || parsed.language === "ja" ? parsed.language : "en"]: { ...initialState.copy, ...(parsed.copy ?? {}) } },
    };
  } catch { return initialState; }
}

type DemoContextValue = {
  state: DemoState;
  setState: React.Dispatch<React.SetStateAction<DemoState>>;
  commitNow: (update: (current: DemoState) => DemoState | null) => boolean;
  saveNow: (next: DemoState) => boolean;
  storageError: string | null;
};
const DemoContext = createContext<DemoContextValue | null>(null);

export function DemoProvider({ children }: { children: React.ReactNode }) {
  const [state, setReactState] = useState<DemoState>(readState);
  const stateRef = useRef(state);
  const [storageError, setStorageError] = useState<string | null>(null);
  const setState: React.Dispatch<React.SetStateAction<DemoState>> = (action) => {
    const next = typeof action === "function" ? action(stateRef.current) : action;
    stateRef.current = next;
    setReactState(next);
  };
  useEffect(() => {
    try { window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); setStorageError(null); }
    catch { setStorageError("Browser storage is full or unavailable; data has not been persisted"); }
  }, [state]);

  const commitNow = (update: (current: DemoState) => DemoState | null) => {
    try {
      const next = update(stateRef.current);
      if (!next) return false;
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
      stateRef.current = next;
      setReactState(next);
      setStorageError(null);
      return true;
    } catch {
      setStorageError("Browser storage is full or unavailable; data has not been persisted");
      return false;
    }
  };

  const saveNow = (next: DemoState) => {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
      stateRef.current = next;
      setReactState(next);
      setStorageError(null);
      return true;
    } catch {
      setStorageError("Browser storage is full or unavailable; data has not been persisted");
      return false;
    }
  };
  return <DemoContext.Provider value={{ state, setState, commitNow, saveNow, storageError }}>{children}</DemoContext.Provider>;
}

export function useDemo() {
  const value = useContext(DemoContext);
  if (!value) throw new Error("useDemo must be used inside DemoProvider");
  return value;
}
