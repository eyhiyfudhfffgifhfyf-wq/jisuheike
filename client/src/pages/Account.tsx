import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { Link } from "wouter";
import { ArrowDownToLine, ArrowLeft, ArrowUpFromLine, Check, Copy, RefreshCw, Repeat2, ShieldAlert, Wallet } from "lucide-react";
import { DEMO_DEPOSIT_ADDRESS, useDemo, type TransactionRecord } from "../lib/demoStore";
import { isSixDigitPin, verifyWithdrawalPin } from "../lib/withdrawalPin";
import { formatNewYorkDateTime } from "../lib/dateTime";

const MAX_DEMO_AMOUNT = 1_000_000_000;

function transactionStatus(record: TransactionRecord): string {
  if (record.type === "deposit") {
    if (record.status === "approved") return "已完成支付";
    if (record.status === "pending") return "已提交 · 等待后台审核";
    if (record.status === "rejected") return "充值申请已驳回";
    if (record.status === "cancelled") return "充值申请已取消";
    return "充值申请已提交";
  }
  if (record.status === "approved") return "提款已通过 · 余额已扣除";
  if (record.status === "pending") return "提款待审核 · 金额冻结";
  if (record.status === "rejected") return "提款已驳回 · 冻结金额已退回";
  if (record.status === "cancelled") return "提款申请已取消";
  return "提款申请已提交";
}

export default function AccountPage() {
  const { state, setState, commitNow } = useDemo();
  const user = state.users.find((entry) => entry.email === state.currentEmail);
  const [mode, setMode] = useState<"deposit" | "withdraw" | "exchange" | null>(null);
  const [exchangeFrom, setExchangeFrom] = useState<"BTC" | "ETH" | "SOL" | "USDT">("ETH");
  const [exchangeAmount, setExchangeAmount] = useState("");
  const [syncingRates, setSyncingRates] = useState(false);
  const [amount, setAmount] = useState("");
  const [confirmedAmount, setConfirmedAmount] = useState<number | null>(null);
  const [wallet, setWallet] = useState(user?.wallet ?? "");
  const [pin, setPin] = useState("");
  const [verifiedPin, setVerifiedPin] = useState<{ hash: string; salt: string } | null>(null);
  const [note, setNote] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [validating, setValidating] = useState(false);
  const submitLock = useRef(false);
  const flowLock = useRef(false);
  const pendingWithdrawalTotal = useMemo(() => user ? state.transactions.filter((record) => record.email === user.email && record.type === "withdraw" && record.status === "pending").reduce((sum, record) => sum + record.amount, 0) : 0, [state.transactions, user]);
  const availableBalance = user ? Math.max(0, user.balance - pendingWithdrawalTotal) : 0;
  const myPendingComments = useMemo(() => user ? state.comments.filter((comment) => comment.email === user.email && !comment.approved && !comment.generated) : [], [state.comments, user]);
  const myTransactions = useMemo(() => user ? state.transactions.filter((record) => record.email === user.email).slice().sort((a, b) => b.createdAt.localeCompare(a.createdAt)) : [], [state.transactions, user]);
  const depositAddress = state.depositAddress || DEMO_DEPOSIT_ADDRESS;
  const exchangeRate = state.exchangeRates[exchangeFrom];
  const exchangeQuote = Number(exchangeAmount) > 0 ? Number(exchangeAmount) * exchangeRate / state.exchangeRates.USDT : 0;

  const syncLiveRates = async () => {
    if (state.exchangeRates.manual) return;
    setSyncingRates(true);
    try {
      const response = await fetch("https://api.coingecko.com/api/v3/simple/price?ids=bitcoin,ethereum,solana,tether&vs_currencies=usd");
      if (!response.ok) throw new Error("rate request failed");
      const data = await response.json() as { bitcoin?: { usd?: number }; ethereum?: { usd?: number }; solana?: { usd?: number }; tether?: { usd?: number } };
      const next = { BTC: data.bitcoin?.usd, ETH: data.ethereum?.usd, SOL: data.solana?.usd, USDT: data.tether?.usd };
      if (Object.values(next).every((value) => Number.isFinite(value) && Number(value) > 0)) {
        setState((old) => ({ ...old, exchangeRates: { ...old.exchangeRates, BTC: Number(next.BTC), ETH: Number(next.ETH), SOL: Number(next.SOL), USDT: Number(next.USDT), updatedAt: new Date().toISOString(), source: "live" } }));
      }
    } catch { /* keep the last configured rate */ }
    finally { setSyncingRates(false); }
  };

  useEffect(() => {
    void syncLiveRates();
    const timer = window.setInterval(() => { void syncLiveRates(); }, 300000);
    return () => window.clearInterval(timer);
  }, [state.exchangeRates.manual]);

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
    setNote("");
  };

  const openExchange = () => { setMode("exchange"); setExchangeAmount(""); setNote(""); };

  const closeFlow = () => {
    submitLock.current = false;
    flowLock.current = false;
    setSubmitting(false);
    setValidating(false);
    setMode(null);
    setConfirmedAmount(null);
    setPin("");
    setVerifiedPin(null);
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
    if (saved) { setWallet(wallet.trim()); setNote("提取地址保存成功。此地址只保存在当前浏览器，不会触发任何转账。"); }
    else setNote(failure || "保存失败：浏览器未能保存提取地址，请检查本地存储空间后重试。");
  };

  const copyDepositAddress = async () => {
    try {
      await navigator.clipboard.writeText(depositAddress);
      setNote("充值地址已复制。该地址仅用于页面预览，请勿实际转账。");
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
      setNote(copied ? "充值地址已复制。该地址仅用于页面预览，请勿实际转账。" : "无法访问剪贴板，请手动选择并复制地址。");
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
        amount: confirmedAmount,
        address: requestMode === "withdraw" ? latestUser.wallet : old.depositAddress || DEMO_DEPOSIT_ADDRESS,
        createdAt: new Date().toISOString(),
        status: "pending",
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
    <div className="demo-strip">ACCOUNT / LOCAL PREVIEW</div>
    <div className="page-wrap">
      <div className="page-heading">
        <div><span className="eyebrow">USER CENTER / 01</span><h1>个人中心</h1></div>
        <Link className="button button-ghost" href="/"><ArrowLeft size={14} />返回首页</Link>
      </div>
      {!user ? <section className="panel-card" style={{ marginBottom: 50 }}><div className="card-title"><h2>尚未登录</h2><span>LOCAL ONLY</span></div><p className="muted" style={{ fontSize: 12 }}>请先通过顶部菜单登录或注册，然后查看个人中心。</p><Link href="/" className="button button-primary">返回首页登录</Link></section> : user.banned ? <section className="panel-card" style={{ marginBottom: 50 }}><div className="demo-warning"><ShieldAlert size={18} />该账户已被管理员设置为禁止登录状态。</div></section> : <>
        <div className="account-layout">
          <div className="account-info">
            <section className="balance-card">
              <div className="card-title"><h2>个人账户余额</h2><span>LOCAL DATA</span></div>
              <div className="balance-value">${availableBalance.toFixed(2)}</div>
              <div className="balance-caption">可用余额</div>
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
              <div className="card-title"><h2>我的提取地址</h2><span>TRC-20 / LOCAL</span></div>
              <form className="wallet-form" onSubmit={saveWallet}>
                <label>USDT TRC-20 地址<input className="field" value={wallet} onChange={(event) => setWallet(event.target.value)} placeholder="输入地址，不要使用真实密钥" /></label>
                <button className="button button-primary" type="submit"><Check size={15} />保存地址</button>
              </form>
            </section>
            <section className="panel-card">
              <div className="card-title"><h2>账户信息</h2><span>LOCAL PROFILE</span></div>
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
            <div className="comment-top"><span className="comment-name">{record.type === "deposit" ? "充值" : "提款"} · {record.amount.toFixed(2)}</span><span className={record.status === "rejected" || record.status === "cancelled" ? "demo-tag" : "status-tag"}>{transactionStatus(record)}</span></div>
            <div className="account-meta">{formatNewYorkDateTime(record.createdAt)}</div>
            {record.status === "rejected" && record.rejectionReason && <p className="form-error">后台说明：{record.rejectionReason}</p>}
            {record.status === "cancelled" && record.cancellationReason && <p className="muted">后台取消说明：{record.cancellationReason}</p>}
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
            <label>兑换币种<select className="field" value={exchangeFrom} onChange={(event) => setExchangeFrom(event.target.value as typeof exchangeFrom)}><option value="ETH">ETH</option><option value="SOL">SOL</option><option value="BTC">BTC</option><option value="USDT">USDT</option></select></label>
            <label>兑换数量<input className="field" type="number" min="0" step="any" value={exchangeAmount} onChange={(event) => setExchangeAmount(event.target.value)} placeholder={`输入 ${exchangeFrom} 数量`} /></label>
            <div className="exchange-quote"><span>{exchangeAmount || "0"} {exchangeFrom}</span><Repeat2 size={16} /><strong>{exchangeQuote.toFixed(2)} USDT</strong></div>
            <div className="rate-row"><span>1 {exchangeFrom} ≈ ${exchangeRate.toLocaleString(undefined, { maximumFractionDigits: 2 })}</span><button className="tiny-button" type="button" onClick={() => void syncLiveRates()} disabled={syncingRates || state.exchangeRates.manual}><RefreshCw size={13} className={syncingRates ? "animate-spin" : ""} />{state.exchangeRates.manual ? "后台固定" : syncingRates ? "同步中" : "刷新汇率"}</button></div>
            <p className="muted" style={{ fontSize: 11 }}>兑换报价以美元计价，目标币种为 USDT。</p>
          </div> : confirmedAmount === null ? <form className="stack-form" onSubmit={requestFlow}>
            <label>金额（单笔不超过 1,000,000,000）<input type="number" min="0.01" max={MAX_DEMO_AMOUNT} step="0.01" required value={amount} onChange={(event) => setAmount(event.target.value)} placeholder="例如 10.00" /></label>
            {mode === "withdraw" && <>
              <label>6 位数字提款密码<input type="password" inputMode="numeric" autoComplete="off" maxLength={6} pattern="[0-9]{6}" required value={pin} onChange={(event) => setPin(event.target.value.replace(/\D/g, "").slice(0, 6))} placeholder="输入个人提款密码" /></label>
            </>}
            {note && <p className={noteIsError ? "form-error" : "success-note"} role="status">{note}</p>}
            <button className="button button-primary button-wide" type="submit" disabled={validating}>{validating ? "校验中…" : mode === "withdraw" ? "确认提现" : "继续查看地址"}<Check size={15} /></button>
          </form> : <div className="stack-form">
            <p className="success-note">申请金额：{confirmedAmount.toFixed(2)}</p>
            {mode === "withdraw" && <>
              <p className="muted" style={{ fontSize: 11, marginBottom: 0 }}>本次提款地址</p>
              <div className="address-box">{user?.wallet || "尚未填写个人地址"}</div>
            </>}
            {mode === "deposit" && <><p className="muted" style={{ fontSize: 11, marginBottom: 0 }}>充值地址</p><div className="address-box demo">{depositAddress}</div></>}
            {mode === "deposit" && <div className="address-actions"><button className="tiny-button" type="button" onClick={copyDepositAddress}><Copy size={13} style={{ verticalAlign: "-2px", marginRight: 5 }} />复制地址</button></div>}
            {note && <p className={noteIsError ? "form-error" : "success-note"} role="status">{note}</p>}
            <button className="button button-primary button-wide" disabled={submitting} onClick={submitRequest}>{submitting ? "提交中…" : mode === "deposit" ? "我已完成转账，提交审核" : "确认提现"}</button>
          </div>}
        </section>
      </div>}
      {note && !mode && <div className="panel-card" role="status" style={{ margin: "0 0 42px" }}><p className={noteIsError ? "form-error" : "success-note"}>{note}</p></div>}
    </div>
  </main>;
}
