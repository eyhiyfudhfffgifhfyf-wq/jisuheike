import { useEffect, useMemo, useState, type ChangeEvent, type FormEvent } from "react";
import { Link } from "wouter";
import { ArrowLeft, Ban, Check, ImagePlus, Megaphone, Pencil, Pin, Settings2, ShieldAlert, Sparkles, Users, X, Save, LogOut, RefreshCw } from "lucide-react";
import { useDemo, type DemoComment, type DemoState } from "../lib/demoStore";
import { readImageDataUrl, readVideoDataUrl } from "../lib/imageData";
import { createWithdrawalPinCredentials, isSixDigitPin } from "../lib/withdrawalPin";
import { formatNewYorkDateTime } from "../lib/dateTime";
import { currentTargets, fetchMarketRates, getDefaultCoinGeckoId, getEffectiveRate, offsetsFromTargets } from "../lib/exchangeRates";
import { LANGUAGE_OPTIONS, localizedCopy, type Language } from "../lib/i18n";

const ADMIN_PASSWORD_SHA256 = "c4318372f98f4c46ed3a32c16ee4d7a76c832886d887631c0294b3314f34edf1";
const MAX_DEMO_AMOUNT = 1_000_000_000;
const MAX_DEMO_BALANCE = 1_000_000_000_000;
const DEFAULT_CURRENCY_SYMBOLS = new Set(["BTC", "ETH", "SOL", "USDT"]);
const generatedLines = [
  "网络安全讨论应先厘清信息来源，并尊重每个人的隐私边界。",
  "分享技术知识时，清晰说明适用范围与风险同样重要。",
  "良好的社区交流，始于审慎表达、彼此尊重与持续核实。",
];

async function sha256(text: string): Promise<string> {
  const bytes = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return Array.from(new Uint8Array(bytes), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

function existingAdminSession() {
  try { return window.sessionStorage.getItem("jisuheike-admin-session-v2") === "open"; } catch { return false; }
}

export default function AdminPage() {
  const { state, setState, commitNow, saveNow } = useDemo();
  const [isAdmin, setIsAdmin] = useState(existingAdminSession);
  const [adminUsername, setAdminUsername] = useState("");
  const [adminPassword, setAdminPassword] = useState("");
  const [loginError, setLoginError] = useState("");
  const [tab, setTab] = useState<"accounts" | "content" | "comments" | "transactions">("accounts");
  const [newEmail, setNewEmail] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [newCurrencySymbol, setNewCurrencySymbol] = useState("");
  const [newCurrencyId, setNewCurrencyId] = useState("");
  const [currencyAdding, setCurrencyAdding] = useState(false);
  const [adjustments, setAdjustments] = useState<Record<string, string>>({});
  const [balanceCurrencies, setBalanceCurrencies] = useState<Record<string, string>>({});
  const [passwords, setPasswords] = useState<Record<string, string>>({});
  const [withdrawalPins, setWithdrawalPins] = useState<Record<string, string>>({});
  const [status, setStatus] = useState("");
  const [editing, setEditing] = useState<Record<string, string>>({});
  const [replyDrafts, setReplyDrafts] = useState<Record<string, string>>({});
  const [newCommentBody, setNewCommentBody] = useState("");
  const [newCommentImage, setNewCommentImage] = useState("");
  const [rejectionReasons, setRejectionReasons] = useState<Record<string, string>>({});
  const [counter, setCounter] = useState(0);
  const [draft, setDraft] = useState<DemoState>(state);
  const [contentLanguage, setContentLanguage] = useState<Language>("en");
  const [rateSyncing, setRateSyncing] = useState(false);
  const [rateTargets, setRateTargets] = useState<Record<string, string>>(() => Object.fromEntries(Object.entries(currentTargets(state.currencies.map((currency) => currency.symbol), state.exchangeRates.marketRates, state.exchangeRates.adjustments)).map(([symbol, rate]) => [symbol, String(rate)])));
  const [rateTargetEdited, setRateTargetEdited] = useState<Record<string, boolean>>({});
  const publicComments = useMemo(() => state.comments, [state.comments]);
  useEffect(() => {
    const selectedCopy = state.copyByLanguage?.[contentLanguage] ?? localizedCopy(state.copy, contentLanguage);
    setDraft({ ...state, copy: selectedCopy });
    const targets = currentTargets(state.currencies.map((currency) => currency.symbol), state.exchangeRates.marketRates, state.exchangeRates.adjustments);
    setRateTargets(Object.fromEntries(Object.entries(targets).map(([symbol, rate]) => [symbol, String(rate)])));
    setRateTargetEdited({});
  }, [state, contentLanguage]);

  const login = async (event: FormEvent) => {
    event.preventDefault();
    setLoginError("");
    try {
      if (adminUsername.trim() !== "admin" || await sha256(adminPassword) !== ADMIN_PASSWORD_SHA256) { setLoginError("后台账号或密码不正确。"); return; }
      window.sessionStorage.setItem("jisuheike-admin-session-v2", "open");
      setIsAdmin(true);
      setAdminUsername("");
      setAdminPassword("");
    } catch {
      setLoginError("当前浏览器无法验证后台演示密码，请使用安全上下文打开预览。");
    }
  };

  const logout = () => {
    try { window.sessionStorage.removeItem("jisuheike-admin-session-v2"); } catch { /* ignore unavailable storage */ }
    setIsAdmin(false);
  };

  const addAccount = (event: FormEvent) => {
    event.preventDefault();
    const email = newEmail.trim().toLowerCase();
    if (!email.includes("@") || newPassword.length < 6) { setStatus("请提供有效邮箱和至少 6 位演示密码。"); return; }
    if (state.users.some((user) => user.email.toLowerCase() === email)) { setStatus("该邮箱已存在于本地账户列表。"); return; }
    setState((old) => ({ ...old, users: [...old.users, { id: crypto.randomUUID(), email, name: email.split("@")[0], balance: 0, balances: {}, banned: false, password: newPassword, wallet: "" }] }));
    setNewEmail(""); setNewPassword(""); setStatus("账户已添加到当前浏览器。");
  };

  const changeBalance = (email: string, sign: 1 | -1) => {
    const amount = Number(adjustments[email] ?? "0");
    const currency = balanceCurrencies[email] ?? state.currencies[0]?.symbol ?? "USDT";
    if (!Number.isFinite(amount) || amount <= 0 || amount > MAX_DEMO_AMOUNT) { setStatus(`请输入大于 0 且不超过 ${MAX_DEMO_AMOUNT.toLocaleString()} 的调整金额。`); return; }
    let failure = "";
    const saved = commitNow((old) => {
      const user = old.users.find((entry) => entry.email === email);
      if (!user) { failure = "余额调整失败：找不到此账户。"; return null; }
      if (!Number.isFinite(user.balance) || user.balance < 0) { failure = "余额调整失败：账户余额异常。"; return null; }
      const rate = getEffectiveRate(old.exchangeRates.marketRates, old.exchangeRates.adjustments, currency);
      const balances = { ...(user.balances ?? {}) };
      const currentToken = Number.isFinite(balances[currency]) ? balances[currency] : currency === "USDT" ? user.balance : 0;
      const rawNextToken = currentToken + sign * amount;
      const nextToken = Math.max(0, rawNextToken);
      const nextBalance = Math.max(0, Math.round((user.balance + sign * amount * rate) * 100) / 100);
      const frozen = old.transactions.filter((record) => record.email === email && record.type === "withdraw" && record.status === "pending").reduce((sum, record) => sum + record.amount, 0);
      if (!Number.isFinite(rate) || rate <= 0 || !Number.isFinite(nextBalance) || nextBalance > MAX_DEMO_BALANCE) { failure = "余额调整失败：操作后余额超出本地模拟上限或汇率不可用。"; return null; }
      if (sign < 0 && rawNextToken < -1e-9) { failure = `余额减少失败：${currency} 可用余额不足。`; return null; }
      if (sign < 0 && nextBalance + 1e-9 < frozen) { failure = `余额减少失败：${frozen.toFixed(2)} USD 已冻结，不能调减冻结部分。`; return null; }
      balances[currency] = nextToken;
      return { ...old, users: old.users.map((entry) => entry.email === email ? { ...entry, balance: nextBalance, balances } : entry) };
    });
    setStatus(saved ? `已调整 ${email} 的 ${currency} 余额 ${sign > 0 ? "+" : "−"}${amount.toFixed(8)}。` : failure || "余额调整失败：浏览器未能保存，请检查本地存储空间后重试。");
  };

  const approveWithdrawal = (id: string) => {
    let failure = "";
    let processed: { email: string; amount: number } = { email: "", amount: 0 };
    const saved = commitNow((old) => {
      const record = old.transactions.find((entry) => entry.id === id);
      if (!record || record.type !== "withdraw" || record.status !== "pending") { failure = "审核未执行：此提款申请已处理或不存在。"; return null; }
      const user = old.users.find((entry) => entry.email === record.email);
      if (!user || user.balance + 1e-9 < record.amount) { failure = "审核失败：账户余额不足以结算此冻结申请，请先检查账户调整记录。"; return null; }
      if (!Number.isFinite(record.amount) || record.amount <= 0 || record.amount > MAX_DEMO_AMOUNT || !Number.isFinite(user.balance)) { failure = "审核失败：提款金额或账户余额异常。"; return null; }
      const nextBalance = Math.round((user.balance - record.amount) * 100) / 100;
      if (!Number.isFinite(nextBalance) || nextBalance < 0) { failure = "审核失败：提款结算金额异常。"; return null; }
      const balances = { ...(user.balances ?? {}) };
      let remainingUsd = record.amount;
      const deductionOrder = ["USDT", ...old.currencies.map((currency) => currency.symbol).filter((symbol) => symbol !== "USDT")];
      for (const symbol of deductionOrder) {
        const rate = getEffectiveRate(old.exchangeRates.marketRates, old.exchangeRates.adjustments, symbol);
        const current = Number.isFinite(balances[symbol]) ? balances[symbol] : symbol === "USDT" ? user.balance : 0;
        if (rate <= 0 || current <= 0 || remainingUsd <= 0) continue;
        const take = Math.min(current, remainingUsd / rate);
        balances[symbol] = Math.max(0, current - take);
        remainingUsd -= take * rate;
      }
      if (remainingUsd > 0.01) { failure = "审核失败：各币种余额不足以结算此提款申请。"; return null; }
      processed = { email: record.email, amount: record.amount };
      return {
        ...old,
        users: old.users.map((entry) => entry.email === record.email ? { ...entry, balance: nextBalance, balances } : entry),
        transactions: old.transactions.map((entry) => entry.id === id && entry.status === "pending" ? { ...entry, status: "approved" } : entry),
      };
    });
    setStatus(saved && processed ? `已通过提款申请：${processed.amount.toFixed(2)} 已从 ${processed.email} 余额扣除。` : failure || "审核失败：浏览器未能保存，请检查本地存储空间后重试。");
  };

  const rejectWithdrawal = (id: string) => {
    const reason = (rejectionReasons[id] ?? "").trim();
    if (!reason) { setStatus("请填写驳回原因后再提交。"); return; }
    let failure = "";
    let rejectedAmount = 0;
    const saved = commitNow((old) => {
      const record = old.transactions.find((entry) => entry.id === id);
      if (!record || record.type !== "withdraw" || record.status !== "pending") { failure = "驳回未执行：此提款申请已处理或不存在。"; return null; }
      rejectedAmount = record.amount;
      return { ...old, transactions: old.transactions.map((entry) => entry.id === id && entry.status === "pending" ? { ...entry, status: "rejected", rejectionReason: reason } : entry) };
    });
    if (saved) setRejectionReasons((old) => ({ ...old, [id]: "" }));
    setStatus(saved ? `已驳回提款申请；${rejectedAmount.toFixed(2)} 冻结金额已退回可用余额。` : failure || "驳回失败：浏览器未能保存，请检查本地存储空间后重试。");
  };

  const approveDeposit = (id: string) => {
    let failure = "";
    let processedEmail = "";
    let processedAmount = 0;
    const saved = commitNow((old) => {
      const record = old.transactions.find((entry) => entry.id === id);
      if (!record || record.type !== "deposit" || record.status !== "pending") { failure = "审核未执行：此充值申请已处理或不存在。"; return null; }
      const user = old.users.find((entry) => entry.email === record.email);
      if (!user) { failure = "审核失败：找不到充值账户，未进行入账。"; return null; }
      if (!Number.isFinite(record.amount) || record.amount <= 0 || record.amount > MAX_DEMO_AMOUNT || !Number.isFinite(user.balance) || user.balance < 0) { failure = "审核失败：充值金额或账户余额异常。"; return null; }
      const nextBalance = Math.round((user.balance + record.amount) * 100) / 100;
      if (!Number.isFinite(nextBalance) || nextBalance > MAX_DEMO_BALANCE) { failure = "审核失败：入账后余额超出本地模拟上限。"; return null; }
      const currency = record.currency ?? "USDT";
      const currencyAmount = Number.isFinite(record.currencyAmount) && record.currencyAmount! > 0 ? record.currencyAmount! : record.amount;
      const balances = { ...(user.balances ?? {}) };
      const currentToken = Number.isFinite(balances[currency]) ? balances[currency] : currency === "USDT" ? user.balance : 0;
      balances[currency] = currentToken + currencyAmount;
      processedEmail = record.email;
      processedAmount = record.amount;
      return {
        ...old,
        users: old.users.map((entry) => entry.email === record.email ? { ...entry, balance: nextBalance, balances } : entry),
        transactions: old.transactions.map((entry) => entry.id === id && entry.status === "pending" ? { ...entry, status: "approved" } : entry),
      };
    });
    setStatus(saved && processedEmail ? `已通过充值申请：${processedAmount.toFixed(2)} 已计入 ${processedEmail} 的余额。` : failure || "审核失败：浏览器未能保存，请检查本地存储空间后重试。");
  };

  const rejectDeposit = (id: string) => {
    const reason = (rejectionReasons[id] ?? "").trim();
    if (!reason) { setStatus("请填写驳回原因后再提交。"); return; }
    let failure = "";
    const saved = commitNow((old) => {
      const record = old.transactions.find((entry) => entry.id === id);
      if (!record || record.type !== "deposit" || record.status !== "pending") { failure = "驳回未执行：此充值申请已处理或不存在。"; return null; }
      return { ...old, transactions: old.transactions.map((entry) => entry.id === id && entry.status === "pending" ? { ...entry, status: "rejected", rejectionReason: reason } : entry) };
    });
    if (saved) setRejectionReasons((old) => ({ ...old, [id]: "" }));
    setStatus(saved ? "已驳回充值申请；未增加账户余额。" : failure || "驳回失败：浏览器未能保存，请检查本地存储空间后重试。");
  };

  const cancelDeposit = (id: string) => {
    const reason = (rejectionReasons[id] ?? "").trim();
    let failure = "";
    const saved = commitNow((old) => {
      const record = old.transactions.find((entry) => entry.id === id);
      if (!record || record.type !== "deposit" || record.status !== "pending") { failure = "取消未执行：此充值申请已处理或不存在。"; return null; }
      return { ...old, transactions: old.transactions.map((entry) => entry.id === id && entry.status === "pending" ? { ...entry, status: "cancelled", cancellationReason: reason || undefined } : entry) };
    });
    if (saved) setRejectionReasons((old) => ({ ...old, [id]: "" }));
    setStatus(saved ? "已取消充值申请；未增加账户余额。" : failure || "取消失败：浏览器未能保存，请检查本地存储空间后重试。");
  };

  const toggleBan = (email: string) => setState((old) => ({ ...old, users: old.users.map((user) => user.email === email ? { ...user, banned: !user.banned } : user) }));
  const changePassword = (email: string) => {
    const password = passwords[email] ?? "";
    if (password.length < 6) { setStatus("新演示密码至少需要 6 位。"); return; }
    setState((old) => ({ ...old, users: old.users.map((user) => user.email === email ? { ...user, password } : user) }));
    setPasswords((old) => ({ ...old, [email]: "" })); setStatus(`已更新 ${email} 的本地演示密码。`);
  };

  const setUserWithdrawalPin = async (email: string) => {
    const pin = withdrawalPins[email] ?? "";
    if (!isSixDigitPin(pin)) { setStatus("提款密码必须为 6 位数字。"); return; }
    try {
      const credentials = await createWithdrawalPinCredentials(pin);
      let failure = "";
      const saved = commitNow((old) => {
        if (!old.users.some((user) => user.email === email)) { failure = "重设失败：找不到此账户。"; return null; }
        return { ...old, users: old.users.map((user) => user.email === email ? { ...user, ...credentials } : user) };
      });
      if (!saved) { setStatus(failure || "重设失败：浏览器未能保存，请检查本地存储空间后重试。"); return; }
      setWithdrawalPins((old) => ({ ...old, [email]: "" }));
      setStatus(`已为 ${email} 重设本地演示提款密码。`);
    } catch {
      setStatus("当前浏览器无法安全处理提款密码，请使用支持 Web Crypto 的安全上下文。");
    }
  };

  const handleUpload = async (key: "heroImage" | "logoImage" | "titleImage" | "popupImage", event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]; if (!file) return;
    try { const image = await readImageDataUrl(file); setDraft((old) => ({ ...old, [key]: image })); setStatus("图片已压缩并替换预览；点击“保存站点内容”后会应用到前台。"); }
    catch (error) { setStatus(error instanceof Error ? error.message : "无法上传图片。"); }
    event.target.value = "";
  };

  const handleMediaVideo = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]; if (!file) return;
    try { const video = await readVideoDataUrl(file); setDraft((old) => ({ ...old, mediaSectionVideo: video })); setStatus("视频已添加；时长不超过 5 分钟，点击“保存站点内容”后会显示在前台。"); }
    catch (error) { setStatus(error instanceof Error ? error.message : "无法上传视频。"); }
    event.target.value = "";
  };

  const handleCommentImage = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    try {
      setNewCommentImage(await readImageDataUrl(file));
      setStatus("评论图片已压缩并添加。");
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "无法添加评论图片。");
    }
    event.target.value = "";
  };

  const addAdminComment = (event: FormEvent) => {
    event.preventDefault();
    const body = newCommentBody.trim();
    if (!body && !newCommentImage) { setStatus("请填写评论内容或选择一张图片。"); return; }
    const isOfficialContent = state.showOfficialContentButton;
    const comment: DemoComment = {
      id: crypto.randomUUID(),
      email: isOfficialContent ? "极速黑客编辑部" : "admin@jisuheike.local",
      body,
      image: newCommentImage || undefined,
      approved: true,
      generated: isOfficialContent,
    };
    const saved = commitNow((old) => ({ ...old, comments: [comment, ...old.comments] }));
    if (!saved) { setStatus("新增失败：浏览器未能保存评论，请检查本地存储空间后重试。"); return; }
    setNewCommentBody("");
    setNewCommentImage("");
    setStatus("评论已发布到前台；匿名显示并保留站方内容标识。");
  };

  const addCurrency = async (event: FormEvent) => {
    event.preventDefault();
    const symbol = newCurrencySymbol.trim().toUpperCase();
    const coinGeckoId = (newCurrencyId.trim() || getDefaultCoinGeckoId(symbol)).toLowerCase();
    if (!/^[A-Z0-9]{2,12}$/.test(symbol)) { setStatus("币种代码需为 2–12 位英文字母或数字，例如 USDC。"); return; }
    if (!/^[a-z0-9-]+$/.test(coinGeckoId)) { setStatus("请填写有效 CoinGecko ID；BTC、ETH、SOL、USDT、USDC 可自动识别。"); return; }
    if (draft.currencies.some((currency) => currency.symbol === symbol)) { setStatus(`${symbol} 已存在。`); return; }
    setCurrencyAdding(true);
    try {
      const market = await fetchMarketRates([{ symbol, coinGeckoId }]);
      const currency = { symbol, coinGeckoId, depositAddress: "" };
      setDraft((old) => ({ ...old, currencies: [...old.currencies, currency], exchangeRates: { ...old.exchangeRates, marketRates: { ...old.exchangeRates.marketRates, ...market }, adjustments: { ...old.exchangeRates.adjustments, [symbol]: 0 }, updatedAt: new Date().toISOString(), source: "live" } }));
      setRateTargets((old) => ({ ...old, [symbol]: String(market[symbol]) })); setRateTargetEdited((old) => ({ ...old, [symbol]: false }));
      setNewCurrencySymbol(""); setNewCurrencyId(""); setStatus(`${symbol} 已添加并同步市场价；请设置充值地址后保存站点内容。`);
    } catch (error) { setStatus(error instanceof Error ? error.message : `添加 ${symbol} 失败，请检查 CoinGecko ID。`); }
    finally { setCurrencyAdding(false); }
  };

  const saveContent = () => {
    try {
      const link = new URL(draft.telegramUrl);
      if (link.protocol !== "https:") { setStatus("保存失败：Telegram 联系链接必须以 https:// 开头。"); return; }
    } catch { setStatus("保存失败：Telegram 联系链接格式无效。"); return; }
    const symbols = draft.currencies.map((currency) => currency.symbol);
    const editedCurrencies = symbols.filter((currency) => rateTargetEdited[currency]);
    const referenceTime = Date.parse(draft.exchangeRates.updatedAt);
    const hasFreshMarketReference = draft.exchangeRates.source === "live" && Number.isFinite(referenceTime) && Date.now() - referenceTime >= 0 && Date.now() - referenceTime <= 300_000;
    if (editedCurrencies.length > 0 && !hasFreshMarketReference) { setStatus("请先刷新当前市场价，再设置币种模拟价，确保按最新市场价计算差额。"); return; }
    const targetValues = currentTargets(symbols, draft.exchangeRates.marketRates, draft.exchangeRates.adjustments);
    for (const currency of editedCurrencies) {
      const target = Number(rateTargets[currency]);
      if (!Number.isFinite(target) || target <= 0) { setStatus(`${currency} 模拟价必须是大于 0 的有效金额。`); return; }
      targetValues[currency] = target;
    }
    const nextAdjustments = offsetsFromTargets(targetValues, draft.exchangeRates.marketRates, symbols);
    const nextCopyByLanguage = { ...(state.copyByLanguage ?? {}), [contentLanguage]: draft.copy };
    const next = { ...draft, copy: state.language === contentLanguage ? draft.copy : state.copy, copyByLanguage: nextCopyByLanguage, exchangeRates: { ...draft.exchangeRates, adjustments: nextAdjustments } };
    if (saveNow(next)) setStatus("保存成功：站点内容和各币种独立调整已写入当前浏览器；未调整的币种继续跟随市场。");
    else setStatus("保存失败：浏览器未能写入数据。请缩小图片或移除部分内容后重试。");
  };

  const refreshMarketReference = async () => {
    setRateSyncing(true);
    try {
      const marketRates = await fetchMarketRates(draft.currencies);
      const refreshedRates = { ...draft.exchangeRates, marketRates: { ...draft.exchangeRates.marketRates, ...marketRates }, updatedAt: new Date().toISOString(), source: "live" as const };
      setDraft((old) => ({ ...old, exchangeRates: refreshedRates }));
      const targets = currentTargets(draft.currencies.map((currency) => currency.symbol), refreshedRates.marketRates, refreshedRates.adjustments);
      setRateTargets(Object.fromEntries(Object.entries(targets).map(([symbol, rate]) => [symbol, String(rate)])));
      setRateTargetEdited({});
      setStatus("市场参考价已刷新。保存的币种差额会继续叠加在市场价上；未调整币种随市场变化。");
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "刷新市场参考价失败，请稍后重试。");
    } finally {
      setRateSyncing(false);
    }
  };

  const updateComment = (id: string, patch: { body?: string; approved?: boolean; adminReply?: string }) => setState((old) => ({ ...old, comments: old.comments.map((comment) => comment.id === id ? { ...comment, ...patch } : comment) }));
  const togglePinned = (id: string) => {
    const comment = state.comments.find((entry) => entry.id === id);
    if (!comment?.generated) return;
    setState((old) => ({ ...old, comments: old.comments.map((entry) => entry.id === id ? { ...entry, pinned: !entry.pinned } : entry) }));
    setStatus(comment.pinned ? "已取消置顶站方内容。" : "站方内容已置顶到首页评论顶部。");
  };
  const saveCommentReply = (commentId: string) => {
    const existingReply = state.comments.find((comment) => comment.id === commentId)?.adminReply ?? "";
    const reply = (replyDrafts[commentId] ?? existingReply).trim();
    const next = {
      ...state,
      comments: state.comments.map((comment) => comment.id === commentId ? { ...comment, adminReply: reply || undefined } : comment),
    };
    if (!saveNow(next)) {
      setStatus("回复保存失败：浏览器存储空间不足或不可用，请缩短回复或清理部分本地内容后重试。");
      return;
    }
    setReplyDrafts((old) => { const updated = { ...old }; delete updated[commentId]; return updated; });
    setStatus(reply ? "站方回复已保存至当前浏览器。" : "该条站方回复已清除。");
  };
  const generateComment = () => {
    const body = generatedLines[counter % generatedLines.length]; setCounter((n) => n + 1);
    setState((old) => ({ ...old, comments: [{ id: crypto.randomUUID(), email: "极速黑客编辑部", body, approved: true, generated: true }, ...old.comments] }));
    setStatus("已发布一条站方内容；前台会以匿名账户展示并保留站方内容标识。");
  };

  if (!isAdmin) return <main><div className="demo-strip">ADMIN LOGIN / /adminadmin9988</div><div className="page-wrap"><div className="page-heading"><div><span className="eyebrow">RESTRICTED DEMO</span><h1>后台登录</h1><p>后台入口：/adminadmin9988</p></div><Link href="/" className="button button-ghost"><ArrowLeft size={14} />返回主页</Link></div><section className="admin-login-card panel-card" style={{ maxWidth: 520, margin: "0 auto 48px" }}><form className="stack-form" onSubmit={login}><label>后台账号<input autoFocus type="text" autoComplete="username" required value={adminUsername} onChange={(event) => setAdminUsername(event.target.value)} placeholder="输入后台账号" /></label><label>后台密码<input type="password" autoComplete="current-password" required value={adminPassword} onChange={(event) => setAdminPassword(event.target.value)} placeholder="输入后台密码" /></label>{loginError && <p className="form-error">{loginError}</p>}<button className="button button-primary button-wide" type="submit">登录后台</button></form><div className="demo-warning" style={{ marginTop: 16 }}><ShieldAlert size={17} /><span>此为前端原型门禁，不是服务端安全认证；密码校验可被绕过，绝不可用于生产后台或真实账户。</span></div></section></div></main>;

  return <main>
    <div className="demo-strip">ADMIN CONSOLE / LOCAL ONLY　·　无服务端权限控制</div>
    <div className="page-wrap"><div className="page-heading"><div><span className="eyebrow">CONTROL ROOM / DEMO</span><h1>管理后台</h1><p>管理本浏览器中的演示数据。后台密码只提供原型界面门禁，不代表真实权限保护。</p></div><div className="button-row"><button className="button button-ghost" onClick={logout}><LogOut size={14} />退出后台</button><Link href="/" className="button button-ghost"><ArrowLeft size={14} />返回主页</Link></div></div>
      <div className="demo-warning"><ShieldAlert size={18} /><span><strong>本地数据提醒：</strong>此页面对当前浏览器数据进行演示性修改，不影响其他访客，不连接数据库或钱包。请勿在真实账户上使用。</span></div>
      <div className="admin-tabs"><button className={`tab-button ${tab === "accounts" ? "active" : ""}`} onClick={() => setTab("accounts")}><Users size={13} style={{ verticalAlign: "-2px", marginRight: 6 }} />账户管理</button><button className={`tab-button ${tab === "content" ? "active" : ""}`} onClick={() => setTab("content")}><Settings2 size={13} style={{ verticalAlign: "-2px", marginRight: 6 }} />站点内容</button><button className={`tab-button ${tab === "comments" ? "active" : ""}`} onClick={() => setTab("comments")}><Pencil size={13} style={{ verticalAlign: "-2px", marginRight: 6 }} />评论审核</button><button className={`tab-button ${tab === "transactions" ? "active" : ""}`} onClick={() => setTab("transactions")}>充值/提款记录</button></div>

      {tab === "accounts" && <section className="admin-section admin-grid">
        <div className="admin-card admin-wide"><h2>账户列表</h2><p>可调整账户余额、禁止登录并重设提款密码。所有改动仅保存在此浏览器。</p>
          {state.users.map((user) => <article className="account-row" key={user.id}><div><div className="account-email">{user.email}</div><div className="account-meta">{user.banned ? "已禁止登录" : "允许登录"}　·　${user.balance.toFixed(2)} USD</div><div className="account-meta">{Object.entries(user.balances ?? {}).filter(([, amount]) => Number(amount) > 0).map(([symbol, amount]) => `${Number(amount).toLocaleString(undefined, { maximumFractionDigits: 8 })} ${symbol}`).join(" · ") || "暂无代币余额"}</div></div><select className="field row-balance" aria-label={`${user.email}余额币种`} value={balanceCurrencies[user.email] ?? state.currencies[0]?.symbol ?? "USDT"} onChange={(event) => setBalanceCurrencies((old) => ({ ...old, [user.email]: event.target.value }))}>{state.currencies.map((currency) => <option key={currency.symbol} value={currency.symbol}>{currency.symbol}</option>)}</select><input className="field row-balance" type="number" min="0.00000001" max={MAX_DEMO_AMOUNT} step="any" aria-label={`${user.email}余额调整数量`} value={adjustments[user.email] ?? "1"} onChange={(event) => setAdjustments((old) => ({ ...old, [user.email]: event.target.value }))} />
            <div className="row-controls"><button className="tiny-button good" onClick={() => changeBalance(user.email, 1)}>＋ 增加</button><button className="tiny-button" onClick={() => changeBalance(user.email, -1)}>− 减少</button><button className={`tiny-button ${user.banned ? "good" : "danger"}`} onClick={() => toggleBan(user.email)}><Ban size={12} style={{ verticalAlign: "-2px", marginRight: 4 }} />{user.banned ? "恢复登录" : "禁止登录"}</button></div>
            <div className="row-controls" style={{ gridColumn: "1/-1", justifyContent: "flex-start" }}><input className="field" type="password" minLength={6} placeholder="设置新演示密码（至少 6 位）" value={passwords[user.email] ?? ""} onChange={(event) => setPasswords((old) => ({ ...old, [user.email]: event.target.value }))} /><button className="tiny-button" onClick={() => changePassword(user.email)}>更新密码</button></div>
            <div className="row-controls" style={{ gridColumn: "1/-1", justifyContent: "flex-start" }}><input className="field" type="password" inputMode="numeric" autoComplete="new-password" maxLength={6} pattern="[0-9]{6}" placeholder="重设提款密码（6 位数字）" value={withdrawalPins[user.email] ?? ""} onChange={(event) => setWithdrawalPins((old) => ({ ...old, [user.email]: event.target.value.replace(/\D/g, "").slice(0, 6) }))} /><button className="tiny-button" onClick={() => void setUserWithdrawalPin(user.email)}>重设提款密码</button></div>
          </article>)}
        </div>
        <div className="admin-card"><h2>手动添加账户</h2><p>仅创建当前浏览器中的本地账户。</p><form className="stack-form" onSubmit={addAccount}><label>邮箱<input type="email" required value={newEmail} onChange={(event) => setNewEmail(event.target.value)} placeholder="name@example.com" /></label><label>初始账户密码<input type="password" minLength={6} required value={newPassword} onChange={(event) => setNewPassword(event.target.value)} placeholder="至少 6 位" /></label><button className="button button-primary" type="submit">添加账户</button></form></div>
        <div className="admin-card"><h2>余额操作说明</h2><p>此数值只是当前设备里的演示状态。减少操作最低到 0，不会产生或追回任何真实资金。</p><div className="status-tag">NON-REDEEMABLE DEMO</div></div>
      </section>}

      {tab === "content" && <section className="admin-section admin-grid">
        <div className="admin-card admin-wide"><h2>前台语言内容</h2><p>后台界面固定显示中文；请选择一种前台语言，编辑后保存即可让访客切换语言时自动显示对应内容。</p><div className="review-controls"><label className="field-label">正在编辑的前台语言<select className="field" value={contentLanguage} onChange={(event) => setContentLanguage(event.target.value as Language)}>{LANGUAGE_OPTIONS.map((option) => <option key={option.code} value={option.code}>{option.nativeLabel} ({option.label})</option>)}</select></label></div></div>
        <div className="admin-card admin-wide"><h2><ImagePlus size={16} style={{ verticalAlign: "-3px", marginRight: 7 }} />品牌与图片</h2><p>选择后会自动压缩为适合本地演示使用的图片预览；确认无误后点击“保存站点内容”应用更改。</p><div className="admin-grid">
          <div className="admin-card"><h2>Logo 图片</h2>{draft.logoImage && <img className="admin-photo-preview" src={draft.logoImage} alt="当前 Logo" />}<label className="file-field">新增/替换 Logo<input type="file" accept="image/*" onChange={(event) => handleUpload("logoImage", event)} /></label>{draft.logoImage && <button className="tiny-button danger" onClick={() => setDraft((old) => ({ ...old, logoImage: "" }))}>恢复图形标志</button>}</div>
          <div className="admin-card"><h2>顶部横幅图</h2>{draft.heroImage && <img className="admin-photo-preview" src={draft.heroImage} alt="当前顶部横幅" />}<label className="file-field">新增/替换横幅<input type="file" accept="image/*" onChange={(event) => handleUpload("heroImage", event)} /></label></div>
          <div className="admin-card"><h2>标题配图</h2>{draft.titleImage && <img className="admin-photo-preview" src={draft.titleImage} alt="当前标题配图" />}<label className="file-field">新增/替换标题图<input type="file" accept="image/*" onChange={(event) => handleUpload("titleImage", event)} /></label>{draft.titleImage && <button className="tiny-button danger" onClick={() => setDraft((old) => ({ ...old, titleImage: "" }))}>移除配图</button>}</div>
          <div className="admin-card"><h2>公告内容</h2><textarea className="field" rows={3} value={draft.announcement} onChange={(event) => setDraft((old) => ({ ...old, announcement: event.target.value }))} placeholder="单行公告" /></div>
        </div></div>
        <div className="admin-card admin-wide">
          <h2>前台弹窗</h2>
          <p>关闭时前台不显示；打开后，访客进入网站时会看到这条弹窗。标题、内容和图片均可编辑。</p>
          <div className="toggle-row"><label className="toggle-label"><input type="checkbox" checked={draft.showPopup} onChange={(event) => setDraft((old) => ({ ...old, showPopup: event.target.checked }))} /><span>显示前台弹窗</span></label><span className="status-tag">{draft.showPopup ? "已开启" : "已关闭"}</span></div>
          <div className="admin-grid" style={{ marginTop: 12 }}>
            <label className="field-label">标题<input className="field" value={draft.popupTitle} onChange={(event) => setDraft((old) => ({ ...old, popupTitle: event.target.value }))} placeholder="输入弹窗标题" /></label>
            <label className="field-label" style={{ gridColumn: "1/-1" }}>内容<textarea className="field" rows={4} value={draft.popupContent} onChange={(event) => setDraft((old) => ({ ...old, popupContent: event.target.value }))} placeholder="输入弹窗内容" /></label>
          </div>
          {draft.popupImage && <div className="managed-popup-image"><img className="admin-photo-preview" src={draft.popupImage} alt="当前弹窗图片" /><button type="button" className="tiny-button danger" onClick={() => setDraft((old) => ({ ...old, popupImage: "" }))}>移除弹窗图片</button></div>}
          <div className="review-controls"><label className="button button-ghost file-pick">{draft.popupImage ? "更换弹窗图片" : "添加弹窗图片"}<input type="file" accept="image/*" onChange={(event) => handleUpload("popupImage", event)} /></label><span className="account-meta">图片会自动压缩并保存在当前浏览器</span></div>
        </div>
        <div className="admin-card admin-wide managed-media-editor">
          <h2>首页内容视频栏</h2>
          <p>该内容会显示在首页账户卡片下方。标题、正文和视频均可编辑；视频时长限制为 5 分钟以内。</p>
          <div className="toggle-row"><label className="toggle-label"><input type="checkbox" checked={draft.showMediaSection} onChange={(event) => setDraft((old) => ({ ...old, showMediaSection: event.target.checked }))} /><span>显示这一栏</span></label><span className="status-tag">{draft.showMediaSection ? "前台已显示" : "前台已隐藏"}</span></div>
          <div className="admin-grid" style={{ marginTop: 12 }}>
            <label className="field-label">标题<input className="field" value={draft.mediaSectionTitle} onChange={(event) => setDraft((old) => ({ ...old, mediaSectionTitle: event.target.value }))} placeholder="输入前台显示标题" /></label>
            <label className="field-label" style={{ gridColumn: "1/-1" }}>内容<textarea className="field" rows={4} value={draft.mediaSectionContent} onChange={(event) => setDraft((old) => ({ ...old, mediaSectionContent: event.target.value }))} placeholder="输入前台显示内容" /></label>
          </div>
          {draft.mediaSectionVideo && <div className="managed-video-preview"><video controls preload="metadata" src={draft.mediaSectionVideo} /><button type="button" className="tiny-button danger" onClick={() => setDraft((old) => ({ ...old, mediaSectionVideo: "" }))}>删除当前视频</button></div>}
          <div className="review-controls"><label className="button button-ghost file-pick">{draft.mediaSectionVideo ? "更换视频" : "添加视频"}<input type="file" accept="video/mp4,video/webm,video/quicktime" onChange={handleMediaVideo} /></label><span className="account-meta">支持 MP4、WebM、MOV，最长 5 分钟</span></div>
        </div>
        <div className="admin-card admin-wide">
          <h2>添加兑换币种</h2><p>USDC 会自动使用 CoinGecko 的 usd-coin；其他币种请填写 CoinGecko ID。新增币种会自动建立充值地址栏。</p>
          <form className="review-controls" onSubmit={addCurrency}><label className="field-label">币种代码<input className="field" value={newCurrencySymbol} onChange={(event) => { const symbol = event.target.value.toUpperCase(); setNewCurrencySymbol(symbol); if (getDefaultCoinGeckoId(symbol)) setNewCurrencyId(getDefaultCoinGeckoId(symbol)); }} placeholder="USDC" /></label><label className="field-label">CoinGecko ID<input className="field" value={newCurrencyId} onChange={(event) => setNewCurrencyId(event.target.value)} placeholder="usd-coin" /></label><button className="button button-primary" type="submit" disabled={currencyAdding}>{currencyAdding ? "添加中…" : "添加币种"}</button></form>
          <h2 style={{ marginTop: 18 }}>各币种模拟汇率（美元）</h2>
          <p>先刷新当前市场价，再为需要调整的币种设置模拟目标价。保存后会把目标价与市场价之间的差额单独记在该币种上；行情刷新时仍跟随市场波动。未调整的币种自动按市场价变化。</p>
          <div className="review-controls">
            <button className="tiny-button" type="button" onClick={() => void refreshMarketReference()} disabled={rateSyncing}><RefreshCw size={13} className={rateSyncing ? "animate-spin" : ""} />{rateSyncing ? "同步中…" : "刷新当前市场价"}</button>
            <span className="account-meta">{draft.exchangeRates.source === "live" ? `市场参考价已更新：${formatNewYorkDateTime(draft.exchangeRates.updatedAt)}` : "当前是默认参考价；设置目标价前请先刷新市场参考价。"}</span>
          </div>
          <div className="admin-grid" style={{ marginTop: 12 }}>
            {draft.currencies.map(({ symbol: currency }) => {
              const market = draft.exchangeRates.marketRates[currency] ?? 0;
              const delta = draft.exchangeRates.adjustments[currency];
              return <div className="admin-card" key={currency}>
                <label className="field-label">{currency} / USD 模拟目标价<input className="field" type="number" min="0.000001" step={currency === "USDT" ? "0.0001" : "0.01"} value={rateTargets[currency]} onChange={(event) => { setRateTargets((old) => ({ ...old, [currency]: event.target.value })); setRateTargetEdited((old) => ({ ...old, [currency]: true })); }} /></label>
                <p className="account-meta">当前市场价 ${market.toLocaleString(undefined, { maximumFractionDigits: 4 })} · 已保存差额 {delta >= 0 ? "+" : "−"}${Math.abs(delta).toLocaleString(undefined, { maximumFractionDigits: 4 })}</p>
                <button className="tiny-button" type="button" onClick={() => { setRateTargets((old) => ({ ...old, [currency]: String(market) })); setRateTargetEdited((old) => ({ ...old, [currency]: true })); }}>恢复跟随市场</button>
              </div>;
            })}
          </div>
        </div>
        <div className="admin-card admin-wide"><h2>各币种充值地址</h2><p>地址仅用于本地界面演示，不会校验链上网络或处理真实转账。</p><div className="admin-grid">{draft.currencies.map((currency) => <label className="field-label" key={currency.symbol}>{currency.symbol} 充值地址<input className="field" value={currency.depositAddress} onChange={(event) => setDraft((old) => ({ ...old, currencies: old.currencies.map((item) => item.symbol === currency.symbol ? { ...item, depositAddress: event.target.value } : item) }))} placeholder={`${currency.symbol} 演示地址`} /></label>)}</div></div>
        <div className="admin-card"><h2><Megaphone size={15} style={{ verticalAlign: "-3px", marginRight: 7 }} />品牌与联系</h2><div className="stack-form"><label>站点名称（浏览器标题、顶部和页脚品牌）<input className="field" value={draft.copy.brandName} onChange={(event) => setDraft((old) => ({ ...old, copy: { ...old.copy, brandName: event.target.value } }))} /></label><label>Telegram 联系文案<input className="field" value={draft.telegramText} onChange={(event) => setDraft((old) => ({ ...old, telegramText: event.target.value }))} /></label><label>Telegram 链接（HTTPS）<input className="field" value={draft.telegramUrl} onChange={(event) => setDraft((old) => ({ ...old, telegramUrl: event.target.value }))} /></label><label>页脚说明<input className="field" value={draft.copy.footerNote} onChange={(event) => setDraft((old) => ({ ...old, copy: { ...old.copy, footerNote: event.target.value } }))} /></label></div></div>
        <div className="admin-card admin-wide"><h2>首页与社区文案</h2><div className="admin-grid"><label className="field-label" style={{ gridColumn: "1/-1" }}>首页顶部提示（可编辑）<textarea className="field" rows={2} value={draft.copy.demoBanner} onChange={(event) => setDraft((old) => ({ ...old, copy: { ...old.copy, demoBanner: event.target.value } }))} /></label><label className="field-label" style={{ gridColumn: "1/-1" }}>底部透明说明（可编辑）<textarea className="field" rows={3} value={draft.copy.financialDisclosure} onChange={(event) => setDraft((old) => ({ ...old, copy: { ...old.copy, financialDisclosure: event.target.value } }))} /></label><label className="field-label">横幅眉题<input className="field" value={draft.copy.heroKicker} onChange={(event) => setDraft((old) => ({ ...old, copy: { ...old.copy, heroKicker: event.target.value } }))} /></label><label className="field-label">主标题（第一行）<input className="field" value={draft.copy.heroHeadline} onChange={(event) => setDraft((old) => ({ ...old, copy: { ...old.copy, heroHeadline: event.target.value } }))} /></label><label className="field-label">主标题（强调行）<input className="field" value={draft.copy.heroAccent} onChange={(event) => setDraft((old) => ({ ...old, copy: { ...old.copy, heroAccent: event.target.value } }))} /></label><label className="field-label">横幅介绍<textarea className="field" rows={3} value={draft.copy.heroIntro} onChange={(event) => setDraft((old) => ({ ...old, copy: { ...old.copy, heroIntro: event.target.value } }))} /></label><label className="field-label">特色栏标题<input className="field" value={draft.copy.featureHeading} onChange={(event) => setDraft((old) => ({ ...old, copy: { ...old.copy, featureHeading: event.target.value } }))} /></label><label className="field-label">特色栏说明<textarea className="field" rows={2} value={draft.copy.featureIntro} onChange={(event) => setDraft((old) => ({ ...old, copy: { ...old.copy, featureIntro: event.target.value } }))} /></label><label className="field-label">编辑精选区标题<input className="field" value={draft.copy.editorialHeading} onChange={(event) => setDraft((old) => ({ ...old, copy: { ...old.copy, editorialHeading: event.target.value } }))} /></label><label className="field-label">精选内容标题<input className="field" value={draft.contentTitle} onChange={(event) => setDraft((old) => ({ ...old, contentTitle: event.target.value }))} /></label><label className="field-label">精选内容说明<textarea className="field" rows={3} value={draft.contentCopy} onChange={(event) => setDraft((old) => ({ ...old, contentCopy: event.target.value }))} /></label><label className="field-label">评论区标题<input className="field" value={draft.copy.communityHeading} onChange={(event) => setDraft((old) => ({ ...old, copy: { ...old.copy, communityHeading: event.target.value } }))} /></label><label className="field-label">评论区说明<textarea className="field" rows={2} value={draft.copy.communityIntro} onChange={(event) => setDraft((old) => ({ ...old, copy: { ...old.copy, communityIntro: event.target.value } }))} /></label></div><div className="admin-grid" style={{ marginTop: 14 }}>{draft.copy.features.map((feature, index) => <div className="admin-card" key={index}><h2>特色卡片 {index + 1}</h2><label className="field-label">标题<input className="field" value={feature.title} onChange={(event) => setDraft((old) => ({ ...old, copy: { ...old.copy, features: old.copy.features.map((item, i) => i === index ? { ...item, title: event.target.value } : item) } }))} /></label><label className="field-label" style={{ marginTop: 9 }}>说明<textarea className="field" rows={3} value={feature.body} onChange={(event) => setDraft((old) => ({ ...old, copy: { ...old.copy, features: old.copy.features.map((item, i) => i === index ? { ...item, body: event.target.value } : item) } }))} /></label></div>)}</div></div>
        <div className="admin-card admin-wide"><h2>关于我们页面内容</h2><div className="admin-grid"><label className="field-label">页面摘要<input className="field" value={draft.copy.aboutIntro} onChange={(event) => setDraft((old) => ({ ...old, copy: { ...old.copy, aboutIntro: event.target.value } }))} /></label><label className="field-label">页面标题<input className="field" value={draft.copy.aboutHeading} onChange={(event) => setDraft((old) => ({ ...old, copy: { ...old.copy, aboutHeading: event.target.value } }))} /></label><label className="field-label" style={{ gridColumn: "1/-1" }}>正文（段落间空一行）<textarea className="field" rows={7} value={draft.copy.aboutBody} onChange={(event) => setDraft((old) => ({ ...old, copy: { ...old.copy, aboutBody: event.target.value } }))} /></label></div></div>
        <div className="admin-card admin-wide"><p className="muted" style={{ fontSize: 11 }}>所有站点运营文案和图片保存在当前浏览器。不同设备不会同步。保存失败时草稿不会应用，页面会同时显示失败提醒。</p><button className="button button-primary" onClick={saveContent}><Save size={15} />保存站点内容</button></div>
      </section>}

      {tab === "comments" && <section className="admin-section admin-grid">
        <div className="admin-card admin-wide"><h2>评论审核队列</h2><p>用户评论审核通过后才会显示；可为每条用户评论分别撰写和保存站方回复。内容保存在当前浏览器。</p><div className="review-controls" style={{ margin: "0 0 12px" }}>{state.showOfficialContentButton && <><button className="button button-ghost" onClick={generateComment}><Sparkles size={14} />新增站方内容</button><span className="status-tag">站方内容会与用户投稿清楚区分</span></>}</div>
          {publicComments.length === 0 && <div className="empty-note">当前没有评论记录。</div>}
          {publicComments.map((comment) => <article className="comment-review" key={comment.id}>
            <div className="comment-top"><span className="comment-name">匿名账户</span><span className={comment.approved ? "status-tag" : "demo-tag"}>{comment.generated ? "站方内容" : comment.approved ? "已审核" : "待审核"}</span></div>
            <textarea className="field" rows={3} value={editing[comment.id] ?? comment.body} onChange={(event) => setEditing((old) => ({ ...old, [comment.id]: event.target.value }))} />
            {comment.image && <img className="comment-image" src={comment.image} alt="评论附图" />}
            <div className="review-controls"><button className="tiny-button" onClick={() => { updateComment(comment.id, { body: editing[comment.id] ?? comment.body }); setEditing((old) => { const next = { ...old }; delete next[comment.id]; return next; }); setStatus("评论内容已保存。"); }}><Pencil size={12} style={{ verticalAlign: "-2px", marginRight: 4 }} />保存编辑</button><button className="tiny-button good" onClick={() => { updateComment(comment.id, { approved: true }); setStatus("评论已审核通过。"); }}><Check size={12} style={{ verticalAlign: "-2px", marginRight: 4 }} />审核通过</button><button className="tiny-button" onClick={() => { updateComment(comment.id, { approved: false }); setStatus("评论已退回待审核。"); }}><X size={12} style={{ verticalAlign: "-2px", marginRight: 4 }} />退回</button>{comment.generated && <button className="tiny-button good" onClick={() => togglePinned(comment.id)}><Pin size={12} style={{ verticalAlign: "-2px", marginRight: 4 }} />{comment.pinned ? "取消置顶" : "置顶到首页"}</button>}<button className="tiny-button danger" onClick={() => setState((old) => ({ ...old, comments: old.comments.filter((entry) => entry.id !== comment.id) }))}>删除</button></div>
            {!comment.generated && <><label className="field-label" style={{ display: "block", marginTop: 12 }}>针对这条评论的站方回复<textarea className="field" rows={2} value={replyDrafts[comment.id] ?? comment.adminReply ?? ""} onChange={(event) => setReplyDrafts((old) => ({ ...old, [comment.id]: event.target.value }))} placeholder="填写回复；留空并保存可清除已有回复" /></label><div className="review-controls"><button className="tiny-button good" onClick={() => saveCommentReply(comment.id)}><Check size={12} style={{ verticalAlign: "-2px", marginRight: 4 }} />保存回复</button></div></>}
          </article>)}
        </div>
        <div className="admin-card"><h2>站方内容规则</h2><p>开启“显示站方内容按钮”后，可以单独发布带有“站方内容”标识的管理员评论。</p>{state.showOfficialContentButton && <button className="button button-ghost" onClick={generateComment}><Sparkles size={14} />新增站方内容</button>}</div>
        <div className="admin-card admin-wide"><h2>后台新增评论</h2><p>{state.showOfficialContentButton ? "当前已开启站方内容模式；发布后会以匿名账户显示，并保留“站方内容”标识。" : "当前为普通评论模式；发布后以匿名账户显示，不添加“站方内容”标识。"}评论和图片仅保存在当前浏览器。</p><div className="toggle-row"><label className="toggle-label"><input type="checkbox" checked={state.showOfficialContentButton} onChange={(event) => setState((old) => ({ ...old, showOfficialContentButton: event.target.checked }))} /><span>显示站方内容按钮</span></label><span className="status-tag">{state.showOfficialContentButton ? "已开启" : "已关闭"}</span></div><form className="stack-form" onSubmit={addAdminComment}><label>评论内容<textarea className="field" rows={4} value={newCommentBody} onChange={(event) => setNewCommentBody(event.target.value)} placeholder="输入要发布的评论内容" /></label>{newCommentImage && <div className="comment-image-preview"><img src={newCommentImage} alt="后台新增评论图片预览" /><button type="button" className="tiny-button danger" onClick={() => setNewCommentImage("")}>移除图片</button></div>}<div className="review-controls"><label className="button button-ghost file-pick"><ImagePlus size={15} />添加图片<input type="file" accept="image/*" onChange={handleCommentImage} /></label><button className="button button-primary" type="submit" disabled={!newCommentBody.trim() && !newCommentImage}>发布到前台<Check size={14} /></button></div></form></div>
        <div className="admin-card"><h2>审核状态</h2><p>目前共有 {state.comments.filter((item) => !item.approved && !item.generated).length} 条待审核用户留言、{state.comments.filter((item) => item.approved).length} 条已公开留言。</p><div className="status-tag">NO TIMESTAMPS DISPLAYED</div></div>
      </section>}
      {tab === "transactions" && <section className="admin-section admin-grid">
        <div className="admin-card admin-wide"><h2>充值/提款请求记录</h2><p>记录用户在个人中心提交的金额与地址，仅保存在当前浏览器，不代表真实订单或资金交易。</p>
          {state.transactions.length === 0 ? <div className="empty-note">暂时没有充值或提款记录。</div> : state.transactions.slice().sort((a, b) => b.createdAt.localeCompare(a.createdAt)).map((record) => <article className="comment-review" key={record.id}>
            <div className="comment-top"><span className="comment-name">{record.type === "deposit" ? `充值请求${record.currency ? ` · ${record.currency}` : ""}` : "提款请求"}</span><span className={record.status === "rejected" || record.status === "cancelled" ? "demo-tag" : "status-tag"}>{record.status === "pending" ? (record.type === "withdraw" ? "待审核 · 金额冻结" : "待审核") : record.status === "approved" ? (record.type === "deposit" ? "已完成支付 · 已入账" : "已通过 · 已扣款") : record.status === "rejected" ? (record.type === "withdraw" ? "已驳回 · 已退回" : "已驳回 · 未入账") : record.status === "cancelled" ? "已取消 · 未入账" : "已提交"}　·　{formatNewYorkDateTime(record.createdAt)}</span></div>
            <div className="info-row"><span>账户</span><span>{record.email}</span></div>
            <div className="info-row"><span>金额（USD）</span><span>${record.amount.toFixed(2)}</span></div>
            {record.type === "deposit" && record.currency && Number.isFinite(record.currencyAmount) && <div className="info-row"><span>折算数量</span><span>{record.currencyAmount!.toLocaleString(undefined, { maximumFractionDigits: 8 })} {record.currency}{Number.isFinite(record.currencyRate) ? ` · 1 ${record.currency} ≈ $${record.currencyRate!.toLocaleString(undefined, { maximumFractionDigits: 6 })}` : ""}</span></div>}
            {record.type === "withdraw" && <div><div className="account-meta">提款地址</div><div className="address-box">{record.address || "未填写"}</div></div>}
            {record.type === "deposit" && <div><div className="account-meta">充值地址</div><div className="address-box demo">{record.address || "未设置"}</div></div>}
            {record.type === "deposit" && record.proofImage && <div style={{ marginTop: 10 }}><div className="account-meta">充值凭证图片</div><img className="comment-image" src={record.proofImage} alt="用户提交的充值凭证图片" style={{ maxHeight: 320, objectFit: "contain" }} /></div>}
            {record.type === "deposit" && !record.proofImage && <p className="muted">该记录没有附带凭证图片。</p>}
            {record.status === "rejected" && record.rejectionReason && <p className="form-error">驳回原因：{record.rejectionReason}</p>}
            {record.status === "cancelled" && record.cancellationReason && <p className="muted">取消说明：{record.cancellationReason}</p>}
            {record.type === "deposit" && record.status === "pending" && <div className="review-controls"><button className="tiny-button good" onClick={() => approveDeposit(record.id)}>审核通过并入账</button><label className="field-label" style={{ flex: "1 1 240px" }}>审核说明<textarea className="field" rows={2} value={rejectionReasons[record.id] ?? ""} onChange={(event) => setRejectionReasons((old) => ({ ...old, [record.id]: event.target.value }))} placeholder="驳回时请填写原因；取消说明可选" /></label><button className="tiny-button danger" onClick={() => rejectDeposit(record.id)}>驳回</button><button className="tiny-button" onClick={() => cancelDeposit(record.id)}>取消充值</button></div>}
            {record.type === "withdraw" && record.status === "pending" && <div className="review-controls"><button className="tiny-button good" onClick={() => approveWithdrawal(record.id)}>审核通过并扣款</button><label className="field-label" style={{ flex: "1 1 240px" }}>驳回原因<textarea className="field" rows={2} value={rejectionReasons[record.id] ?? ""} onChange={(event) => setRejectionReasons((old) => ({ ...old, [record.id]: event.target.value }))} placeholder="请说明驳回原因" /></label><button className="tiny-button danger" onClick={() => rejectWithdrawal(record.id)}>驳回并退回金额</button></div>}
          </article>)}
        </div>
      </section>}
      {status && <div className="panel-card" style={{ marginBottom: 18 }}><p className={status.includes("失败") || status.includes("未执行") || status.startsWith("请") ? "form-error" : "success-note"}>{status}</p></div>}
      <div style={{ paddingBottom: 40 }} />
    </div>
  </main>;
}
