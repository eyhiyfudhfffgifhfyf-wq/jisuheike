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
      if (!user) { setNote("Please sign in before setting a withdrawal PIN."); return; }
      if (!isSixDigitPin(newPin) || !isSixDigitPin(confirmPin)) { setNote("Withdrawal PIN must be 6 digits."); return; }
      if (newPin !== confirmPin) { setNote("The new withdrawal PIN entries do not match."); return; }
      if (Boolean(user.withdrawalPinHash) !== Boolean(user.withdrawalPinSalt)) {
        setNote("The current withdrawal PIN record is incomplete. Reset it from the demo admin console.");
        return;
      }
      if (pinExists) {
        if (!isSixDigitPin(oldPin)) { setNote("Enter the current 6-digit withdrawal PIN."); return; }
        const validOldPin = await verifyWithdrawalPin(oldPin, user);
        if (!validOldPin) { setNote("Current withdrawal PIN is incorrect."); return; }
      }

      const credentials = await createWithdrawalPinCredentials(newPin);
      let failure = "";
      const saved = commitNow((old) => {
        const latestUser = old.users.find((entry) => entry.email === user.email);
        if (old.currentEmail !== user.email || !latestUser) {
          failure = "Your sign-in state changed. Sign in again before setting a withdrawal PIN.";
          return null;
        }
        if (latestUser.withdrawalPinHash !== user.withdrawalPinHash || latestUser.withdrawalPinSalt !== user.withdrawalPinSalt) {
          failure = "The withdrawal PIN changed in another operation. Close this window and try again.";
          return null;
        }
        return { ...old, users: old.users.map((entry) => entry.email === user.email ? { ...entry, ...credentials } : entry) };
      });
      if (!saved) { setNote(failure || "Save failed: the browser could not save the withdrawal PIN. Check browser storage and try again."); return; }
      setOldPin(""); setNewPin(""); setConfirmPin("");
      if (!pinExists) {
        setNote("PIN set successfully. Returning to the page.");
        window.setTimeout(onClose, 700);
      } else {
        window.alert("Password changed successfully");
        onClose();
        navigate("/");
      }
    } catch {
      setNote("This browser cannot safely process the PIN. Open the preview in a secure context with Web Crypto support.");
    } finally {
      lock.current = false;
      setBusy(false);
    }
  };

  const noteIsError = note && !note.startsWith("Password changed successfully") && !note.startsWith("PIN set successfully");
  return <div className="modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
    <section className="auth-modal" role="dialog" aria-modal="true" aria-labelledby="withdrawal-pin-heading">
      <button className="modal-close" aria-label="Close withdrawal PIN dialog" onClick={onClose}><X size={20} /></button>
      <span className="eyebrow"><KeyRound size={14} />LOCAL WITHDRAWAL PIN</span>
      <h2 id="withdrawal-pin-heading">{pinExists ? "Change withdrawal PIN" : "Set withdrawal PIN"}</h2>
      {!user ? <p className="form-error">Please sign in to your account first.</p> : <form className="stack-form" onSubmit={savePin} noValidate>
        {pinExists && <label>Current withdrawal PIN<input type="password" inputMode="numeric" autoComplete="off" maxLength={6} pattern="[0-9]{6}" required value={oldPin} onChange={(event) => setOldPin(event.target.value.replace(/\D/g, "").slice(0, 6))} placeholder="6 digits" /></label>}
        <label>New withdrawal PIN<input type="password" inputMode="numeric" autoComplete="new-password" maxLength={6} pattern="[0-9]{6}" required value={newPin} onChange={(event) => setNewPin(event.target.value.replace(/\D/g, "").slice(0, 6))} placeholder="6 digits" /></label>
        <label>Confirm new withdrawal PIN<input type="password" inputMode="numeric" autoComplete="new-password" maxLength={6} pattern="[0-9]{6}" required value={confirmPin} onChange={(event) => setConfirmPin(event.target.value.replace(/\D/g, "").slice(0, 6))} placeholder="Enter the 6 digits again" /></label>
        {note && <p className={noteIsError ? "form-error" : "success-note"} role="status">{note}</p>}
        <button className="button button-primary button-wide" type="submit" disabled={busy}>{busy ? "Saving…" : pinExists ? "Verify current PIN and save new PIN" : "Set withdrawal PIN"}</button>
      </form>}
    </section>
  </div>;
}
