import { useState, type FormEvent } from "react";
import { Link, Route, Switch, useLocation } from "wouter";
import { Menu, X, Shield, ChevronRight, LogOut, UserRound, KeyRound, CircleHelp } from "lucide-react";
import NotFound from "@/pages/NotFound";
import Home from "./pages/Home";
import AccountPage from "./pages/Account";
import AdminPage from "./pages/Admin";
import AboutPage from "./pages/About";
import { DemoProvider, useDemo, type DemoUser } from "./lib/demoStore";
import WithdrawalPinDialog from "./components/WithdrawalPinDialog";
import ErrorBoundary from "./components/ErrorBoundary";
import { ThemeProvider } from "./contexts/ThemeContext";
import { Toaster } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";

type AuthMode = "login" | "register" | "password" | "forgot" | null;

function SiteHeader({ onAuth, onWithdrawalPin }: { onAuth: (mode: AuthMode) => void; onWithdrawalPin: () => void }) {
  const { state, setState } = useDemo();
  const [open, setOpen] = useState(false);
  const user = state.users.find((entry) => entry.email === state.currentEmail);
  const signOut = () => {
    setState((old) => ({ ...old, currentEmail: null }));
    setOpen(false);
  };

  return (
    <header className="site-header">
      <Link href="/" className="brand" aria-label="极速黑客首页">
        {state.logoImage ? <img className="brand-upload" src={state.logoImage} alt="极速黑客 Logo" /> : <span className="brand-mark"><Shield size={21} strokeWidth={2.2} /><i /></span>}
        <span>{state.copy.brandName}<span className="brand-dot">.</span></span>
        <span className="brand-tag">LAB / DEMO</span>
      </Link>
      <div className="header-right">
        {user && <span className="signed-chip"><span className="online-dot" />{user.email}</span>}
        <button className="menu-trigger" aria-label={open ? "关闭菜单" : "打开菜单"} aria-expanded={open} onClick={() => setOpen(!open)}>
          {open ? <X size={19} /> : <Menu size={21} />}<span>菜单</span>
        </button>
      </div>
      {open && <>
        <button className="menu-scrim" aria-label="关闭菜单" onClick={() => setOpen(false)} />
        <nav className="menu-panel">
          <div className="menu-topline"><span>快捷导航</span><span className="mono muted">LOCAL DEMO</span></div>
          {user ? <>
            <Link href="/account" className="menu-item" onClick={() => setOpen(false)}><UserRound size={17} />个人中心 <ChevronRight size={15} /></Link>
            <button className="menu-item" onClick={() => { setOpen(false); onWithdrawalPin(); }}><KeyRound size={17} />提款密码 <ChevronRight size={15} /></button>
            <button className="menu-item" onClick={() => { setOpen(false); onAuth("password"); }}><KeyRound size={17} />修改密码 <ChevronRight size={15} /></button>
            <button className="menu-item" onClick={signOut}><LogOut size={17} />退出 <ChevronRight size={15} /></button>
          </> : <>
            <button className="menu-item" onClick={() => { setOpen(false); onAuth("login"); }}><UserRound size={17} />邮箱登录 <ChevronRight size={15} /></button>
            <button className="menu-item" onClick={() => { setOpen(false); onAuth("register"); }}><span className="menu-plus">+</span>邮箱注册 <ChevronRight size={15} /></button>
            <button className="menu-item" onClick={() => { setOpen(false); onAuth("forgot"); }}><KeyRound size={17} />忘记密码 <ChevronRight size={15} /></button>
          </>}
          <Link href="/about" className="menu-item" onClick={() => setOpen(false)}><CircleHelp size={17} />关于我们 <ChevronRight size={15} /></Link>
        </nav>
      </>}
    </header>
  );
}

function AuthDialog({ mode, onClose, onMode }: { mode: AuthMode; onClose: () => void; onMode: (mode: AuthMode) => void }) {
  const { state, setState } = useDemo();
  const [, navigate] = useLocation();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [oldPassword, setOldPassword] = useState("");
  const [error, setError] = useState("");
  if (!mode) return null;

  const submit = (event: FormEvent) => {
    event.preventDefault();
    setError("");
    const normalized = email.trim().toLowerCase();
    if (mode === "forgot") {
      if (!normalized) return setError("请先填写账号（注册邮箱）。");
      window.open(state.telegramUrl || "https://t.me/", "_blank", "noopener,noreferrer");
      setError(`已打开 Telegram 联系入口，请告知对方账号 ${normalized} 以便核验身份。`);
      return;
    }
    if (mode === "login") {
      const user = state.users.find((entry) => entry.email.toLowerCase() === normalized);
      if (!user || user.password !== password) return setError("邮箱或密码不匹配。");
      if (user.banned) return setError("此账户已被管理端禁止登录。");
      setState((old) => ({ ...old, currentEmail: user.email }));
      onClose();
      return;
    }
    if (mode === "register") {
      if (!normalized.includes("@") || password.length < 6) return setError("请输入有效邮箱，并设置至少 6 位密码。");
      if (state.users.some((entry) => entry.email.toLowerCase() === normalized)) return setError("该邮箱已存在于本地账户列表。");
      const newUser: DemoUser = { id: crypto.randomUUID(), email: normalized, name: normalized.split("@")[0], balance: 0, banned: false, password, wallet: "" };
      setState((old) => ({ ...old, users: [...old.users, newUser], currentEmail: normalized }));
      onClose();
      return;
    }
    if (!state.currentEmail) return setError("请先登录后再修改密码。");
    const currentUser = state.users.find((entry) => entry.email === state.currentEmail);
    if (!currentUser) return setError("找不到当前账户，请重新登录。");
    if (currentUser.password !== oldPassword) return setError("旧密码不正确。");
    if (password.length < 6) return setError("新密码至少需要 6 位。");
    setState((old) => ({ ...old, users: old.users.map((entry) => entry.email === currentUser.email ? { ...entry, password } : entry) }));
    setOldPassword("");
    setPassword("");
    window.alert("修改成功");
    onClose();
    navigate("/");
  };

  const title = mode === "login" ? "邮箱登录" : mode === "register" ? "创建账户" : mode === "forgot" ? "忘记密码" : "更改密码";
  return <div className="modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
    <section className="auth-modal" role="dialog" aria-modal="true" aria-labelledby="auth-heading">
      <button className="modal-close" aria-label="关闭" onClick={onClose}><X size={20} /></button>
      <span className="eyebrow"><span className="online-dot" />LOCAL ACCOUNT / DEMO</span>
      <h2 id="auth-heading">{title}</h2>
      <p className="muted">{mode === "forgot" ? "填写注册账号后打开 Telegram 联系人，请通过人工核验找回账号。" : mode === "password" ? "请先验证旧密码，再设置新登录密码。" : "只在当前浏览器保存的交互示例，请勿使用真实密码。"}</p>
      <form onSubmit={submit} className="stack-form">
        {(mode === "login" || mode === "register" || mode === "forgot") && <label>{mode === "forgot" ? "账号（注册邮箱）" : "邮箱地址"}<input type="email" required autoComplete="email" placeholder="name@example.com" value={email} onChange={(event) => setEmail(event.target.value)} /></label>}
        {mode === "password" && <label>旧登录密码<input type="password" required autoComplete="current-password" placeholder="输入当前密码" value={oldPassword} onChange={(event) => setOldPassword(event.target.value)} /></label>}
        {mode === "password" && <label>新登录密码<input type="password" required minLength={6} autoComplete="new-password" placeholder="至少 6 位" value={password} onChange={(event) => setPassword(event.target.value)} /></label>}
        {(mode === "login" || mode === "register") && <label>演示密码<input type="password" required minLength={6} autoComplete={mode === "login" ? "current-password" : "new-password"} placeholder="至少 6 位" value={password} onChange={(event) => setPassword(event.target.value)} /></label>}
        {error && <p className={error.includes("修改成功") || error.includes("已打开") ? "success-note" : "form-error"}>{error}</p>}
        <button className="button button-primary button-wide" type="submit">{mode === "login" ? "登录账户" : mode === "register" ? "创建本地账户" : mode === "forgot" ? "打开 Telegram 联系人" : "保存新密码"}<ChevronRight size={16} /></button>
      </form>
      <div className="auth-switch">
        {mode !== "login" && <button onClick={() => { setError(""); onMode("login"); }}>已有账户？登录</button>}
        {mode !== "register" && <button onClick={() => { setError(""); onMode("register"); }}>创建账户</button>}
        {mode === "login" && <button onClick={() => { setError(""); onMode("forgot"); }}>忘记密码？</button>}
      </div>
    </section>
  </div>;
}

function Footer() {
  const { state } = useDemo();
  return <footer className="site-footer"><div className="footer-brand"><span className="brand-mark small"><Shield size={16} /><i /></span><span>{state.copy.brandName}<span className="brand-dot">.</span></span></div><div className="footer-right"><span>{state.copy.footerNote}</span><Link href="/about">关于我们</Link></div></footer>;
}

function Site() {
  const [authMode, setAuthMode] = useState<AuthMode>(null);
  const [withdrawalPinOpen, setWithdrawalPinOpen] = useState(false);
  const { storageError } = useDemo();
  return <div className="app-frame">
    <SiteHeader onAuth={setAuthMode} onWithdrawalPin={() => setWithdrawalPinOpen(true)} />
    {storageError && <div className="storage-alert" role="alert">本地保存失败：{storageError}。当前更改仅暂存在内存中，刷新页面前请先移除图片或内容后重试。</div>}
    <Switch>
      <Route path="/" component={() => <Home onAuth={setAuthMode} />} />
      <Route path="/account" component={AccountPage} />
      <Route path="/admin" component={AdminPage} />
      <Route path="/about" component={AboutPage} />
      <Route path="/404" component={NotFound} />
      <Route component={NotFound} />
    </Switch>
    <Footer />
    <AuthDialog mode={authMode} onClose={() => setAuthMode(null)} onMode={setAuthMode} />
    {withdrawalPinOpen && <WithdrawalPinDialog onClose={() => setWithdrawalPinOpen(false)} />}
  </div>;
}

function App() {
  return <ErrorBoundary><ThemeProvider defaultTheme="light"><TooltipProvider><Toaster /><DemoProvider><Site /></DemoProvider></TooltipProvider></ThemeProvider></ErrorBoundary>;
}

export default App;
