import { createContext, useContext, useEffect, useRef, useState } from "react";
import type { CurrencyConfig, MarketRates, RateAdjustments } from "./exchangeRates";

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
  heroImage: string;
  logoImage: string;
  titleImage: string;
  showOfficialContentButton: boolean;
  exchangeRates: ExchangeRates;
  copy: SiteCopy;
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
  comments: [{ id: "sample-comment", email: "community-demo@jisuheike.test", body: "这里是审核通过的演示评论，内容仅用于展示社区样式，不代表真实用户体验。", approved: true, generated: true }],
  transactions: [],
  announcement: "演示公告：本页面展示交互原型，不提供真实资金服务。",
  currencies: DEFAULT_CURRENCIES,
  telegramText: "Telegram 联系入口 · 演示链接，可在管理后台编辑",
  telegramUrl: "https://t.me/",
  contentTitle: "看见风险，守住边界",
  contentCopy: "以清晰的信息与负责任的讨论，探索数字安全与技术文化。账户、充值和提取均为本地模拟演示。",
  mediaSectionTitle: "",
  mediaSectionContent: "",
  mediaSectionVideo: "",
  showMediaSection: false,
  heroImage: HERO_IMAGE,
  logoImage: "",
  titleImage: "",
  showOfficialContentButton: false,
  exchangeRates: { marketRates: DEFAULT_MARKET_RATES, adjustments: { BTC: 0, ETH: 0, SOL: 0, USDT: 0 }, updatedAt: "", source: "fallback" },
  copy: {
    brandName: "极速黑客",
    heroKicker: "CYBER CULTURE / DEMO PORTAL",
    heroHeadline: "看见风险，",
    heroAccent: "守住边界。",
    heroIntro: "以清晰的信息、负责任的讨论，探索数字安全与技术文化。这里是可交互的网站原型，不代表真实金融或安全服务。",
    featureHeading: "让每一步都更清楚",
    featureIntro: "从安全意识到社区审核，用明确的提示区分事实、演示与个人观点。",
    features: [
      { title: "安全意识优先", body: "分享数字安全与技术文化时，鼓励清晰、谨慎和负责任的表达。" },
      { title: "账户交互演示", body: "在本地体验账户、余额和地址管理界面；所有数值与流程均不可兑换。" },
      { title: "先审核，再公开", body: "用户留言需经演示管理员审核；管理员生成的示例内容始终会被标明。" },
    ],
    editorialHeading: "技术文化，透明表达",
    communityHeading: "社区留言",
    communityIntro: "仅展示已审核内容，不展示发表时间。所有后台生成内容都有演示标识。",
    demoBanner: "原型预览 / LOCAL DEMO　·　余额、充值、提取均为本地模拟，不连接真实钱包",
    financialDisclosure: "USDT、TRC-20、余额、充值与提取相关展示均为演示界面，不处理真实资产、不验证地址，也不应向示例地址转账。",
    aboutHeading: "以清晰为先，以边界为本",
    aboutIntro: "一个网络安全主题的界面演示项目。",
    aboutBody: "“极速黑客”是一个中文网络安全主题交互原型，展示响应式首页、账户界面、评论审核和本地管理面板。项目不代表安全审计机构、交易平台或任何受监管金融服务。\n\n注册、登录、密码、评论、余额和管理设置仅保存在当前浏览器的演示存储中，没有真实身份认证、后台账户隔离或跨设备同步。请勿输入个人密码或敏感信息。\n\nUSDT、TRC-20、充值、提取和余额元素只用于界面演示；本站不连接钱包、不验证链上地址、不接受充值、不执行转账，演示地址不可用于任何付款或收款。\n\n管理员生成的示例评论会带有“站方内容”标识，以区别于用户投稿，不应被理解为真实用户体验或推荐。",
    footerNote: "网络安全主题交互原型 · 不提供金融服务",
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
          cancellationReason: validAmount ? record.cancellationReason : "金额记录异常，已安全取消且不会入账。",
        };
      }) : initialState.transactions,
      currencies: currencies.length ? currencies : DEFAULT_CURRENCIES,
      exchangeRates: { marketRates, adjustments, updatedAt: typeof savedRates.updatedAt === "string" ? savedRates.updatedAt : "", source: savedRates.source === "live" ? "live" : "fallback" },
      copy: { ...initialState.copy, ...(parsed.copy ?? {}), features: Array.isArray(parsed.copy?.features) ? parsed.copy.features : initialState.copy.features },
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
    catch { setStorageError("浏览器存储空间不足或不可用，数据尚未持久保存"); }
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
      setStorageError("浏览器存储空间不足或不可用，数据尚未持久保存");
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
      setStorageError("浏览器存储空间不足或不可用，数据尚未持久保存");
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
