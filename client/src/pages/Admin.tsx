import { useEffect, useMemo, useState, type ChangeEvent, type FormEvent } from "react";
import { Link } from "wouter";
import { ArrowLeft, Ban, Check, ImagePlus, Megaphone, Pencil, Pin, Settings2, ShieldAlert, Sparkles, Users, X, Save, LogOut, RefreshCw } from "lucide-react";
import { useDemo, type DemoComment, type DemoState } from "../lib/demoStore";
import { readImageDataUrl, readVideoDataUrl } from "../lib/imageData";
import { createWithdrawalPinCredentials, isSixDigitPin } from "../lib/withdrawalPin";
import { formatNewYorkDateTime } from "../lib/dateTime";
import { currentTargets, fetchMarketRates, getDefaultCoinGeckoId, getEffectiveRate, offsetsFromTargets } from "../lib/exchangeRates";

const ADMIN_PASSWORD_SHA256 = "c4318372f98f4c46ed3a32c16ee4d7a76c832886d887631c0294b3314f34edf1";
const MAX_DEMO_AMOUNT = 1_000_000_000;
const MAX_DEMO_BALANCE = 1_000_000_000_000;
const DEFAULT_CURRENCY_SYMBOLS = new Set(["BTC", "ETH", "SOL", "USDT"]);
const generatedLines = [
  "Digital security discussions should clarify sources and respect everyone’s privacy boundaries.",
  "When sharing technical knowledge, clearly explain scope and risks.",
  "Good community exchange starts with thoughtful expression, mutual respect, and continual verification.",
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
  const [rateSyncing, setRateSyncing] = useState(false);
  const [rateTargets, setRateTargets] = useState<Record<string, string>>(() => Object.fromEntries(Object.entries(currentTargets(state.currencies.map((currency) => currency.symbol), state.exchangeRates.marketRates, state.exchangeRates.adjustments)).map(([symbol, rate]) => [symbol, String(rate)])));
  const [rateTargetEdited, setRateTargetEdited] = useState<Record<string, boolean>>({});
  const publicComments = useMemo(() => state.comments, [state.comments]);
  useEffect(() => {
    setDraft(state);
    const targets = currentTargets(state.currencies.map((currency) => currency.symbol), state.exchangeRates.marketRates, state.exchangeRates.adjustments);
    setRateTargets(Object.fromEntries(Object.entries(targets).map(([symbol, rate]) => [symbol, String(rate)])));
    setRateTargetEdited({});
  }, [state]);

  const login = async (event: FormEvent) => {
    event.preventDefault();
    setLoginError("");
    try {
      if (adminUsername.trim() !== "admin" || await sha256(adminPassword) !== ADMIN_PASSWORD_SHA256) { setLoginError("Admin username or password is incorrect."); return; }
      window.sessionStorage.setItem("jisuheike-admin-session-v2", "open");
      setIsAdmin(true);
      setAdminUsername("");
      setAdminPassword("");
    } catch {
      setLoginError("This browser cannot verify the demo admin password. Open the preview in a secure context.");
    }
  };

  const logout = () => {
    try { window.sessionStorage.removeItem("jisuheike-admin-session-v2"); } catch { /* ignore unavailable storage */ }
    setIsAdmin(false);
  };

  const addAccount = (event: FormEvent) => {
    event.preventDefault();
    const email = newEmail.trim().toLowerCase();
    if (!email.includes("@") || newPassword.length < 6) { setStatus("Provide a valid email and a demo password of at least 6 characters."); return; }
    if (state.users.some((user) => user.email.toLowerCase() === email)) { setStatus("That email already exists in the local account list."); return; }
    setState((old) => ({ ...old, users: [...old.users, { id: crypto.randomUUID(), email, name: email.split("@")[0], balance: 0, balances: {}, banned: false, password: newPassword, wallet: "" }] }));
    setNewEmail(""); setNewPassword(""); setStatus("Account added to this browser.");
  };

  const changeBalance = (email: string, sign: 1 | -1) => {
    const amount = Number(adjustments[email] ?? "0");
    const currency = balanceCurrencies[email] ?? state.currencies[0]?.symbol ?? "USDT";
    if (!Number.isFinite(amount) || amount <= 0 || amount > MAX_DEMO_AMOUNT) { setStatus(`Enter an adjustment greater than 0 and no more than ${MAX_DEMO_AMOUNT.toLocaleString()}.`); return; }
    let failure = "";
    const saved = commitNow((old) => {
      const user = old.users.find((entry) => entry.email === email);
      if (!user) { failure = "Balance adjustment failed: account not found."; return null; }
      if (!Number.isFinite(user.balance) || user.balance < 0) { failure = "Balance adjustment failed: invalid account balance."; return null; }
      const rate = getEffectiveRate(old.exchangeRates.marketRates, old.exchangeRates.adjustments, currency);
      const balances = { ...(user.balances ?? {}) };
      const currentToken = Number.isFinite(balances[currency]) ? balances[currency] : currency === "USDT" ? user.balance : 0;
      const rawNextToken = currentToken + sign * amount;
      const nextToken = Math.max(0, rawNextToken);
      const nextBalance = Math.max(0, Math.round((user.balance + sign * amount * rate) * 100) / 100);
      const frozen = old.transactions.filter((record) => record.email === email && record.type === "withdraw" && record.status === "pending").reduce((sum, record) => sum + record.amount, 0);
      if (!Number.isFinite(rate) || rate <= 0 || !Number.isFinite(nextBalance) || nextBalance > MAX_DEMO_BALANCE) { failure = "Balance adjustment failed: the result exceeds the local demo limit or the rate is unavailable."; return null; }
      if (sign < 0 && rawNextToken < -1e-9) { failure = `Balance reduction failed: insufficient available ${currency} balance.`; return null; }
      if (sign < 0 && nextBalance + 1e-9 < frozen) { failure = `Balance reduction failed: ${frozen.toFixed(2)} USD is frozen and cannot be reduced.`; return null; }
      balances[currency] = nextToken;
      return { ...old, users: old.users.map((entry) => entry.email === email ? { ...entry, balance: nextBalance, balances } : entry) };
    });
    setStatus(saved ? `Adjusted ${email} ${currency} balance by ${sign > 0 ? "+" : "−"}${amount.toFixed(8)}。` : failure || "Balance adjustment failed: the browser could not save. Check local storage and try again.");
  };

  const approveWithdrawal = (id: string) => {
    let failure = "";
    let processed: { email: string; amount: number } = { email: "", amount: 0 };
    const saved = commitNow((old) => {
      const record = old.transactions.find((entry) => entry.id === id);
      if (!record || record.type !== "withdraw" || record.status !== "pending") { failure = "Review not performed: this withdrawal request was already processed or does not exist."; return null; }
      const user = old.users.find((entry) => entry.email === record.email);
      if (!user || user.balance + 1e-9 < record.amount) { failure = "Review failed: the account balance is not sufficient to settle this frozen request. Check the account adjustments first."; return null; }
      if (!Number.isFinite(record.amount) || record.amount <= 0 || record.amount > MAX_DEMO_AMOUNT || !Number.isFinite(user.balance)) { failure = "Review failed: invalid withdrawal amount or account balance."; return null; }
      const nextBalance = Math.round((user.balance - record.amount) * 100) / 100;
      if (!Number.isFinite(nextBalance) || nextBalance < 0) { failure = "Review failed: invalid withdrawal settlement amount."; return null; }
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
      if (remainingUsd > 0.01) { failure = "Review failed: currency balances are insufficient to settle this withdrawal request."; return null; }
      processed = { email: record.email, amount: record.amount };
      return {
        ...old,
        users: old.users.map((entry) => entry.email === record.email ? { ...entry, balance: nextBalance, balances } : entry),
        transactions: old.transactions.map((entry) => entry.id === id && entry.status === "pending" ? { ...entry, status: "approved" } : entry),
      };
    });
    setStatus(saved && processed ? `Withdrawal approved: ${processed.amount.toFixed(2)} was deducted from ${processed.email}.` : failure || "Review failed: the browser could not save. Check local storage and try again.");
  };

  const rejectWithdrawal = (id: string) => {
    const reason = (rejectionReasons[id] ?? "").trim();
    if (!reason) { setStatus("Enter a rejection reason before submitting."); return; }
    let failure = "";
    let rejectedAmount = 0;
    const saved = commitNow((old) => {
      const record = old.transactions.find((entry) => entry.id === id);
      if (!record || record.type !== "withdraw" || record.status !== "pending") { failure = "Rejection not performed: this withdrawal request was already processed or does not exist."; return null; }
      rejectedAmount = record.amount;
      return { ...old, transactions: old.transactions.map((entry) => entry.id === id && entry.status === "pending" ? { ...entry, status: "rejected", rejectionReason: reason } : entry) };
    });
    if (saved) setRejectionReasons((old) => ({ ...old, [id]: "" }));
    setStatus(saved ? `Withdrawal rejected; ${rejectedAmount.toFixed(2)} frozen amount returned to available balance.` : failure || "Rejection failed: the browser could not save. Check local storage and try again.");
  };

  const approveDeposit = (id: string) => {
    let failure = "";
    let processedEmail = "";
    let processedAmount = 0;
    const saved = commitNow((old) => {
      const record = old.transactions.find((entry) => entry.id === id);
      if (!record || record.type !== "deposit" || record.status !== "pending") { failure = "Review not performed: this deposit request was already processed or does not exist."; return null; }
      const user = old.users.find((entry) => entry.email === record.email);
      if (!user) { failure = "Review failed: deposit account not found; no credit was made."; return null; }
      if (!Number.isFinite(record.amount) || record.amount <= 0 || record.amount > MAX_DEMO_AMOUNT || !Number.isFinite(user.balance) || user.balance < 0) { failure = "Review failed: invalid deposit amount or account balance."; return null; }
      const nextBalance = Math.round((user.balance + record.amount) * 100) / 100;
      if (!Number.isFinite(nextBalance) || nextBalance > MAX_DEMO_BALANCE) { failure = "Review failed: the resulting balance exceeds the local demo limit."; return null; }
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
    setStatus(saved && processedEmail ? `Deposit approved: ${processedAmount.toFixed(2)} was credited to ${processedEmail}.` : failure || "Review failed: the browser could not save. Check local storage and try again.");
  };

  const rejectDeposit = (id: string) => {
    const reason = (rejectionReasons[id] ?? "").trim();
    if (!reason) { setStatus("Enter a rejection reason before submitting."); return; }
    let failure = "";
    const saved = commitNow((old) => {
      const record = old.transactions.find((entry) => entry.id === id);
      if (!record || record.type !== "deposit" || record.status !== "pending") { failure = "Rejection not performed: this deposit request was already processed or does not exist."; return null; }
      return { ...old, transactions: old.transactions.map((entry) => entry.id === id && entry.status === "pending" ? { ...entry, status: "rejected", rejectionReason: reason } : entry) };
    });
    if (saved) setRejectionReasons((old) => ({ ...old, [id]: "" }));
    setStatus(saved ? "Deposit rejected; the account balance was not increased." : failure || "Rejection failed: the browser could not save. Check local storage and try again.");
  };

  const cancelDeposit = (id: string) => {
    const reason = (rejectionReasons[id] ?? "").trim();
    let failure = "";
    const saved = commitNow((old) => {
      const record = old.transactions.find((entry) => entry.id === id);
      if (!record || record.type !== "deposit" || record.status !== "pending") { failure = "Cancellation not performed: this deposit request was already processed or does not exist."; return null; }
      return { ...old, transactions: old.transactions.map((entry) => entry.id === id && entry.status === "pending" ? { ...entry, status: "cancelled", cancellationReason: reason || undefined } : entry) };
    });
    if (saved) setRejectionReasons((old) => ({ ...old, [id]: "" }));
    setStatus(saved ? "Deposit cancelled; the account balance was not increased." : failure || "Cancellation failed: the browser could not save. Check local storage and try again.");
  };

  const toggleBan = (email: string) => setState((old) => ({ ...old, users: old.users.map((user) => user.email === email ? { ...user, banned: !user.banned } : user) }));
  const changePassword = (email: string) => {
    const password = passwords[email] ?? "";
    if (password.length < 6) { setStatus("The new demo password must be at least 6 characters."); return; }
    setState((old) => ({ ...old, users: old.users.map((user) => user.email === email ? { ...user, password } : user) }));
    setPasswords((old) => ({ ...old, [email]: "" })); setStatus(`Updated the local demo password for ${email}.`);
  };

  const setUserWithdrawalPin = async (email: string) => {
    const pin = withdrawalPins[email] ?? "";
    if (!isSixDigitPin(pin)) { setStatus("Withdrawal PIN must be 6 digits."); return; }
    try {
      const credentials = await createWithdrawalPinCredentials(pin);
      let failure = "";
      const saved = commitNow((old) => {
        if (!old.users.some((user) => user.email === email)) { failure = "Reset failed: account not found."; return null; }
        return { ...old, users: old.users.map((user) => user.email === email ? { ...user, ...credentials } : user) };
      });
      if (!saved) { setStatus(failure || "Reset failed: the browser could not save. Check local storage and try again."); return; }
      setWithdrawalPins((old) => ({ ...old, [email]: "" }));
      setStatus(`Reset the local demo withdrawal PIN for ${email}.`);
    } catch {
      setStatus("This browser cannot safely process the withdrawal PIN. Use a secure context with Web Crypto support.");
    }
  };

  const handleUpload = async (key: "heroImage" | "logoImage" | "titleImage", event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]; if (!file) return;
    try { const image = await readImageDataUrl(file); setDraft((old) => ({ ...old, [key]: image })); setStatus("Image compressed and preview replaced. Click “Save site content” to apply it to the public site."); }
    catch (error) { setStatus(error instanceof Error ? error.message : "Could not upload the image."); }
    event.target.value = "";
  };

  const handleMediaVideo = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]; if (!file) return;
    try { const video = await readVideoDataUrl(file); setDraft((old) => ({ ...old, mediaSectionVideo: video })); setStatus("Video added; duration is limited to 5 minutes. Click “Save site content” to show it on the public site."); }
    catch (error) { setStatus(error instanceof Error ? error.message : "Could not upload the video."); }
    event.target.value = "";
  };

  const handleCommentImage = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    try {
      setNewCommentImage(await readImageDataUrl(file));
      setStatus("Comment image compressed and added.");
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "Could not add the comment image.");
    }
    event.target.value = "";
  };

  const addAdminComment = (event: FormEvent) => {
    event.preventDefault();
    const body = newCommentBody.trim();
    if (!body && !newCommentImage) { setStatus("Enter comment content or choose an image."); return; }
    const isOfficialContent = state.showOfficialContentButton;
    const comment: DemoComment = {
      id: crypto.randomUUID(),
      email: isOfficialContent ? "Jisuheike Editorial Desk" : "admin@jisuheike.local",
      body,
      image: newCommentImage || undefined,
      approved: true,
      generated: isOfficialContent,
    };
    const saved = commitNow((old) => ({ ...old, comments: [comment, ...old.comments] }));
    if (!saved) { setStatus("Add failed: the browser could not save the comment. Check local storage and try again."); return; }
    setNewCommentBody("");
    setNewCommentImage("");
    setStatus("Comment published to the public site; shown anonymously with the Official content label.");
  };

  const addCurrency = async (event: FormEvent) => {
    event.preventDefault();
    const symbol = newCurrencySymbol.trim().toUpperCase();
    const coinGeckoId = (newCurrencyId.trim() || getDefaultCoinGeckoId(symbol)).toLowerCase();
    if (!/^[A-Z0-9]{2,12}$/.test(symbol)) { setStatus("Currency codes must be 2–12 letters or digits, such as USDC."); return; }
    if (!/^[a-z0-9-]+$/.test(coinGeckoId)) { setStatus("Enter a valid CoinGecko ID. BTC, ETH, SOL, USDT, and USDC are recognized automatically."); return; }
    if (draft.currencies.some((currency) => currency.symbol === symbol)) { setStatus(`${symbol}  already exists.`); return; }
    setCurrencyAdding(true);
    try {
      const market = await fetchMarketRates([{ symbol, coinGeckoId }]);
      const currency = { symbol, coinGeckoId, depositAddress: "" };
      setDraft((old) => ({ ...old, currencies: [...old.currencies, currency], exchangeRates: { ...old.exchangeRates, marketRates: { ...old.exchangeRates.marketRates, ...market }, adjustments: { ...old.exchangeRates.adjustments, [symbol]: 0 }, updatedAt: new Date().toISOString(), source: "live" } }));
      setRateTargets((old) => ({ ...old, [symbol]: String(market[symbol]) })); setRateTargetEdited((old) => ({ ...old, [symbol]: false }));
      setNewCurrencySymbol(""); setNewCurrencyId(""); setStatus(`${symbol}  added and market data synced. Set its deposit address, then save site content.`);
    } catch (error) { setStatus(error instanceof Error ? error.message : `Could not add ${symbol}. Check the CoinGecko ID.`); }
    finally { setCurrencyAdding(false); }
  };

  const saveContent = () => {
    try {
      const link = new URL(draft.telegramUrl);
      if (link.protocol !== "https:") { setStatus("Save failed: the Telegram contact link must start with https://."); return; }
    } catch { setStatus("Save failed: the Telegram contact link is invalid."); return; }
    const symbols = draft.currencies.map((currency) => currency.symbol);
    const editedCurrencies = symbols.filter((currency) => rateTargetEdited[currency]);
    const referenceTime = Date.parse(draft.exchangeRates.updatedAt);
    const hasFreshMarketReference = draft.exchangeRates.source === "live" && Number.isFinite(referenceTime) && Date.now() - referenceTime >= 0 && Date.now() - referenceTime <= 300_000;
    if (editedCurrencies.length > 0 && !hasFreshMarketReference) { setStatus("Refresh the current market prices before setting demo prices so the difference uses the latest market data."); return; }
    const targetValues = currentTargets(symbols, draft.exchangeRates.marketRates, draft.exchangeRates.adjustments);
    for (const currency of editedCurrencies) {
      const target = Number(rateTargets[currency]);
      if (!Number.isFinite(target) || target <= 0) { setStatus(`${currency} The demo price must be a valid amount greater than 0.`); return; }
      targetValues[currency] = target;
    }
    const nextAdjustments = offsetsFromTargets(targetValues, draft.exchangeRates.marketRates, symbols);
    const next = { ...draft, exchangeRates: { ...draft.exchangeRates, adjustments: nextAdjustments } };
    if (saveNow(next)) setStatus("Saved successfully: site content and currency adjustments are stored in this browser. Unadjusted currencies continue to follow the market.");
    else setStatus("Save failed: the browser could not write the data. Reduce image sizes or remove some content and try again.");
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
      setStatus("Market reference prices refreshed. Saved currency differences remain on top of market prices; unadjusted currencies follow market changes.");
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "Could not refresh market reference prices. Try again later.");
    } finally {
      setRateSyncing(false);
    }
  };

  const updateComment = (id: string, patch: { body?: string; approved?: boolean; adminReply?: string }) => setState((old) => ({ ...old, comments: old.comments.map((comment) => comment.id === id ? { ...comment, ...patch } : comment) }));
  const togglePinned = (id: string) => {
    const comment = state.comments.find((entry) => entry.id === id);
    if (!comment?.generated) return;
    setState((old) => ({ ...old, comments: old.comments.map((entry) => entry.id === id ? { ...entry, pinned: !entry.pinned } : entry) }));
    setStatus(comment.pinned ? "Official content unpinned." : "Official content pinned to the top of the home page comments.");
  };
  const saveCommentReply = (commentId: string) => {
    const existingReply = state.comments.find((comment) => comment.id === commentId)?.adminReply ?? "";
    const reply = (replyDrafts[commentId] ?? existingReply).trim();
    const next = {
      ...state,
      comments: state.comments.map((comment) => comment.id === commentId ? { ...comment, adminReply: reply || undefined } : comment),
    };
    if (!saveNow(next)) {
      setStatus("Reply save failed: browser storage is full or unavailable. Shorten the reply or clear local content and try again.");
      return;
    }
    setReplyDrafts((old) => { const updated = { ...old }; delete updated[commentId]; return updated; });
    setStatus(reply ? "Official reply saved to this browser." : "The official reply was cleared.");
  };
  const generateComment = () => {
    const body = generatedLines[counter % generatedLines.length]; setCounter((n) => n + 1);
    setState((old) => ({ ...old, comments: [{ id: crypto.randomUUID(), email: "Jisuheike Editorial Desk", body, approved: true, generated: true }, ...old.comments] }));
    setStatus("Official content published; it will appear anonymously with the Official content label.");
  };

  if (!isAdmin) return <main><div className="demo-strip">ADMIN LOGIN / /admin</div><div className="page-wrap"><div className="page-heading"><div><span className="eyebrow">RESTRICTED DEMO</span><h1>Admin login</h1><p>Admin route: /admin</p></div><Link href="/" className="button button-ghost"><ArrowLeft size={14} />Return home</Link></div><section className="admin-login-card panel-card" style={{ maxWidth: 520, margin: "0 auto 48px" }}><form className="stack-form" onSubmit={login}><label>Admin username<input autoFocus type="text" autoComplete="username" required value={adminUsername} onChange={(event) => setAdminUsername(event.target.value)} placeholder="Enter admin username" /></label><label>Admin password<input type="password" autoComplete="current-password" required value={adminPassword} onChange={(event) => setAdminPassword(event.target.value)} placeholder="Enter admin password" /></label>{loginError && <p className="form-error">{loginError}</p>}<button className="button button-primary button-wide" type="submit">Sign in to admin</button></form><div className="demo-warning" style={{ marginTop: 16 }}><ShieldAlert size={17} /><span>This is a client-side prototype gate, not server-side authentication. The password check can be bypassed and must never be used for a production admin or real accounts.</span></div></section></div></main>;

  return <main>
    <div className="demo-strip">ADMIN CONSOLE / LOCAL ONLY　·　NO SERVER-SIDE ACCESS CONTROL</div>
    <div className="page-wrap"><div className="page-heading"><div><span className="eyebrow">CONTROL ROOM / DEMO</span><h1>Admin console</h1><p>Manage demo data in this browser. The admin password only gates the prototype interface and does not provide real permission protection.</p></div><div className="button-row"><button className="button button-ghost" onClick={logout}><LogOut size={14} />Sign out of admin</button><Link href="/" className="button button-ghost"><ArrowLeft size={14} />Return home</Link></div></div>
      <div className="demo-warning"><ShieldAlert size={18} /><span><strong>Local data notice:</strong>This page makes demo-only changes to data in this browser. It does not affect other visitors or connect to a database or wallet. Do not use it with real accounts.</span></div>
      <div className="admin-tabs"><button className={`tab-button ${tab === "accounts" ? "active" : ""}`} onClick={() => setTab("accounts")}><Users size={13} style={{ verticalAlign: "-2px", marginRight: 6 }} />Accounts</button><button className={`tab-button ${tab === "content" ? "active" : ""}`} onClick={() => setTab("content")}><Settings2 size={13} style={{ verticalAlign: "-2px", marginRight: 6 }} />Site content</button><button className={`tab-button ${tab === "comments" ? "active" : ""}`} onClick={() => setTab("comments")}><Pencil size={13} style={{ verticalAlign: "-2px", marginRight: 6 }} />Comment moderation</button><button className={`tab-button ${tab === "transactions" ? "active" : ""}`} onClick={() => setTab("transactions")}>Deposit / withdrawal history</button></div>

      {tab === "accounts" && <section className="admin-section admin-grid">
        <div className="admin-card admin-wide"><h2>Account list</h2><p>Adjust balances, block sign-in, and reset withdrawal PINs. All changes are stored only in this browser.</p>
          {state.users.map((user) => <article className="account-row" key={user.id}><div><div className="account-email">{user.email}</div><div className="account-meta">{user.banned ? "Blocked" : "Allowed"}　·　${user.balance.toFixed(2)} USD</div><div className="account-meta">{Object.entries(user.balances ?? {}).filter(([, amount]) => Number(amount) > 0).map(([symbol, amount]) => `${Number(amount).toLocaleString(undefined, { maximumFractionDigits: 8 })} ${symbol}`).join(" · ") || "No token balance"}</div></div><select className="field row-balance" aria-label={`${user.email}Balance currency`} value={balanceCurrencies[user.email] ?? state.currencies[0]?.symbol ?? "USDT"} onChange={(event) => setBalanceCurrencies((old) => ({ ...old, [user.email]: event.target.value }))}>{state.currencies.map((currency) => <option key={currency.symbol} value={currency.symbol}>{currency.symbol}</option>)}</select><input className="field row-balance" type="number" min="0.00000001" max={MAX_DEMO_AMOUNT} step="any" aria-label={`${user.email}Balance adjustment amount`} value={adjustments[user.email] ?? "1"} onChange={(event) => setAdjustments((old) => ({ ...old, [user.email]: event.target.value }))} />
            <div className="row-controls"><button className="tiny-button good" onClick={() => changeBalance(user.email, 1)}>＋ Add</button><button className="tiny-button" onClick={() => changeBalance(user.email, -1)}>− Subtract</button><button className={`tiny-button ${user.banned ? "good" : "danger"}`} onClick={() => toggleBan(user.email)}><Ban size={12} style={{ verticalAlign: "-2px", marginRight: 4 }} />{user.banned ? "Unblock sign-in" : "Block sign-in"}</button></div>
            <div className="row-controls" style={{ gridColumn: "1/-1", justifyContent: "flex-start" }}><input className="field" type="password" minLength={6} placeholder="Set new demo password (at least 6 characters)" value={passwords[user.email] ?? ""} onChange={(event) => setPasswords((old) => ({ ...old, [user.email]: event.target.value }))} /><button className="tiny-button" onClick={() => changePassword(user.email)}>Update password</button></div>
            <div className="row-controls" style={{ gridColumn: "1/-1", justifyContent: "flex-start" }}><input className="field" type="password" inputMode="numeric" autoComplete="new-password" maxLength={6} pattern="[0-9]{6}" placeholder="Reset withdrawal PIN (6 digits)" value={withdrawalPins[user.email] ?? ""} onChange={(event) => setWithdrawalPins((old) => ({ ...old, [user.email]: event.target.value.replace(/\D/g, "").slice(0, 6) }))} /><button className="tiny-button" onClick={() => void setUserWithdrawalPin(user.email)}>Reset withdrawal PIN</button></div>
          </article>)}
        </div>
        <div className="admin-card"><h2>Add account manually</h2><p>Creates a local account in this browser only.</p><form className="stack-form" onSubmit={addAccount}><label>Email<input type="email" required value={newEmail} onChange={(event) => setNewEmail(event.target.value)} placeholder="name@example.com" /></label><label>Initial account password<input type="password" minLength={6} required value={newPassword} onChange={(event) => setNewPassword(event.target.value)} placeholder="At least 6 characters" /></label><button className="button button-primary" type="submit">Add account</button></form></div>
        <div className="admin-card"><h2>Balance operation notes</h2><p>These values are demo state on this device. Reductions stop at 0 and do not create or recover real funds.</p><div className="status-tag">NON-REDEEMABLE DEMO</div></div>
      </section>}

      {tab === "content" && <section className="admin-section admin-grid">
        <div className="admin-card admin-wide"><h2><ImagePlus size={16} style={{ verticalAlign: "-3px", marginRight: 7 }} />Brand and images</h2><p>Selected images are compressed for local demo previews. Click “Save site content” to apply changes.</p><div className="admin-grid">
          <div className="admin-card"><h2>Logo Image</h2>{draft.logoImage && <img className="admin-photo-preview" src={draft.logoImage} alt="Current logo" />}<label className="file-field">Add / replace logo<input type="file" accept="image/*" onChange={(event) => handleUpload("logoImage", event)} /></label>{draft.logoImage && <button className="tiny-button danger" onClick={() => setDraft((old) => ({ ...old, logoImage: "" }))}>Restore graphic mark</button>}</div>
          <div className="admin-card"><h2>Top banner image</h2>{draft.heroImage && <img className="admin-photo-preview" src={draft.heroImage} alt="Current top banner" />}<label className="file-field">Add / replace banner<input type="file" accept="image/*" onChange={(event) => handleUpload("heroImage", event)} /></label></div>
          <div className="admin-card"><h2>Title image</h2>{draft.titleImage && <img className="admin-photo-preview" src={draft.titleImage} alt="Current title image" />}<label className="file-field">Add / replace title image<input type="file" accept="image/*" onChange={(event) => handleUpload("titleImage", event)} /></label>{draft.titleImage && <button className="tiny-button danger" onClick={() => setDraft((old) => ({ ...old, titleImage: "" }))}>Remove title image</button>}</div>
          <div className="admin-card"><h2>Notice content</h2><textarea className="field" rows={3} value={draft.announcement} onChange={(event) => setDraft((old) => ({ ...old, announcement: event.target.value }))} placeholder="One-line notice" /></div>
        </div></div>
        <div className="admin-card admin-wide managed-media-editor">
          <h2>Home page media section</h2>
          <p>This content appears below the home page account card. The title, body, and video are editable; video duration is limited to 5 minutes.</p>
          <div className="toggle-row"><label className="toggle-label"><input type="checkbox" checked={draft.showMediaSection} onChange={(event) => setDraft((old) => ({ ...old, showMediaSection: event.target.checked }))} /><span>Show this section</span></label><span className="status-tag">{draft.showMediaSection ? "Visible on public site" : "Hidden from public site"}</span></div>
          <div className="admin-grid" style={{ marginTop: 12 }}>
            <label className="field-label">Title<input className="field" value={draft.mediaSectionTitle} onChange={(event) => setDraft((old) => ({ ...old, mediaSectionTitle: event.target.value }))} placeholder="Enter the public title" /></label>
            <label className="field-label" style={{ gridColumn: "1/-1" }}>Content<textarea className="field" rows={4} value={draft.mediaSectionContent} onChange={(event) => setDraft((old) => ({ ...old, mediaSectionContent: event.target.value }))} placeholder="Enter the public content" /></label>
          </div>
          {draft.mediaSectionVideo && <div className="managed-video-preview"><video controls preload="metadata" src={draft.mediaSectionVideo} /><button type="button" className="tiny-button danger" onClick={() => setDraft((old) => ({ ...old, mediaSectionVideo: "" }))}>Delete current video</button></div>}
          <div className="review-controls"><label className="button button-ghost file-pick">{draft.mediaSectionVideo ? "Replace video" : "Add video"}<input type="file" accept="video/mp4,video/webm,video/quicktime" onChange={handleMediaVideo} /></label><span className="account-meta">MP4, WebM, and MOV supported; max 5 minutes</span></div>
        </div>
        <div className="admin-card admin-wide">
          <h2>Add exchange currency</h2><p>USDC USDC automatically uses CoinGecko’s usd-coin; enter a CoinGecko ID for other currencies. New currencies automatically get a deposit address field.</p>
          <form className="review-controls" onSubmit={addCurrency}><label className="field-label">Currency code<input className="field" value={newCurrencySymbol} onChange={(event) => { const symbol = event.target.value.toUpperCase(); setNewCurrencySymbol(symbol); if (getDefaultCoinGeckoId(symbol)) setNewCurrencyId(getDefaultCoinGeckoId(symbol)); }} placeholder="USDC" /></label><label className="field-label">CoinGecko ID<input className="field" value={newCurrencyId} onChange={(event) => setNewCurrencyId(event.target.value)} placeholder="usd-coin" /></label><button className="button button-primary" type="submit" disabled={currencyAdding}>{currencyAdding ? "Adding…" : "Add currency"}</button></form>
          <h2 style={{ marginTop: 18 }}>Demo exchange rates by currency (USD)</h2>
          <p>Refresh market prices first, then set demo target prices for currencies that need adjustments. The saved difference is applied on top of market prices; unadjusted currencies follow market changes.</p>
          <div className="review-controls">
            <button className="tiny-button" type="button" onClick={() => void refreshMarketReference()} disabled={rateSyncing}><RefreshCw size={13} className={rateSyncing ? "animate-spin" : ""} />{rateSyncing ? "Syncing…" : "Refresh current market prices"}</button>
            <span className="account-meta">{draft.exchangeRates.source === "live" ? `Market reference updated: ${formatNewYorkDateTime(draft.exchangeRates.updatedAt)}` : "These are default reference prices. Refresh market prices before setting targets."}</span>
          </div>
          <div className="admin-grid" style={{ marginTop: 12 }}>
            {draft.currencies.map(({ symbol: currency }) => {
              const market = draft.exchangeRates.marketRates[currency] ?? 0;
              const delta = draft.exchangeRates.adjustments[currency];
              return <div className="admin-card" key={currency}>
                <label className="field-label">{currency} / USD Demo target price<input className="field" type="number" min="0.000001" step={currency === "USDT" ? "0.0001" : "0.01"} value={rateTargets[currency]} onChange={(event) => { setRateTargets((old) => ({ ...old, [currency]: event.target.value })); setRateTargetEdited((old) => ({ ...old, [currency]: true })); }} /></label>
                <p className="account-meta">Current market price ${market.toLocaleString(undefined, { maximumFractionDigits: 4 })} · saved difference {delta >= 0 ? "+" : "−"}${Math.abs(delta).toLocaleString(undefined, { maximumFractionDigits: 4 })}</p>
                <button className="tiny-button" type="button" onClick={() => { setRateTargets((old) => ({ ...old, [currency]: String(market) })); setRateTargetEdited((old) => ({ ...old, [currency]: true })); }}>Follow market again</button>
              </div>;
            })}
          </div>
        </div>
        <div className="admin-card admin-wide"><h2>Deposit addresses by currency</h2><p>Addresses are for the local interface demo only; no networks are verified and no real transfers are processed.</p><div className="admin-grid">{draft.currencies.map((currency) => <label className="field-label" key={currency.symbol}>{currency.symbol} Deposit address<input className="field" value={currency.depositAddress} onChange={(event) => setDraft((old) => ({ ...old, currencies: old.currencies.map((item) => item.symbol === currency.symbol ? { ...item, depositAddress: event.target.value } : item) }))} placeholder={`${currency.symbol} Demo address`} /></label>)}</div></div>
        <div className="admin-card"><h2><Megaphone size={15} style={{ verticalAlign: "-3px", marginRight: 7 }} />Brand and contact</h2><div className="stack-form"><label>Site name<input className="field" value={draft.copy.brandName} onChange={(event) => setDraft((old) => ({ ...old, copy: { ...old.copy, brandName: event.target.value } }))} /></label><label>Telegram Contact copy<input className="field" value={draft.telegramText} onChange={(event) => setDraft((old) => ({ ...old, telegramText: event.target.value }))} /></label><label>Telegram Link (HTTPS)<input className="field" value={draft.telegramUrl} onChange={(event) => setDraft((old) => ({ ...old, telegramUrl: event.target.value }))} /></label><label>Footer note<input className="field" value={draft.copy.footerNote} onChange={(event) => setDraft((old) => ({ ...old, copy: { ...old.copy, footerNote: event.target.value } }))} /></label></div></div>
        <div className="admin-card admin-wide"><h2>Home and community copy</h2><div className="admin-grid"><label className="field-label" style={{ gridColumn: "1/-1" }}>Home page top notice (editable)<textarea className="field" rows={2} value={draft.copy.demoBanner} onChange={(event) => setDraft((old) => ({ ...old, copy: { ...old.copy, demoBanner: event.target.value } }))} /></label><label className="field-label" style={{ gridColumn: "1/-1" }}>Bottom transparency note (editable)<textarea className="field" rows={3} value={draft.copy.financialDisclosure} onChange={(event) => setDraft((old) => ({ ...old, copy: { ...old.copy, financialDisclosure: event.target.value } }))} /></label><label className="field-label">Banner kicker<input className="field" value={draft.copy.heroKicker} onChange={(event) => setDraft((old) => ({ ...old, copy: { ...old.copy, heroKicker: event.target.value } }))} /></label><label className="field-label">Main headline (first line)<input className="field" value={draft.copy.heroHeadline} onChange={(event) => setDraft((old) => ({ ...old, copy: { ...old.copy, heroHeadline: event.target.value } }))} /></label><label className="field-label">Main headline (accent line)<input className="field" value={draft.copy.heroAccent} onChange={(event) => setDraft((old) => ({ ...old, copy: { ...old.copy, heroAccent: event.target.value } }))} /></label><label className="field-label">Banner introduction<textarea className="field" rows={3} value={draft.copy.heroIntro} onChange={(event) => setDraft((old) => ({ ...old, copy: { ...old.copy, heroIntro: event.target.value } }))} /></label><label className="field-label">Features heading<input className="field" value={draft.copy.featureHeading} onChange={(event) => setDraft((old) => ({ ...old, copy: { ...old.copy, featureHeading: event.target.value } }))} /></label><label className="field-label">Features description<textarea className="field" rows={2} value={draft.copy.featureIntro} onChange={(event) => setDraft((old) => ({ ...old, copy: { ...old.copy, featureIntro: event.target.value } }))} /></label><label className="field-label">Editorial heading<input className="field" value={draft.copy.editorialHeading} onChange={(event) => setDraft((old) => ({ ...old, copy: { ...old.copy, editorialHeading: event.target.value } }))} /></label><label className="field-label">Featured content title<input className="field" value={draft.contentTitle} onChange={(event) => setDraft((old) => ({ ...old, contentTitle: event.target.value }))} /></label><label className="field-label">Featured content description<textarea className="field" rows={3} value={draft.contentCopy} onChange={(event) => setDraft((old) => ({ ...old, contentCopy: event.target.value }))} /></label><label className="field-label">Community heading<input className="field" value={draft.copy.communityHeading} onChange={(event) => setDraft((old) => ({ ...old, copy: { ...old.copy, communityHeading: event.target.value } }))} /></label><label className="field-label">Community description<textarea className="field" rows={2} value={draft.copy.communityIntro} onChange={(event) => setDraft((old) => ({ ...old, copy: { ...old.copy, communityIntro: event.target.value } }))} /></label></div><div className="admin-grid" style={{ marginTop: 14 }}>{draft.copy.features.map((feature, index) => <div className="admin-card" key={index}><h2>Feature card {index + 1}</h2><label className="field-label">Title<input className="field" value={feature.title} onChange={(event) => setDraft((old) => ({ ...old, copy: { ...old.copy, features: old.copy.features.map((item, i) => i === index ? { ...item, title: event.target.value } : item) } }))} /></label><label className="field-label" style={{ marginTop: 9 }}>Description<textarea className="field" rows={3} value={feature.body} onChange={(event) => setDraft((old) => ({ ...old, copy: { ...old.copy, features: old.copy.features.map((item, i) => i === index ? { ...item, body: event.target.value } : item) } }))} /></label></div>)}</div></div>
        <div className="admin-card admin-wide"><h2>About page content</h2><div className="admin-grid"><label className="field-label">Page summary<input className="field" value={draft.copy.aboutIntro} onChange={(event) => setDraft((old) => ({ ...old, copy: { ...old.copy, aboutIntro: event.target.value } }))} /></label><label className="field-label">Page title<input className="field" value={draft.copy.aboutHeading} onChange={(event) => setDraft((old) => ({ ...old, copy: { ...old.copy, aboutHeading: event.target.value } }))} /></label><label className="field-label" style={{ gridColumn: "1/-1" }}>Body (blank line between paragraphs)<textarea className="field" rows={7} value={draft.copy.aboutBody} onChange={(event) => setDraft((old) => ({ ...old, copy: { ...old.copy, aboutBody: event.target.value } }))} /></label></div></div>
        <div className="admin-card admin-wide"><p className="muted" style={{ fontSize: 11 }}>All site copy and images are stored in this browser. They do not sync across devices. Failed saves do not apply the draft and show an error notice.</p><button className="button button-primary" onClick={saveContent}><Save size={15} />Save site content</button></div>
      </section>}

      {tab === "comments" && <section className="admin-section admin-grid">
        <div className="admin-card admin-wide"><h2>Comment moderation queue</h2><p>User comments appear only after approval. You can write and save an official reply for each comment. Content is stored in this browser.</p><div className="review-controls" style={{ margin: "0 0 12px" }}>{state.showOfficialContentButton && <><button className="button button-ghost" onClick={generateComment}><Sparkles size={14} />Add official content</button><span className="status-tag">Official content is clearly separated from user submissions</span></>}</div>
          {publicComments.length === 0 && <div className="empty-note">There are no comment records.</div>}
          {publicComments.map((comment) => <article className="comment-review" key={comment.id}>
            <div className="comment-top"><span className="comment-name">Anonymous account</span><span className={comment.approved ? "status-tag" : "demo-tag"}>{comment.generated ? "Official content" : comment.approved ? "Approved" : "Pending review"}</span></div>
            <textarea className="field" rows={3} value={editing[comment.id] ?? comment.body} onChange={(event) => setEditing((old) => ({ ...old, [comment.id]: event.target.value }))} />
            {comment.image && <img className="comment-image" src={comment.image} alt="Comment image" />}
            <div className="review-controls"><button className="tiny-button" onClick={() => { updateComment(comment.id, { body: editing[comment.id] ?? comment.body }); setEditing((old) => { const next = { ...old }; delete next[comment.id]; return next; }); setStatus("Comment content saved."); }}><Pencil size={12} style={{ verticalAlign: "-2px", marginRight: 4 }} />Save edit</button><button className="tiny-button good" onClick={() => { updateComment(comment.id, { approved: true }); setStatus("Comment approved."); }}><Check size={12} style={{ verticalAlign: "-2px", marginRight: 4 }} />Approve</button><button className="tiny-button" onClick={() => { updateComment(comment.id, { approved: false }); setStatus("Comment returned to pending review."); }}><X size={12} style={{ verticalAlign: "-2px", marginRight: 4 }} />Return to review</button>{comment.generated && <button className="tiny-button good" onClick={() => togglePinned(comment.id)}><Pin size={12} style={{ verticalAlign: "-2px", marginRight: 4 }} />{comment.pinned ? "Unpin" : "Pin to home"}</button>}<button className="tiny-button danger" onClick={() => setState((old) => ({ ...old, comments: old.comments.filter((entry) => entry.id !== comment.id) }))}>Delete</button></div>
            {!comment.generated && <><label className="field-label" style={{ display: "block", marginTop: 12 }}>Official reply to this comment<textarea className="field" rows={2} value={replyDrafts[comment.id] ?? comment.adminReply ?? ""} onChange={(event) => setReplyDrafts((old) => ({ ...old, [comment.id]: event.target.value }))} placeholder="Enter a reply; save an empty field to clear the current reply" /></label><div className="review-controls"><button className="tiny-button good" onClick={() => saveCommentReply(comment.id)}><Check size={12} style={{ verticalAlign: "-2px", marginRight: 4 }} />Save reply</button></div></>}
          </article>)}
        </div>
        <div className="admin-card"><h2>Official content rules</h2><p>When “Show official content button” is enabled, admins can publish comments labeled “Official content”.</p>{state.showOfficialContentButton && <button className="button button-ghost" onClick={generateComment}><Sparkles size={14} />Add official content</button>}</div>
        <div className="admin-card admin-wide"><h2>Add admin comment</h2><p>{state.showOfficialContentButton ? "Official content mode is enabled. Published comments appear anonymously with the “Official content” label." : "Standard comment mode is active. Published comments appear anonymously without the “Official content” label."}Comments and images are stored only in this browser.</p><div className="toggle-row"><label className="toggle-label"><input type="checkbox" checked={state.showOfficialContentButton} onChange={(event) => setState((old) => ({ ...old, showOfficialContentButton: event.target.checked }))} /><span>Show official content button</span></label><span className="status-tag">{state.showOfficialContentButton ? "Enabled" : "Disabled"}</span></div><form className="stack-form" onSubmit={addAdminComment}><label>Comment content<textarea className="field" rows={4} value={newCommentBody} onChange={(event) => setNewCommentBody(event.target.value)} placeholder="Enter the comment to publish" /></label>{newCommentImage && <div className="comment-image-preview"><img src={newCommentImage} alt="Admin comment image preview" /><button type="button" className="tiny-button danger" onClick={() => setNewCommentImage("")}>Remove image</button></div>}<div className="review-controls"><label className="button button-ghost file-pick"><ImagePlus size={15} />Add image<input type="file" accept="image/*" onChange={handleCommentImage} /></label><button className="button button-primary" type="submit" disabled={!newCommentBody.trim() && !newCommentImage}>Publish to public site<Check size={14} /></button></div></form></div>
        <div className="admin-card"><h2>Moderation status</h2><p>There are currently {state.comments.filter((item) => !item.approved && !item.generated).length}  pending user comments and {state.comments.filter((item) => item.approved).length}  public comments.</p><div className="status-tag">NO TIMESTAMPS DISPLAYED</div></div>
      </section>}
      {tab === "transactions" && <section className="admin-section admin-grid">
        <div className="admin-card admin-wide"><h2>Deposit / withdrawal requests</h2><p>Records amounts and addresses submitted from the account center. Stored only in this browser; not real orders or financial transactions.</p>
          {state.transactions.length === 0 ? <div className="empty-note">There are no deposit or withdrawal records yet.</div> : state.transactions.slice().sort((a, b) => b.createdAt.localeCompare(a.createdAt)).map((record) => <article className="comment-review" key={record.id}>
            <div className="comment-top"><span className="comment-name">{record.type === "deposit" ? `Deposit request${record.currency ? ` · ${record.currency}` : ""}` : "Withdrawal request"}</span><span className={record.status === "rejected" || record.status === "cancelled" ? "demo-tag" : "status-tag"}>{record.status === "pending" ? (record.type === "withdraw" ? "Pending review · amount frozen" : "Pending review") : record.status === "approved" ? (record.type === "deposit" ? "Payment completed · credited" : "Approved · deducted") : record.status === "rejected" ? (record.type === "withdraw" ? "Rejected · returned" : "Rejected · not credited") : record.status === "cancelled" ? "Cancelled · not credited" : "Submitted"}　·　{formatNewYorkDateTime(record.createdAt)}</span></div>
            <div className="info-row"><span>Account</span><span>{record.email}</span></div>
            <div className="info-row"><span>Amount (USD)</span><span>${record.amount.toFixed(2)}</span></div>
            {record.type === "deposit" && record.currency && Number.isFinite(record.currencyAmount) && <div className="info-row"><span>Converted amount</span><span>{record.currencyAmount!.toLocaleString(undefined, { maximumFractionDigits: 8 })} {record.currency}{Number.isFinite(record.currencyRate) ? ` · 1 ${record.currency} ≈ $${record.currencyRate!.toLocaleString(undefined, { maximumFractionDigits: 6 })}` : ""}</span></div>}
            {record.type === "withdraw" && <div><div className="account-meta">Withdrawal address</div><div className="address-box">{record.address || "Not entered"}</div></div>}
            {record.type === "deposit" && <div><div className="account-meta">Deposit address</div><div className="address-box demo">{record.address || "Not set"}</div></div>}
            {record.type === "deposit" && record.proofImage && <div style={{ marginTop: 10 }}><div className="account-meta">Deposit receipt image</div><img className="comment-image" src={record.proofImage} alt="Deposit receipt image submitted by the user" style={{ maxHeight: 320, objectFit: "contain" }} /></div>}
            {record.type === "deposit" && !record.proofImage && <p className="muted">This record has no receipt image.</p>}
            {record.status === "rejected" && record.rejectionReason && <p className="form-error">Rejection reason：{record.rejectionReason}</p>}
            {record.status === "cancelled" && record.cancellationReason && <p className="muted">Cancellation note: {record.cancellationReason}</p>}
            {record.type === "deposit" && record.status === "pending" && <div className="review-controls"><button className="tiny-button good" onClick={() => approveDeposit(record.id)}>Approve and credit</button><label className="field-label" style={{ flex: "1 1 240px" }}>Review notes<textarea className="field" rows={2} value={rejectionReasons[record.id] ?? ""} onChange={(event) => setRejectionReasons((old) => ({ ...old, [record.id]: event.target.value }))} placeholder="Enter a reason when rejecting; cancellation note is optional" /></label><button className="tiny-button danger" onClick={() => rejectDeposit(record.id)}>Reject</button><button className="tiny-button" onClick={() => cancelDeposit(record.id)}>Cancel deposit</button></div>}
            {record.type === "withdraw" && record.status === "pending" && <div className="review-controls"><button className="tiny-button good" onClick={() => approveWithdrawal(record.id)}>Approve and deduct</button><label className="field-label" style={{ flex: "1 1 240px" }}>Rejection reason<textarea className="field" rows={2} value={rejectionReasons[record.id] ?? ""} onChange={(event) => setRejectionReasons((old) => ({ ...old, [record.id]: event.target.value }))} placeholder="Explain the rejection reason" /></label><button className="tiny-button danger" onClick={() => rejectWithdrawal(record.id)}>Reject and return amount</button></div>}
          </article>)}
        </div>
      </section>}
      {status && <div className="panel-card" style={{ marginBottom: 18 }}><p className={status.includes("Failed") || status.includes("failed") || status.includes("Not performed") || status.startsWith("Please") ? "form-error" : "success-note"}>{status}</p></div>}
      <div style={{ paddingBottom: 40 }} />
    </div>
  </main>;
}
