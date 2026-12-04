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
  if (record.status === "approved") return "已通过";
  if (record.status === "rejected") return "已驳回";
  if (record.status === "cancelled") return "已取消";
  if (record.type === "deposit") return "待处理";
  return "已提交";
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
    if (!Number.isFinite(amountValue) || amountValue <= 0) { setNote("请输入有效的兑换数量。"); return; }
    if (amountValue > availableToken + 1e-9) { setNote(`${exchangeFrom} 余额不足。当前可用：${availableToken.toFixed(8)} ${exchangeFrom}。`); return; }
    const quote = amountValue * exchangeRate / usdtRate;
    if (!Number.isFinite(quote) || quote <= 0) { setNote("当前汇率暂不可用，请刷新行情后再试。"); return; }
    if (!window.confirm(`确认兑换 ${amountValue.toLocaleString(undefined, { maximumFractionDigits: 8 })} ${exchangeFrom} 为约 ${quote.toLocaleString(undefined, { maximumFractionDigits: 8 })} USDT？`)) return;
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
    if (!saved) { setNote("兑换失败，请刷新后重试。"); return; }
    toast.success(`兑换成功：${quote.toFixed(8)} USDT`);
    closeFlow();
  };

  const saveWallet = (event: FormEvent) => {
    event.preventDefault();
    if (!user) return;
    let failure = "";
    const saved = commitNow((old) => {
      const latestUser = old.users.find((entry) => entry.email === user.email);
      if (old.currentEmail !== user.email || !latestUser || latestUser.banned) {
        failure = "账户状态已变化，请重新登录后再保存提取地址。";
        return null;
      }
      return { ...old, users: old.users.map((entry) => entry.email === user.email ? { ...entry, wallet: wallet.trim() } : entry) };
    });
    if (saved) { setWallet(wallet.trim()); setNote(""); toast.success("地址保存成功"); }
    else setNote(failure || "保存失败：浏览器未能保存提取地址，请检查本地存储空间后重试。");
  };

  const copyDepositAddress = async () => {
    try {
      await navigator.clipboard.writeText(depositAddress);
      setNote("");
      setReceiptUploadOpen(true);
      toast.success("已复制");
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
      if (copied) { setNote(""); setReceiptUploadOpen(true); toast.success("已复制"); }
      else setNote("无法访问剪贴板，请手动选择并复制地址。");
    }
  };

  const handleDepositProofChange = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.currentTarget.files?.[0];
    event.currentTarget.value = "";
    if (!file) return;
    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) { setNote("请选择 JPG、PNG 或 WebP 图片。"); return; }
    setProofProcessing(true);
    setNote("");
    try {
      const dataUrl = await readImageDataUrl(file, 240_000);
      setReceiptImage(dataUrl);
    } catch (error) {
      setReceiptImage("");
      setNote(error instanceof Error ? error.message : "无法处理这张图片，请换一张图片重试。");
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
      if (!Number.isFinite(rawValue) || rawValue <= 0 || rawValue > MAX_DEMO_AMOUNT || !Number.isFinite(value) || value <= 0) { setNote(`请输入大于 0 且不超过 ${MAX_DEMO_AMOUNT.toLocaleString()} 的有效金额。`); return; }
      if (!mode || mode === "exchange" || !user) return;
      if (mode === "deposit") {
        if (depositRate <= 0) { setNote("当前币种汇率暂不可用，请刷新行情后再试。"); return; }
        setConfirmedDepositQuote({ currency: depositCurrency, currencyAmount: value, usdPerCoin: depositRate });
      }
      if (mode === "withdraw") {
        if (!user.wallet.trim()) { setNote("请先保存个人提取地址。"); return; }
        if (!user.withdrawalPinHash || !user.withdrawalPinSalt) { setNote("尚未设置提款密码。请关闭此窗口，在右上角菜单中打开“提款密码”完成设置。"); return; }
        if (!isSixDigitPin(pin)) { setNote("请输入 6 位数字提款密码。"); return; }
        if (!await verifyWithdrawalPin(pin, user)) { setPin(""); setNote("提款密码不正确，请重试。"); return; }
        if (value > availableBalance) { setNote(`可用余额不足。当前可用余额：${availableBalance.toFixed(2)}；待审核冻结金额：${pendingWithdrawalTotal.toFixed(2)}。`); return; }
        setVerifiedPin({ hash: user.withdrawalPinHash, salt: user.withdrawalPinSalt });
        setPin("");
      } else {
        setVerifiedPin(null);
      }
      setConfirmedAmount(value);
    } catch {
      setNote("当前浏览器无法校验提款密码，请使用支持 Web Crypto 的安全上下文打开预览。");
    } finally {
      flowLock.current = false;
      setValidating(false);
    }
  };

  const submitRequest = () => {
    if (submitLock.current || confirmedAmount === null || !mode || mode === "exchange" || !user) return;
    if (mode === "deposit" && (!depositAddress || !confirmedDepositQuote || !receiptUploadOpen || !receiptImage || proofProcessing)) { setNote("请先选择已配置的币种地址、复制地址并提交充值凭证图片。"); return; }
    submitLock.current = true;
    setSubmitting(true);
    let validationError = "";
    const requestMode = mode;
    const saved = commitNow((old) => {
      const latestUser = old.users.find((entry) => entry.email === user.email);
      if (old.currentEmail !== user.email || !latestUser || latestUser.banned) {
        validationError = "账户状态已变化，请重新登录后再提交。";
        return null;
      }
      if (requestMode === "withdraw") {
        if (!latestUser.wallet.trim()) {
          validationError = "请先保存个人提取地址。";
          return null;
        }
        if (!verifiedPin || latestUser.withdrawalPinHash !== verifiedPin.hash || latestUser.withdrawalPinSalt !== verifiedPin.salt) {
          validationError = "提款密码已变化或验证失效，请重新输入提款密码。";
          return null;
        }
        const frozen = old.transactions
          .filter((record) => record.email === latestUser.email && record.type === "withdraw" && record.status === "pending")
          .reduce((sum, record) => sum + record.amount, 0);
        if (!Number.isFinite(latestUser.balance) || !Number.isFinite(frozen) || frozen < 0) {
          validationError = "账户余额或冻结金额异常，提款申请未提交。";
          return null;
        }
        const latestAvailable = Math.max(0, latestUser.balance - frozen);
        if (confirmedAmount > latestAvailable) {
          validationError = `可用余额已变化，提款提交失败。当前可用余额：${latestAvailable.toFixed(2)}；待审核冻结金额：${frozen.toFixed(2)}。`;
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
      setNote(validationError || "提交失败：浏览器未能保存申请，请检查本地存储空间后重试。");
      return;
    }
    setNote(requestMode === "withdraw" ? "已提交成功，请耐心等待，请勿重复提交。谢谢" : "");
    setMode(null);
    setAmount("");
    setPin("");
    setVerifiedPin(null);
    setConfirmedAmount(null);
    setSubmitting(false);
  };

  const noteIsError = note.includes("失败") || note.includes("不足") || note.includes("不正确") || note.includes("异常") || note.includes("变化") || note.startsWith("请") || note.startsWith("尚未") || note.startsWith("无法") || note.startsWith("当前浏览器");

  return <main>
    <div className="page-wrap">
      <div className="page-heading account-page-heading">
        <div><span className="eyebrow">USER CENTER / 01</span><h1>个人中心</h1></div>
        <Link className="button button-ghost" href="/"><ArrowLeft size={14} />返回首页</Link>
      </div>
      {!user ? <section className="panel-card" style={{ marginBottom: 50 }}><div className="card-title"><h2>尚未登录</h2><span>LOCAL ONLY</span></div><p className="muted" style={{ fontSize: 12 }}>请先通过顶部菜单登录或注册，然后查看个人中心。</p><Link href="/" className="button button-primary">返回首页登录</Link></section> : user.banned ? <section className="panel-card" style={{ marginBottom: 50 }}><div className="demo-warning"><ShieldAlert size={18} />该账户已被管理员设置为禁止登录状态。</div></section> : <>
        <div className="account-layout">
          <div className="account-info">
            <section className="balance-card">
              <div className="card-title"><h2>个人账户余额</h2></div>
              <div className="balance-value">${availableBalance.toFixed(2)}</div>
              <div className="balance-caption">可用余额</div>
              {balanceItems.length > 0 && <div className="token-balances">{balanceItems.map((item) => <div className="token-balance-row" key={item.symbol}><span className="token-icon">{TOKEN_LOGOS[item.symbol] ? <img className="token-logo" src={TOKEN_LOGOS[item.symbol]} alt={`${item.symbol} logo`} /> : TOKEN_ICONS[item.symbol] ?? item.symbol.slice(0, 1)}</span><span className="token-balance-main"><strong>{item.symbol}</strong><span>{item.amount.toLocaleString(undefined, { maximumFractionDigits: 8 })} {item.symbol}</span></span><span className="token-balance-price">${item.rate.toLocaleString(undefined, { maximumFractionDigits: 6 })}<small>≈ ${item.usdValue.toLocaleString(undefined, { maximumFractionDigits: 2 })}</small></span></div>)}</div>}
              {pendingWithdrawalTotal > 0 && <p className="muted" style={{ fontSize: 11, margin: "10px 0 0" }}>提款待审核冻结：{pendingWithdrawalTotal.toFixed(2)}</p>}
              <div className="balance-actions">
                <button className="button button-primary" onClick={() => openFlow("deposit")}><ArrowDownToLine size={15} />充值</button>
                <button className="button" onClick={() => openFlow("withdraw")}><ArrowUpFromLine size={15} />提款</button>
                <button className="button" onClick={openExchange}><Repeat2 size={15} />兑换</button>
              </div>
            </section>
          </div>

          <div className="account-info">
            <section className="panel-card">
              <div className="card-title"><h2>我的提取地址</h2></div>
              <form className="wallet-form" onSubmit={saveWallet}>
                <label>USDT TRC-20 地址<input className="field" value={wallet} onChange={(event) => setWallet(event.target.value)} placeholder="输入地址，不要使用真实密钥" /></label>
                <button className="button button-primary" type="submit"><Check size={15} />保存地址</button>
              </form>
            </section>
            <section className="panel-card">
              <div className="card-title"><h2>账户信息</h2></div>
              <div className="info-row"><span>邮箱</span><span>{user.email}</span></div>
              <div className="info-row"><span>账户状态</span><span>{user.banned ? "已禁止登录" : "正常"}</span></div>
              <div className="info-row"><span>提款密码</span><span>{user.withdrawalPinHash && user.withdrawalPinSalt ? "已设置" : "未设置"}</span></div>
              <div className="info-row"><span>存储方式</span><span>当前浏览器 localStorage</span></div>
              <div className="info-row"><span>跨设备同步</span><span>不支持</span></div>
            </section>
          </div>
        </div>

        <section className="section" style={{ paddingTop: 15 }}>
          <div className="section-head"><div><span className="eyebrow">MY TRANSACTIONS</span><h2>我的充值 / 提款记录</h2></div></div>
          {myTransactions.length === 0 ? <div className="empty-note">还没有充值或提款申请。</div> : <div className="comment-list">{myTransactions.map((record) => <article className="comment-review" key={record.id}>
            <div className="comment-top"><span className="comment-name">{record.type === "deposit" ? `充值${record.currency ? ` · ${record.currency}` : ""}` : "提款"} · ${record.amount.toFixed(2)} USD</span><span className={record.type === "withdraw" && (record.status === "rejected" || record.status === "cancelled") ? "demo-tag" : "status-tag"}>{transactionStatus(record)}</span></div>
            <div className="account-meta">{formatNewYorkDateTime(record.createdAt)}</div>
            {record.status === "rejected" && record.rejectionReason && <p className="form-error">驳回理由：{record.rejectionReason}</p>}
            {record.type === "withdraw" && record.status === "cancelled" && record.cancellationReason && <p className="muted">后台取消说明：{record.cancellationReason}</p>}
          </article>)}</div>}
        </section>

        {myPendingComments.length > 0 && <section className="section" style={{ paddingTop: 20 }}><div className="section-head"><div><span className="eyebrow">MY SUBMISSIONS</span><h2>我的待审核评论</h2></div><p>审核通过后才会显示在公开评论区。</p></div><div className="comment-list">{myPendingComments.map((comment) => <article className="comment" key={comment.id}><div className="comment-top"><span className="comment-name">我的评论</span><span className="status-tag">等待审核</span></div>{comment.body && <div className="comment-body">{comment.body}</div>}{comment.image && <img className="comment-image" src={comment.image} alt="我提交的评论图片" />}</article>)}</div></section>}
      </>}

        {mode && <div className="modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) closeFlow(); }}>
        <section className="auth-modal" role="dialog" aria-modal="true" aria-labelledby="transaction-heading">
          <button className="modal-close" aria-label="关闭" onClick={closeFlow}>×</button>
          <span className="eyebrow"><Wallet size={14} />ACCOUNT REQUEST</span>
          <h2 id="transaction-heading">{mode === "deposit" ? "充值" : mode === "withdraw" ? "提款" : "货币兑换"}</h2>
          {mode === "exchange" ? <div className="stack-form">
            <label>兑换币种<select className="field" value={exchangeFrom} onChange={(event) => setExchangeFrom(event.target.value)}>{state.currencies.filter((currency) => currency.symbol !== "USDT").map((currency) => <option key={currency.symbol} value={currency.symbol}>{currency.symbol}</option>)}</select></label>
            <label>兑换数量<input className="field" type="number" min="0" step="any" value={exchangeAmount} onChange={(event) => setExchangeAmount(event.target.value)} placeholder={`输入 ${exchangeFrom} 数量`} /></label>
            <p className="muted" style={{ fontSize: 11, margin: 0 }}>当前余额：{tokenAmount(user, exchangeFrom).toLocaleString(undefined, { maximumFractionDigits: 8 })} {exchangeFrom}</p>
            <div className="exchange-quote"><span>{exchangeAmount || "0"} {exchangeFrom}</span><Repeat2 size={16} /><strong>{exchangeQuote.toFixed(2)} USDT</strong></div>
            <div className="rate-row">
              <span>1 {exchangeFrom} ≈ ${exchangeRate.toLocaleString(undefined, { maximumFractionDigits: 2 })}</span>
              <button className="tiny-button" type="button" onClick={() => void syncLiveRates()} disabled={syncingRates}><RefreshCw size={13} className={syncingRates ? "animate-spin" : ""} />{syncingRates ? "同步中" : "刷新汇率"}</button>
            </div>
            <p className="muted" style={{ fontSize: 11 }}>兑换报价以美元计价，目标币种为 USDT。</p>
            {note && <p className="form-error" role="status">{note}</p>}
            <button className="button button-primary button-wide" type="button" onClick={confirmExchange}>确认兑换<Check size={15} /></button>
          </div> : confirmedAmount === null ? <form className="stack-form" onSubmit={requestFlow}>
            {mode === "deposit" && <label>充值币种<select className="field" value={depositCurrency} onChange={(event) => { setDepositCurrency(event.target.value); setConfirmedDepositQuote(null); }}>{state.currencies.map((currency) => <option key={currency.symbol} value={currency.symbol}>{currency.symbol}</option>)}</select></label>}
            <label>{mode === "deposit" ? `充值数量（${depositCurrency}）` : "金额"}（单笔不超过 1,000,000,000）<input type="number" min="0.00000001" max={MAX_DEMO_AMOUNT} step="any" required value={amount} onChange={(event) => setAmount(event.target.value)} placeholder={mode === "deposit" ? `例如 1 ${depositCurrency}` : "例如 100.00"} /></label>
            {mode === "deposit" && <div className="exchange-quote"><span>{Number(amount || 0).toLocaleString(undefined, { maximumFractionDigits: 8 })} {depositCurrency}</span><Repeat2 size={16} /><strong>≈ ${liveDepositQuote > 0 ? liveDepositQuote.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : "0.00"} USD</strong></div>}
            {mode === "deposit" && <div className="rate-row"><span>{depositRate > 0 ? `1 ${depositCurrency} ≈ $${depositRate.toLocaleString(undefined, { maximumFractionDigits: 6 })} USD` : "该币种行情暂不可用"}</span><button className="tiny-button" type="button" onClick={() => void syncLiveRates()} disabled={syncingRates}><RefreshCw size={13} className={syncingRates ? "animate-spin" : ""} />{syncingRates ? "同步中" : "刷新行情"}</button></div>}
            {mode === "withdraw" && <>
              <label>6 位数字提款密码<input type="password" inputMode="numeric" autoComplete="off" maxLength={6} pattern="[0-9]{6}" required value={pin} onChange={(event) => setPin(event.target.value.replace(/\D/g, "").slice(0, 6))} placeholder="输入个人提款密码" /></label>
            </>}
            {note && <p className={noteIsError ? "form-error" : "success-note"} role="status">{note}</p>}
            <button className="button button-primary button-wide" type="submit" disabled={validating}>{validating ? "校验中…" : mode === "withdraw" ? "确认提现" : "继续查看地址"}<Check size={15} /></button>
          </form> : <div className="stack-form">
            <p className="success-note">{mode === "deposit" && confirmedDepositQuote ? `申请数量：${confirmedDepositQuote.currencyAmount.toLocaleString(undefined, { maximumFractionDigits: 8 })} ${confirmedDepositQuote.currency} · 约 $${(confirmedDepositQuote.currencyAmount * confirmedDepositQuote.usdPerCoin).toLocaleString(undefined, { maximumFractionDigits: 2 })} USD` : `申请金额：$${confirmedAmount.toFixed(2)} USD`}</p>
            {mode === "deposit" && confirmedDepositQuote && <div className="exchange-quote"><span>1 {confirmedDepositQuote.currency} ≈ ${confirmedDepositQuote.usdPerCoin.toLocaleString(undefined, { maximumFractionDigits: 6 })} USD</span><Repeat2 size={16} /><strong>{confirmedDepositQuote.currencyAmount.toLocaleString(undefined, { maximumFractionDigits: 8 })} {confirmedDepositQuote.currency}</strong></div>}
            {mode === "deposit" && <p className="muted" style={{ fontSize: 11 }}>以上为按当前展示汇率计算的本地演示折算数量，不代表实际到账或链上交易。</p>}
            {mode === "withdraw" && <>
              <p className="muted" style={{ fontSize: 11, marginBottom: 0 }}>本次提款地址</p>
              <div className="address-box">{user?.wallet || "尚未填写个人地址"}</div>
            </>}
            {mode === "deposit" && <><p className="muted" style={{ fontSize: 11, marginBottom: 0 }}>{depositCurrency} 充值地址</p><div className="address-box demo">{depositAddress || "管理员尚未配置此币种的充值地址"}</div></>}
            {mode === "deposit" && <div className="address-actions"><button className="tiny-button" type="button" disabled={!depositAddress} onClick={copyDepositAddress}><Copy size={13} style={{ verticalAlign: "-2px", marginRight: 5 }} />复制地址</button></div>}
            {mode === "deposit" && receiptUploadOpen && <div className="stack-form">
              <p className="muted" style={{ fontSize: 11, marginBottom: 0 }}>选择充值凭证图片。提交后会随本地记录显示在当前浏览器的管理页。</p>
              {receiptImage && <div className="review-controls" style={{ alignItems: "flex-start" }}><img className="comment-image" src={receiptImage} alt="充值凭证预览" style={{ maxHeight: 220, objectFit: "contain" }} /><button className="tiny-button danger" type="button" onClick={() => setReceiptImage("")}>移除图片</button></div>}
              <div className="review-controls"><label className="button button-ghost file-pick"><ImagePlus size={15} />{receiptImage ? "重新选择图片" : "选择图片"}<input type="file" accept="image/jpeg,image/png,image/webp" onChange={handleDepositProofChange} /></label>{proofProcessing && <span className="account-meta">图片处理中…</span>}</div>
            </div>}
            {note && <p className={noteIsError ? "form-error" : "success-note"} role="status">{note}</p>}
            <button className="button button-primary button-wide" disabled={submitting || proofProcessing || (mode === "deposit" && (!depositAddress || !receiptUploadOpen || !receiptImage))} onClick={submitRequest}>{submitting ? "提交中…" : mode === "deposit" ? "提交图片并创建充值记录" : "确认提现"}</button>
          </div>}
        </section>
      </div>}
      {note && !mode && <div className="panel-card" role="status" style={{ margin: "0 0 42px" }}><p className={noteIsError ? "form-error" : "success-note"}>{note}</p></div>}
    </div>
  </main>;
}
