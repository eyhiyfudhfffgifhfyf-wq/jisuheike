import { useEffect, useState, type FormEvent } from "react";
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
import { LANGUAGE_OPTIONS, localizedCopy, uiText, type Language } from "./lib/i18n";

type AuthMode = "login" | "register" | "password" | "forgot" | null;

function SiteHeader({ onAuth, onWithdrawalPin }: { onAuth: (mode: AuthMode) => void; onWithdrawalPin: () => void }) {
  const { state, setState } = useDemo();
  const [open, setOpen] = useState(false);
  const language = state.language ?? "en";
  const text = uiText[language];
  const user = state.users.find((entry) => entry.email === state.currentEmail);
  const changeLanguage = (nextLanguage: Language) => {
    if (nextLanguage === language) return;
    const nextCopy = state.copyByLanguage?.[nextLanguage] ?? localizedCopy(state.copy, nextLanguage);
    setState((old) => ({ ...old, language: nextLanguage, copy: nextCopy, copyByLanguage: { ...(old.copyByLanguage ?? {}), [language]: old.copy, [nextLanguage]: nextCopy } }));
  };
  const signOut = () => {
    setState((old) => ({ ...old, currentEmail: null }));
    setOpen(false);
  };

  return (
    <header className="site-header">
      <Link href="/" className="brand" aria-label="JisuheikeHome">
        {state.logoImage ? <img className="brand-upload" src={state.logoImage} alt="Jisuheike Logo" /> : <span className="brand-mark"><Shield size={21} strokeWidth={2.2} /><i /></span>}
        <span>{state.copy.brandName}<span className="brand-dot">.</span></span>
        <span className="brand-tag">LAB / DEMO</span>
      </Link>
      <div className="header-right">
        {user && <span className="signed-chip"><span className="online-dot" />{user.email}</span>}
        <button className="menu-trigger" aria-label={open ? "Close menu" : "Open menu"} aria-expanded={open} onClick={() => setOpen(!open)}>
          {open ? <X size={19} /> : <Menu size={21} />}<span>{text.menu}</span>
        </button>
      </div>
      {open && <>
        <button className="menu-scrim" aria-label="Close menu" onClick={() => setOpen(false)} />
        <nav className="menu-panel">
          <div className="menu-topline"><span>{text.quick}</span></div>
          {user ? <>
            <Link href="/account" className="menu-item" onClick={() => setOpen(false)}><UserRound size={17} />{text.account} <ChevronRight size={15} /></Link>
            <button className="menu-item" onClick={() => { setOpen(false); onWithdrawalPin(); }}><KeyRound size={17} />{text.pin} <ChevronRight size={15} /></button>
            <button className="menu-item" onClick={() => { setOpen(false); onAuth("password"); }}><KeyRound size={17} />{text.changePassword} <ChevronRight size={15} /></button>
            <button className="menu-item" onClick={signOut}><LogOut size={17} />{text.signOut} <ChevronRight size={15} /></button>
          </> : <>
            <button className="menu-item" onClick={() => { setOpen(false); onAuth("login"); }}><UserRound size={17} />{text.login} <ChevronRight size={15} /></button>
            <button className="menu-item" onClick={() => { setOpen(false); onAuth("register"); }}><span className="menu-plus">+</span>{text.signUp} <ChevronRight size={15} /></button>
            <button className="menu-item" onClick={() => { setOpen(false); onAuth("forgot"); }}><KeyRound size={17} />{text.forgot} <ChevronRight size={15} /></button>
          </>}
          <Link href="/about" className="menu-item" onClick={() => setOpen(false)}><CircleHelp size={17} />{text.about} <ChevronRight size={15} /></Link>
          <div className="language-switcher"><span>{text.language}</span><select aria-label={text.language} value={language} onChange={(event) => changeLanguage(event.target.value as Language)}>{LANGUAGE_OPTIONS.map((option) => <option key={option.code} value={option.code}>{option.nativeLabel}</option>)}</select></div>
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
      if (!normalized) return setError("Please enter your account (registered email) first.");
      window.open(state.telegramUrl || "https://t.me/", "_blank", "noopener,noreferrer");
      setError(`Telegram contact opened. Tell support your account ${normalized} for identity verification.`);
      return;
    }
    if (mode === "login") {
      const user = state.users.find((entry) => entry.email.toLowerCase() === normalized);
      if (!user || user.password !== password) return setError("Email or password does not match.");
      if (user.banned) return setError("This account has been blocked from signing in by the administrator.");
      setState((old) => ({ ...old, currentEmail: user.email }));
      onClose();
      return;
    }
    if (mode === "register") {
      if (!normalized.includes("@") || password.length < 6) return setError("Enter a valid email and a password of at least 6 characters.");
      if (state.users.some((entry) => entry.email.toLowerCase() === normalized)) return setError("That email is already registered. Please use a different email.");
      const newUser: DemoUser = { id: crypto.randomUUID(), email: normalized, name: normalized.split("@")[0], balance: 0, balances: {}, banned: false, password, wallet: "" };
      setState((old) => ({ ...old, users: [...old.users, newUser], currentEmail: normalized }));
      onClose();
      return;
    }
    if (!state.currentEmail) return setError("Please sign in before changing your password.");
    const currentUser = state.users.find((entry) => entry.email === state.currentEmail);
    if (!currentUser) return setError("Current account not found. Please sign in again.");
    if (currentUser.password !== oldPassword) return setError("Current password is incorrect.");
    if (password.length < 6) return setError("New password must be at least 6 characters.");
    setState((old) => ({ ...old, users: old.users.map((entry) => entry.email === currentUser.email ? { ...entry, password } : entry) }));
    setOldPassword("");
    setPassword("");
    window.alert("Password changed successfully");
    onClose();
    navigate("/");
  };

  const title = mode === "login" ? "Email login" : mode === "register" ? "Sign up" : mode === "forgot" ? "Forgot password" : "Change password";
  return <div className="modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
    <section className="auth-modal" role="dialog" aria-modal="true" aria-labelledby="auth-heading">
      <button className="modal-close" aria-label="Close" onClick={onClose}><X size={20} /></button>
      <span className="eyebrow"><span className="online-dot" />LOCAL ACCOUNT / DEMO</span>
      <h2 id="auth-heading">{title}</h2>
      {(mode === "forgot" || mode === "password") && <p className="muted">{mode === "forgot" ? "Enter your registered email to open Telegram support. Complete manual identity verification to recover your account." : "Verify your current password before setting a new login password."}</p>}
      <form onSubmit={submit} className="stack-form" noValidate>
        {(mode === "login" || mode === "register" || mode === "forgot") && <label>{mode === "forgot" ? "Account (registered email)" : "Email address"}<input type="email" required autoComplete="email" placeholder="name@example.com" value={email} onChange={(event) => setEmail(event.target.value)} /></label>}
        {mode === "password" && <label>Current login password<input type="password" required autoComplete="current-password" placeholder="Enter your current password" value={oldPassword} onChange={(event) => setOldPassword(event.target.value)} /></label>}
        {mode === "password" && <label>New login password<input type="password" required minLength={6} autoComplete="new-password" placeholder="At least 6 characters" value={password} onChange={(event) => setPassword(event.target.value)} /></label>}
        {(mode === "login" || mode === "register") && <label>Password<input type="password" required minLength={6} autoComplete={mode === "login" ? "current-password" : "new-password"} placeholder="At least 6 characters" value={password} onChange={(event) => setPassword(event.target.value)} /></label>}
        {error && <p className={error.startsWith("Password changed") || error.startsWith("Telegram contact opened") ? "success-note" : "form-error"}>{error}</p>}
        <button className="button button-primary button-wide" type="submit">{mode === "login" ? "Sign in" : mode === "register" ? "Sign up" : mode === "forgot" ? "Open Telegram support" : "Save new password"}<ChevronRight size={16} /></button>
      </form>
      <div className="auth-switch">
        {mode !== "login" && <button onClick={() => { setError(""); onMode("login"); }}>Already have an account? Sign in</button>}
        {mode !== "register" && <button onClick={() => { setError(""); onMode("register"); }}>Sign up</button>}
        {mode === "login" && <button onClick={() => { setError(""); onMode("forgot"); }}>Forgot password?</button>}
      </div>
    </section>
  </div>;
}

function Footer() {
  const { state } = useDemo();
  return <footer className="site-footer"><div className="footer-brand"><span className="brand-mark small"><Shield size={16} /><i /></span><span>{state.copy.brandName}<span className="brand-dot">.</span></span></div><div className="footer-right"><span>{state.copy.footerNote}</span><Link href="/about">About</Link></div></footer>;
}

function Site() {
  const [authMode, setAuthMode] = useState<AuthMode>(null);
  const [withdrawalPinOpen, setWithdrawalPinOpen] = useState(false);
  const { state, storageError } = useDemo();
  useEffect(() => {
    document.documentElement.lang = state.language ?? "en";
  }, [state.language]);
  return <div className="app-frame">
    <SiteHeader onAuth={setAuthMode} onWithdrawalPin={() => setWithdrawalPinOpen(true)} />
    {storageError && <div className="storage-alert" role="alert">Local save failed: {storageError}. Changes are only stored in memory. Remove some images or content and try again before refreshing.</div>}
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
