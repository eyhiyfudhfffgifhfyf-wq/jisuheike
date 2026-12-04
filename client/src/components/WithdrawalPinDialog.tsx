import { useRef, useState, type FormEvent } from "react";
import { KeyRound, X } from "lucide-react";
import { useLocation } from "wouter";
import { useDemo } from "../lib/demoStore";
import { createWithdrawalPinCredentials, isSixDigitPin, verifyWithdrawalPin } from "../lib/withdrawalPin";

export default function WithdrawalPinDialog({ onClose }: { onClose: () => void }) {
  const { state, commitNow } = useDemo();
  const [, navigate] = useLocation();
  const user = state.users.find((entry) => entry.email === state.currentEmail);
  const pinExists = Boolean(user?.withdrawalPinHash && user.withdrawalPinSalt);
  const [oldPin, setOldPin] = useState("");
  const [newPin, setNewPin] = useState("");
  const [confirmPin, setConfirmPin] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const lock = useRef(false);

  const savePin = async (event: FormEvent) => {
    event.preventDefault();
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    setNote("");
    try {
      if (!user) { setNote("请先登录，再设置提款密码。"); return; }
      if (!isSixDigitPin(newPin) || !isSixDigitPin(confirmPin)) { setNote("提款密码必须是 6 位数字。"); return; }
      if (newPin !== confirmPin) { setNote("两次输入的新提款密码不一致。"); return; }
      if (Boolean(user.withdrawalPinHash) !== Boolean(user.withdrawalPinSalt)) {
        setNote("当前提款密码记录不完整，请联系演示后台重设。");
        return;
      }
      if (pinExists) {
        if (!isSixDigitPin(oldPin)) { setNote("请输入当前 6 位提款密码。"); return; }
        const validOldPin = await verifyWithdrawalPin(oldPin, user);
        if (!validOldPin) { setNote("旧提款密码不正确。"); return; }
      }

      const credentials = await createWithdrawalPinCredentials(newPin);
      let failure = "";
      const saved = commitNow((old) => {
        const latestUser = old.users.find((entry) => entry.email === user.email);
        if (old.currentEmail !== user.email || !latestUser) {
          failure = "登录状态已变化，请重新登录后再设置提款密码。";
          return null;
        }
        if (latestUser.withdrawalPinHash !== user.withdrawalPinHash || latestUser.withdrawalPinSalt !== user.withdrawalPinSalt) {
          failure = "提款密码已在其他操作中变更，请关闭窗口后重试。";
          return null;
        }
        return { ...old, users: old.users.map((entry) => entry.email === user.email ? { ...entry, ...credentials } : entry) };
      });
      if (!saved) { setNote(failure || "保存失败：浏览器未能保存提款密码，请检查浏览器存储空间后重试。"); return; }
      setOldPin(""); setNewPin(""); setConfirmPin("");
      if (!pinExists) {
        setNote("设置成功，正在返回页面。");
        window.setTimeout(onClose, 700);
      } else {
        window.alert("修改成功");
        onClose();
        navigate("/");
      }
    } catch {
      setNote("当前浏览器无法安全处理 PIN，请使用支持 Web Crypto 的安全上下文打开预览。");
    } finally {
      lock.current = false;
      setBusy(false);
    }
  };

  const noteIsError = note && !note.startsWith("修改成功") && !note.startsWith("设置成功");
  return <div className="modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
    <section className="auth-modal" role="dialog" aria-modal="true" aria-labelledby="withdrawal-pin-heading">
      <button className="modal-close" aria-label="关闭提款密码窗口" onClick={onClose}><X size={20} /></button>
      <span className="eyebrow"><KeyRound size={14} />LOCAL WITHDRAWAL PIN</span>
      <h2 id="withdrawal-pin-heading">{pinExists ? "修改提款密码" : "设置提款密码"}</h2>
      {!user ? <p className="form-error">请先登录账户。</p> : <form className="stack-form" onSubmit={savePin}>
        {pinExists && <label>旧提款密码<input type="password" inputMode="numeric" autoComplete="off" maxLength={6} pattern="[0-9]{6}" required value={oldPin} onChange={(event) => setOldPin(event.target.value.replace(/\D/g, "").slice(0, 6))} placeholder="6 位数字" /></label>}
        <label>新提款密码<input type="password" inputMode="numeric" autoComplete="new-password" maxLength={6} pattern="[0-9]{6}" required value={newPin} onChange={(event) => setNewPin(event.target.value.replace(/\D/g, "").slice(0, 6))} placeholder="6 位数字" /></label>
        <label>再次输入新提款密码<input type="password" inputMode="numeric" autoComplete="new-password" maxLength={6} pattern="[0-9]{6}" required value={confirmPin} onChange={(event) => setConfirmPin(event.target.value.replace(/\D/g, "").slice(0, 6))} placeholder="重复输入 6 位数字" /></label>
        {note && <p className={noteIsError ? "form-error" : "success-note"} role="status">{note}</p>}
        <button className="button button-primary button-wide" type="submit" disabled={busy}>{busy ? "保存中…" : pinExists ? "验证旧密码并保存新密码" : "设置提款密码"}</button>
      </form>}
    </section>
  </div>;
}
