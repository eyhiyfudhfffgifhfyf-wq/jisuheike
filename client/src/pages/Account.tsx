import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { Link } from "wouter";
import { ArrowDownToLine, ArrowLeft, ArrowUpFromLine, Check, Copy, ImagePlus, RefreshCw, Repeat2, ShieldAlert, Wallet } from "lucide-react";
import { useDemo, type DemoUser, type TransactionRecord } from "../lib/demoStore";
import { isSixDigitPin, verifyWithdrawalPin } from "../lib/withdrawalPin";
import { formatNewYorkDateTime } from "../lib/dateTime";
import { toast } from "sonner";
import { readImageDataUrl } from "../lib/imageData";
import { fetchMarketRates, getEffectiveRate } from "../lib/exchangeRates";

const MAX_DEMO_AMOUNT = 1_000_000_000;
const TOKEN_ICONS: Record<string, string> = { BTC: "₿", ETH: "Ξ", SOL: "S", USDT: "₮", USDC: "$" };
const TOKEN_LOGOS: Record<string, string> = { BTC: "/token-logos/btc.svg", ETH: "/token-logos/eth.svg", SOL: "/token-logos/sol.svg", USDT: "/token-logos/usdt.svg", USDC: "/token-logos/usdc.svg" };

function tokenAmount(user: DemoUser | undefined, symbol: string): number {
  if (!user) return 0;
  const saved = user.balances?.[symbol];
  if (Number.isFinite(saved)) return Math.max(0, Number(saved));
  return symbol === "USDT" ? Math.max(0, user.balance) : 0;
}

function transactionStatus(record: TransactionRecord): string {
  if (record.status === "approved") return "Approved";
  if (record.status === "rejected") return "Rejected";
  if (record.status === "cancelled") return "Cancelled";
  if (record.type === "deposit") return "Pending";
  return "Submitted";
}

export default function AccountPage() {
  const { state, setState, commitNow } = useDemo();
  const user = state.users.find((entry) => entry.email === state.currentEmail);
  const [mode, setMode] = useState<"deposit" | "withdraw" | "exchange" | null>(null);
  const [exchangeFrom, setExchangeFrom] = useState("ETH");
  const [depositCurrency, setDepositCurrency] = useState("USDT");
  const [exchangeAmount, setExchangeAmount] = useState("");
  const [syncingRates, setSyncingRates] = useState(false);
  const [amount, setAmount] = useState("");
  const [confirmedAmount, setConfirmedAmount] = useState<number | null>(null);
  const [confirmedDepositQuote, setConfirmedDepositQuote] = useState<{ currency: string; currencyAmount: number; usdPerCoin: number } | null>(null);
  const [wallet, setWallet] = useState(user?.wallet ?? "");
  const [pin, setPin] = useState("");
  const [verifiedPin, setVerifiedPin] = useState<{ hash: string; salt: string } | null>(null);
  const [note, setNote] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [validating, setValidating] = useState(false);
  const [receiptImage, setReceiptImage] = useState("");
  const [receiptUploadOpen, setReceiptUploadOpen] = useState(false);
  const [proofProcessing, setProofProcessing] = useState(false);
  const submitLock = useRef(false);
  const flowLock = useRef(false);
  const balanceItems = useMemo(() => state.currencies.map((currency) => {
    const amount = tokenAmount(user, currency.symbol);
    const rate = getEffectiveRate(state.exchangeRates.marketRates, state.exchangeRates.adjustments, currency.symbol);
    return { ...currency, amount, rate, usdValue: amount * rate };
  }).filter((item) => item.amount > 0), [state.currencies, state.exchangeRates, user]);
  const totalBalanceUsd = balanceItems.reduce((sum, item) => sum + item.usdValue, 0);
  const pendingWithdrawalTotal = useMemo(() => user ? state.transactions.filter((record) => record.email === user.email && record.type === "withdraw" && record.status === "pending").reduce((sum, record) => sum + record.amount, 0) : 0, [state.transactions, user]);
  const availableBalance = Math.max(0, totalBalanceUsd - pendingWithdrawalTotal);
  const myPendingComments = useMemo(() => user ? state.comments.filter((comment) => comment.email === user.email && !comment.approved && !comment.generated) : [], [state.comments, user]);
  const myTransactions = useMemo(() => user ? state.transactions.filter((record) => record.email === user.email).slice().sort((a, b) => b.createdAt.localeCompare(a.createdAt)) : [], [state.transactions, user]);
  const depositAddress = state.currencies.find((currency) => currency.symbol === depositCurrency)?.depositAddress ?? "";
  const depositRate = getEffectiveRate(state.exchangeRates.marketRates, state.exchangeRates.adjustments, depositCurrency);
  const liveDepositQuote = Number(amount) * depositRate;
  const exchangeRate = getEffectiveRate(state.exchangeRates.marketRates, state.exchangeRates.adjustments, exchangeFrom);
  const usdtRate = getEffectiveRate(state.exchangeRates.marketRates, state.exchangeRates.adjustments, "USDT");
  const exchangeQuote = Number(exchangeAmount) > 0 ? Number(exchangeAmount) * exchangeRate / usdtRate : 0;

  const syncLiveRates = async () => {
    setSyncingRates(true);
    try {
      const marketRates = await fetchMarketRates(state.currencies);
      setState((old) => ({ ...old, exchangeRates: { ...old.exchangeRates, marketRates: { ...old.exchangeRates.marketRates, ...marketRates }, updatedAt: new Date().toISOString(), source: "live" } }));
    } catch { /* keep the last configured rate */ }
    finally { setSyncingRates(false); }
  };

  useEffect(() => {
    void syncLiveRates();
    const timer = window.setInterval(() => { void syncLiveRates(); }, 300000);
    return () => window.clearInterval(timer);
  }, [state.currencies]);

  const openFlow = (nextMode: "deposit" | "withdraw") => {
    submitLock.current = false;
    flowLock.current = false;
    setSubmitting(false);
    setValidating(false);
    setMode(nextMode);
    setAmount("");
    setPin("");
    setVerifiedPin(null);
    setConfirmedAmount(null);
    setConfirmedDepositQuote(null);
    setNote("");
    setReceiptImage("");
    setReceiptUploadOpen(false);
    setDepositCurrency(state.currencies.find((currency) => currency.symbol === "USDT")?.symbol ?? state.currencies[0]?.symbol ?? "");
  };

  const openExchange = () => { setMode("exchange"); setExchangeAmount(""); setNote(""); };

  const closeFlow = () => {
    submitLock.current = false;
    flowLock.current = false;
    setSubmitting(false);
    setValidating(false);
    setMode(null);
    setConfirmedAmount(null);
    setConfirmedDepositQuote(null);
    setPin("");
    setVerifiedPin(null);
    setReceiptImage("");
    setReceiptUploadOpen(false);
  };

  const confirmExchange = () => {
    if (!user) return;
    const amountValue = Number(exchangeAmount);
    const availableToken = tokenAmount(user, exchangeFrom);
    if (!Number.isFinite(amountValue) || amountValue <= 0) { setNote("Enter a valid exchange amount."); return; }
    if (amountValue > availableToken + 1e-9) { setNote(`${exchangeFrom} Insufficient balance. Available: ${availableToken.toFixed(8)} ${exchangeFrom}.`); return; }
    const quote = amountValue * exchangeRate / usdtRate;
    if (!Number.isFinite(quote) || quote <= 0) { setNote("The current exchange rate is unavailable. Refresh market data and try again."); return; }
    if (!window.confirm(`Confirm exchanging ${amountValue.toLocaleString(undefined, { maximumFractionDigits: 8 })} ${exchangeFrom} for approximately ${quote.toLocaleString(undefined, { maximumFractionDigits: 8 })} USDT?`)) return;
    const saved = commitNow((old) => {
      const latestUser = old.users.find((entry) => entry.email === user.email);
      if (!latestUser || old.currentEmail !== user.email || latestUser.banned) return null;
      const balances = { ...(latestUser.balances ?? {}) };
      const latestFrom = tokenAmount(latestUser, exchangeFrom);
      const latestUsdt = tokenAmount(latestUser, "USDT");
      if (amountValue > latestFrom + 1e-9) return null;
      balances[exchangeFrom] = Math.max(0, latestFrom - amountValue);
      balances.USDT = latestUsdt + quote;
      const nextBalance = old.currencies.reduce((sum, currency) => sum + tokenAmount({ ...latestUser, balances }, currency.symbol) * getEffectiveRate(old.exchangeRates.marketRates, old.exchangeRates.adjustments, currency.symbol), 0);
      return { ...old, users: old.users.map((entry) => entry.email === user.email ? { ...entry, balances, balance: Math.round(nextBalance * 100) / 100 } : entry) };
    });
    if (!saved) { setNote("Exchange failed. Refresh and try again."); return; }
    toast.success(`Exchange successful: ${quote.toFixed(8)} USDT`);
    closeFlow();
  };

  const saveWallet = (event: FormEvent) => {
    event.preventDefault();
    if (!user) return;
    let failure = "";
    const saved = commitNow((old) => {
      const latestUser = old.users.find((entry) => entry.email === user.email);
      if (old.currentEmail !== user.email || !latestUser || latestUser.banned) {
        failure = "Your account state changed. Sign in again before saving the withdrawal address.";
        return null;
      }
      return { ...old, users: old.users.map((entry) => entry.email === user.email ? { ...entry, wallet: wallet.trim() } : entry) };
    });
    if (saved) { setWallet(wallet.trim()); setNote(""); toast.success("Address saved successfully"); }
    else setNote(failure || "Save failed: the browser could not save the withdrawal address. Check local storage and try again.");
  };

  const copyDepositAddress = async () => {
    try {
      await navigator.clipboard.writeText(depositAddress);
      setNote("");
      setReceiptUploadOpen(true);
      toast.success("Copied");
    } catch {
      const field = document.createElement("textarea");
      field.value = depositAddress;
      field.style.position = "fixed";
      field.style.opacity = "0";
      document.body.appendChild(field);
      field.select();
      let copied = false;
      try { copied = document.execCommand("copy"); } catch { copied = false; }
      field.remove();
      if (copied) { setNote(""); setReceiptUploadOpen(true); toast.success("Copied"); }
      else setNote("Clipboard access failed. Select and copy the address manually.");
    }
  };

  const handleDepositProofChange = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.currentTarget.files?.[0];
    event.currentTarget.value = "";
    if (!file) return;
    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) { setNote("Choose a JPG, PNG, or WebP image."); return; }
    setProofProcessing(true);
    setNote("");
    try {
      const dataUrl = await readImageDataUrl(file, 240_000);
      setReceiptImage(dataUrl);
    } catch (error) {
      setReceiptImage("");
      setNote(error instanceof Error ? error.message : "Could not process this image. Choose another image and try again.");
    } finally {
      setProofProcessing(false);
    }
  };

  const requestFlow = async (event: FormEvent) => {
    event.preventDefault();
    if (flowLock.current) return;
    flowLock.current = true;
    setValidating(true);
    setNote("");
    try {
      const rawValue = Number(amount);
      const value = Math.round(rawValue * 100) / 100;
      if (!Number.isFinite(rawValue) || rawValue <= 0 || rawValue > MAX_DEMO_AMOUNT || !Number.isFinite(value) || value <= 0) { setNote(`Enter a valid amount greater than 0 and no more than ${MAX_DEMO_AMOUNT.toLocaleString()}.`); return; }
      if (!mode || mode === "exchange" || !user) return;
      if (mode === "deposit") {
        if (depositRate <= 0) { setNote("The current currency rate is unavailable. Refresh market data and try again."); return; }
        setConfirmedDepositQuote({ currency: depositCurrency, currencyAmount: value, usdPerCoin: depositRate });
      }
      if (mode === "withdraw") {
        if (!user.wallet.trim()) { setNote("Save your personal withdrawal address first."); return; }
        if (!user.withdrawalPinHash || !user.withdrawalPinSalt) { setNote("No withdrawal PIN is set. Close this dialog and open “Withdrawal PIN” from the top-right menu to set one."); return; }
        if (!isSixDigitPin(pin)) { setNote("Enter your 6-digit withdrawal PIN."); return; }
        if (!await verifyWithdrawalPin(pin, user)) { setPin(""); setNote("Incorrect withdrawal PIN. Please try again."); return; }
        if (value > availableBalance) { setNote(`Insufficient available balance. Available: ${availableBalance.toFixed(2)}; pending frozen amount: ${pendingWithdrawalTotal.toFixed(2)}.`); return; }
        setVerifiedPin({ hash: user.withdrawalPinHash, salt: user.withdrawalPinSalt });
        setPin("");
      } else {
        setVerifiedPin(null);
      }
      setConfirmedAmount(value);
    } catch {
      setNote("This browser cannot verify the withdrawal PIN. Open the preview in a secure context with Web Crypto support.");
    } finally {
      flowLock.current = false;
      setValidating(false);
    }
  };

  const submitRequest = () => {
    if (submitLock.current || confirmedAmount === null || !mode || mode === "exchange" || !user) return;
    if (mode === "deposit" && (!depositAddress || !confirmedDepositQuote || !receiptUploadOpen || !receiptImage || proofProcessing)) { setNote("Choose a configured currency address, copy it, and upload a deposit receipt image first."); return; }
    submitLock.current = true;
    setSubmitting(true);
    let validationError = "";
    const requestMode = mode;
    const saved = commitNow((old) => {
      const latestUser = old.users.find((entry) => entry.email === user.email);
      if (old.currentEmail !== user.email || !latestUser || latestUser.banned) {
        validationError = "Your account state changed. Sign in again before submitting.";
        return null;
      }
      if (requestMode === "withdraw") {
        if (!latestUser.wallet.trim()) {
          validationError = "Save your personal withdrawal address first.";
          return null;
        }
        if (!verifiedPin || latestUser.withdrawalPinHash !== verifiedPin.hash || latestUser.withdrawalPinSalt !== verifiedPin.salt) {
          validationError = "The withdrawal PIN changed or verification expired. Enter the PIN again.";
          return null;
        }
        const frozen = old.transactions
          .filter((record) => record.email === latestUser.email && record.type === "withdraw" && record.status === "pending")
          .reduce((sum, record) => sum + record.amount, 0);
        if (!Number.isFinite(latestUser.balance) || !Number.isFinite(frozen) || frozen < 0) {
          validationError = "The account balance or frozen amount is invalid. The withdrawal request was not submitted.";
          return null;
        }
        const latestAvailable = Math.max(0, latestUser.balance - frozen);
        if (confirmedAmount > latestAvailable) {
          validationError = `Available balance changed, so the withdrawal failed. Available: ${latestAvailable.toFixed(2)}; pending frozen amount: ${frozen.toFixed(2)}.`;
          return null;
        }
      }
      const record: TransactionRecord = {
        id: crypto.randomUUID(),
        email: latestUser.email,
        type: requestMode,
        amount: requestMode === "deposit" && confirmedDepositQuote ? confirmedDepositQuote.currencyAmount * confirmedDepositQuote.usdPerCoin : confirmedAmount,
        address: requestMode === "withdraw" ? latestUser.wallet : old.currencies.find((currency) => currency.symbol === confirmedDepositQuote?.currency)?.depositAddress ?? "",
        currency: requestMode === "deposit" ? confirmedDepositQuote?.currency : undefined,
        currencyAmount: requestMode === "deposit" ? confirmedDepositQuote?.currencyAmount : undefined,
        currencyRate: requestMode === "deposit" ? confirmedDepositQuote?.usdPerCoin : undefined,
        createdAt: new Date().toISOString(),
        status: "pending",
        proofImage: requestMode === "deposit" ? receiptImage : undefined,
      };
      return { ...old, transactions: [record, ...old.transactions] };
    });
    if (!saved) {
      submitLock.current = false;
      setSubmitting(false);
      setConfirmedAmount(null);
      setPin("");
      setVerifiedPin(null);
      setNote(validationError || "Submission failed: the browser could not save the request. Check local storage and try again.");
      return;
    }
    setNote(requestMode === "withdraw" ? "Withdrawal submitted successfully. Please wait and do not submit again." : "Deposit submitted successfully. Your receipt image and request are now pending review.");
    setMode(null);
    setAmount("");
    setPin("");
    setVerifiedPin(null);
    setConfirmedAmount(null);
    setSubmitting(false);
  };

  const noteIsError = note.includes("Failed") || note.includes("failed") || note.includes("insufficient") || note.includes("incorrect") || note.includes("invalid") || note.includes("changed") || note.startsWith("Please") || note.startsWith("Not yet") || note.startsWith("Unable") || note.startsWith("This browser");

  return <main>
    <div className="page-wrap">
      <div className="page-heading account-page-heading">
        <div><span className="eyebrow">USER CENTER / 01</span><h1>Account Center</h1></div>
        <Link className="button button-ghost" href="/"><ArrowLeft size={14} />Return home</Link>
      </div>
      {!user ? <section className="panel-card" style={{ marginBottom: 50 }}><div className="card-title"><h2>Not signed in</h2><span>LOCAL ONLY</span></div><p className="muted" style={{ fontSize: 12 }}>Sign in or register from the top menu before viewing your account center.</p><Link href="/" className="button button-primary">Return home to sign in</Link></section> : user.banned ? <section className="panel-card" style={{ marginBottom: 50 }}><div className="demo-warning"><ShieldAlert size={18} />This account has been blocked from signing in by the administrator.</div></section> : <>
        <div className="account-layout">
          <div className="account-info">
            <section className="balance-card">
              <div className="card-title"><h2>Personal account balance</h2></div>
              <div className="balance-value">${availableBalance.toFixed(2)}</div>
              <div className="balance-caption">Available balance</div>
              {balanceItems.length > 0 && <div className="token-balances">{balanceItems.map((item) => <div className="token-balance-row" key={item.symbol}><span className="token-icon">{TOKEN_LOGOS[item.symbol] ? <img className="token-logo" src={TOKEN_LOGOS[item.symbol]} alt={`${item.symbol} logo`} /> : TOKEN_ICONS[item.symbol] ?? item.symbol.slice(0, 1)}</span><span className="token-balance-main"><strong>{item.symbol}</strong><span>{item.amount.toLocaleString(undefined, { maximumFractionDigits: 8 })} {item.symbol}</span></span><span className="token-balance-price">${item.rate.toLocaleString(undefined, { maximumFractionDigits: 6 })}<small>≈ ${item.usdValue.toLocaleString(undefined, { maximumFractionDigits: 2 })}</small></span></div>)}</div>}
              {pendingWithdrawalTotal > 0 && <p className="muted" style={{ fontSize: 11, margin: "10px 0 0" }}>Withdrawal pending review (frozen): {pendingWithdrawalTotal.toFixed(2)}</p>}
              <div className="balance-actions">
                <button className="button button-primary" onClick={() => openFlow("deposit")}><ArrowDownToLine size={15} />Deposit</button>
                <button className="button" onClick={() => openFlow("withdraw")}><ArrowUpFromLine size={15} />Withdraw</button>
                <button className="button" onClick={openExchange}><Repeat2 size={15} />Exchange</button>
              </div>
            </section>
          </div>

          <div className="account-info">
            <section className="panel-card">
              <div className="card-title"><h2>My withdrawal address</h2></div>
              <form className="wallet-form" onSubmit={saveWallet} noValidate>
                <label>USDT TRC-20 Address<input className="field" value={wallet} onChange={(event) => setWallet(event.target.value)} placeholder="Enter an address; do not use a real key" /></label>
                <button className="button button-primary" type="submit"><Check size={15} />Save address</button>
              </form>
            </section>
            <section className="panel-card">
              <div className="card-title"><h2>Account information</h2></div>
              <div className="info-row"><span>Email</span><span>{user.email}</span></div>
              <div className="info-row"><span>Account status</span><span>{user.banned ? "Blocked" : "Active"}</span></div>
              <div className="info-row"><span>Withdrawal PIN</span><span>{user.withdrawalPinHash && user.withdrawalPinSalt ? "Set" : "Not set"}</span></div>
              <div className="info-row"><span>Storage</span><span>This browser localStorage</span></div>
              <div className="info-row"><span>Cross-device sync</span><span>Not supported</span></div>
            </section>
          </div>
        </div>

        <section className="section" style={{ paddingTop: 15 }}>
          <div className="section-head"><div><span className="eyebrow">MY TRANSACTIONS</span><h2>My deposit / withdrawal history</h2></div></div>
          {myTransactions.length === 0 ? <div className="empty-note">No deposit or withdrawal requests yet.</div> : <div className="comment-list">{myTransactions.map((record) => <article className="comment-review" key={record.id}>
            <div className="comment-top"><span className="comment-name">{record.type === "deposit" ? `Deposit${record.currency ? ` · ${record.currency}` : ""}` : "Withdraw"} · ${record.amount.toFixed(2)} USD</span><span className={record.type === "withdraw" && (record.status === "rejected" || record.status === "cancelled") ? "demo-tag" : "status-tag"}>{transactionStatus(record)}</span></div>
            <div className="account-meta">{formatNewYorkDateTime(record.createdAt)}</div>
            {record.status === "rejected" && record.rejectionReason && <p className="form-error">Rejection reason: {record.rejectionReason}</p>}
            {record.type === "withdraw" && record.status === "cancelled" && record.cancellationReason && <p className="muted">Admin cancellation note: {record.cancellationReason}</p>}
          </article>)}</div>}
        </section>

        {myPendingComments.length > 0 && <section className="section" style={{ paddingTop: 20 }}><div className="section-head"><div><span className="eyebrow">MY SUBMISSIONS</span><h2>My pending comments</h2></div><p>It will appear in the public comments after approval.</p></div><div className="comment-list">{myPendingComments.map((comment) => <article className="comment" key={comment.id}><div className="comment-top"><span className="comment-name">My comment</span><span className="status-tag">Pending review</span></div>{comment.body && <div className="comment-body">{comment.body}</div>}{comment.image && <img className="comment-image" src={comment.image} alt="Image attached to my comment" />}</article>)}</div></section>}
      </>}

        {mode && <div className="modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) closeFlow(); }}>
        <section className="auth-modal" role="dialog" aria-modal="true" aria-labelledby="transaction-heading">
          <button className="modal-close" aria-label="Close" onClick={closeFlow}>×</button>
          <span className="eyebrow"><Wallet size={14} />ACCOUNT REQUEST</span>
          <h2 id="transaction-heading">{mode === "deposit" ? "Deposit" : mode === "withdraw" ? "Withdraw" : "Currency exchange"}</h2>
          {mode === "exchange" ? <div className="stack-form">
            <label>Currency to exchange<select className="field" value={exchangeFrom} onChange={(event) => setExchangeFrom(event.target.value)}>{state.currencies.filter((currency) => currency.symbol !== "USDT").map((currency) => <option key={currency.symbol} value={currency.symbol}>{currency.symbol}</option>)}</select></label>
            <label>Exchange amount<input className="field" type="number" min="0" step="any" value={exchangeAmount} onChange={(event) => setExchangeAmount(event.target.value)} placeholder={`Enter ${exchangeFrom} amount`} /></label>
            <p className="muted" style={{ fontSize: 11, margin: 0 }}>Current balance: {tokenAmount(user, exchangeFrom).toLocaleString(undefined, { maximumFractionDigits: 8 })} {exchangeFrom}</p>
            <div className="exchange-quote"><span>{exchangeAmount || "0"} {exchangeFrom}</span><Repeat2 size={16} /><strong>{exchangeQuote.toFixed(2)} USDT</strong></div>
            <div className="rate-row">
              <span>1 {exchangeFrom} ≈ ${exchangeRate.toLocaleString(undefined, { maximumFractionDigits: 2 })}</span>
              <button className="tiny-button" type="button" onClick={() => void syncLiveRates()} disabled={syncingRates}><RefreshCw size={13} className={syncingRates ? "animate-spin" : ""} />{syncingRates ? "Syncing" : "Refresh rates"}</button>
            </div>
            <p className="muted" style={{ fontSize: 11 }}>Exchange quotes are denominated in USD; the target currency is USDT.</p>
            {note && <p className="form-error" role="status">{note}</p>}
            <button className="button button-primary button-wide" type="button" onClick={confirmExchange}>Confirm exchange<Check size={15} /></button>
          </div> : confirmedAmount === null ? <form className="stack-form" onSubmit={requestFlow} noValidate>
            {mode === "deposit" && <label>Deposit currency<select className="field" value={depositCurrency} onChange={(event) => { setDepositCurrency(event.target.value); setConfirmedDepositQuote(null); }}>{state.currencies.map((currency) => <option key={currency.symbol} value={currency.symbol}>{currency.symbol}</option>)}</select></label>}
            <label>{mode === "deposit" ? `Deposit amount (${depositCurrency})` : "Amount"} (maximum 1,000,000,000 per request)<input type="number" min="0.00000001" max={MAX_DEMO_AMOUNT} step="any" required value={amount} onChange={(event) => setAmount(event.target.value)} placeholder={mode === "deposit" ? `e.g. 1 ${depositCurrency}` : "e.g. 100.00"} /></label>
            {mode === "deposit" && <div className="exchange-quote"><span>{Number(amount || 0).toLocaleString(undefined, { maximumFractionDigits: 8 })} {depositCurrency}</span><Repeat2 size={16} /><strong>≈ ${liveDepositQuote > 0 ? liveDepositQuote.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : "0.00"} USD</strong></div>}
            {mode === "deposit" && <div className="rate-row"><span>{depositRate > 0 ? `1 ${depositCurrency} ≈ $${depositRate.toLocaleString(undefined, { maximumFractionDigits: 6 })} USD` : "Market data unavailable for this currency"}</span><button className="tiny-button" type="button" onClick={() => void syncLiveRates()} disabled={syncingRates}><RefreshCw size={13} className={syncingRates ? "animate-spin" : ""} />{syncingRates ? "Syncing" : "Refresh market data"}</button></div>}
            {mode === "withdraw" && <>
              <label>6 -digit withdrawal PIN<input type="password" inputMode="numeric" autoComplete="off" maxLength={6} pattern="[0-9]{6}" required value={pin} onChange={(event) => setPin(event.target.value.replace(/\D/g, "").slice(0, 6))} placeholder="Enter your personal withdrawal PIN" /></label>
            </>}
            {note && <p className={noteIsError ? "form-error" : "success-note"} role="status">{note}</p>}
            <button className="button button-primary button-wide" type="submit" disabled={validating}>{validating ? "Verifying…" : mode === "withdraw" ? "Confirm withdrawal" : "Continue to view address"}<Check size={15} /></button>
          </form> : <div className="stack-form">
            <p className="success-note">{mode === "deposit" && confirmedDepositQuote ? `Request amount: ${confirmedDepositQuote.currencyAmount.toLocaleString(undefined, { maximumFractionDigits: 8 })} ${confirmedDepositQuote.currency} · about $${(confirmedDepositQuote.currencyAmount * confirmedDepositQuote.usdPerCoin).toLocaleString(undefined, { maximumFractionDigits: 2 })} USD` : `Request amount: $${confirmedAmount.toFixed(2)} USD`}</p>
            {mode === "deposit" && confirmedDepositQuote && <div className="exchange-quote"><span>1 {confirmedDepositQuote.currency} ≈ ${confirmedDepositQuote.usdPerCoin.toLocaleString(undefined, { maximumFractionDigits: 6 })} USD</span><Repeat2 size={16} /><strong>{confirmedDepositQuote.currencyAmount.toLocaleString(undefined, { maximumFractionDigits: 8 })} {confirmedDepositQuote.currency}</strong></div>}
            {mode === "deposit" && <p className="muted" style={{ fontSize: 11 }}>This local demo conversion uses the displayed rate and does not represent an actual credit or on-chain transaction.</p>}
            {mode === "withdraw" && <>
              <p className="muted" style={{ fontSize: 11, marginBottom: 0 }}>Withdrawal address for this request</p>
              <div className="address-box">{user?.wallet || "No personal address entered yet"}</div>
            </>}
            {mode === "deposit" && <><p className="muted" style={{ fontSize: 11, marginBottom: 0 }}>{depositCurrency} Deposit address</p><div className="address-box demo">{depositAddress || "The administrator has not configured a deposit address for this currency."}</div></>}
            {mode === "deposit" && <div className="address-actions"><button className="tiny-button" type="button" disabled={!depositAddress} onClick={copyDepositAddress}><Copy size={13} style={{ verticalAlign: "-2px", marginRight: 5 }} />Copy address</button></div>}
            {mode === "deposit" && receiptUploadOpen && <div className="stack-form">
              <p className="muted" style={{ fontSize: 11, marginBottom: 0 }}>Choose a deposit receipt image. After submission, it will appear with the local record in this browser’s admin page.</p>
              {receiptImage && <div className="review-controls" style={{ alignItems: "flex-start" }}><img className="comment-image" src={receiptImage} alt="Deposit receipt preview" style={{ maxHeight: 220, objectFit: "contain" }} /><button className="tiny-button danger" type="button" onClick={() => setReceiptImage("")}>Remove image</button></div>}
              <div className="review-controls"><label className="button button-ghost file-pick"><ImagePlus size={15} />{receiptImage ? "Choose another image" : "Choose image"}<input type="file" accept="image/jpeg,image/png,image/webp" onChange={handleDepositProofChange} /></label>{proofProcessing && <span className="account-meta">Processing image…</span>}</div>
            </div>}
            {note && <p className={noteIsError ? "form-error" : "success-note"} role="status">{note}</p>}
            <button className="button button-primary button-wide" disabled={submitting || proofProcessing || (mode === "deposit" && (!depositAddress || !receiptUploadOpen || !receiptImage))} onClick={submitRequest}>{submitting ? "Submitting…" : mode === "deposit" ? "Submit image and create deposit record" : "Confirm withdrawal"}</button>
          </div>}
        </section>
      </div>}
      {note && !mode && <div className="panel-card" role="status" style={{ margin: "0 0 42px" }}><p className={noteIsError ? "form-error" : "success-note"}>{note}</p></div>}
    </div>
  </main>;
}
