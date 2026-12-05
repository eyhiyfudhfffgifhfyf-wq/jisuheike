import { useRef, useState, type FormEvent } from "react";
import { KeyRound, X } from "lucide-react";
import { useLocation } from "wouter";
import { useDemo } from "../lib/demoStore";
import { createWithdrawalPinCredentials, isSixDigitPin, verifyWithdrawalPin } from "../lib/withdrawalPin";
import { uiText } from "../lib/i18n";

export default function WithdrawalPinDialog({ onClose }: { onClose: () => void }) {
  const { state, commitNow } = useDemo();
  const text = uiText[state.language ?? "en"];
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
      if (!user) { setNote(text.signInBeforePin); return; }
      if (!isSixDigitPin(newPin) || !isSixDigitPin(confirmPin)) { setNote(text.pinSixDigits); return; }
      if (newPin !== confirmPin) { setNote(text.pinMismatch); return; }
      if (Boolean(user.withdrawalPinHash) !== Boolean(user.withdrawalPinSalt)) {
        setNote(text.incompletePin);
        return;
      }
      if (pinExists) {
        if (!isSixDigitPin(oldPin)) { setNote(text.currentPinRequired); return; }
        const validOldPin = await verifyWithdrawalPin(oldPin, user);
        if (!validOldPin) { setNote(text.currentPinIncorrect); return; }
      }

      const credentials = await createWithdrawalPinCredentials(newPin);
      let failure = "";
      const saved = commitNow((old) => {
        const latestUser = old.users.find((entry) => entry.email === user.email);
        if (old.currentEmail !== user.email || !latestUser) {
          failure = text.stateChangedPin;
          return null;
        }
        if (latestUser.withdrawalPinHash !== user.withdrawalPinHash || latestUser.withdrawalPinSalt !== user.withdrawalPinSalt) {
          failure = text.pinChangedOther;
          return null;
        }
        return { ...old, users: old.users.map((entry) => entry.email === user.email ? { ...entry, ...credentials } : entry) };
      });
      if (!saved) { setNote(failure || text.savePinFailed); return; }
      setOldPin(""); setNewPin(""); setConfirmPin("");
      if (!pinExists) {
        setNote(text.pinSetSuccess);
        window.setTimeout(onClose, 700);
      } else {
        window.alert(text.passwordChanged);
        onClose();
        navigate("/");
      }
    } catch {
      setNote(text.securePin);
    } finally {
      lock.current = false;
      setBusy(false);
    }
  };

  const noteIsError = note && note !== text.passwordChanged && note !== text.pinSetSuccess;
  return <div className="modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
    <section className="auth-modal" role="dialog" aria-modal="true" aria-labelledby="withdrawal-pin-heading">
      <button className="modal-close" aria-label={text.close} onClick={onClose}><X size={20} /></button>
      <span className="eyebrow"><KeyRound size={14} />{text.localWithdrawalPin}</span>
      <h2 id="withdrawal-pin-heading">{pinExists ? text.changeWithdrawalPin : text.setWithdrawalPin}</h2>
      {!user ? <p className="form-error">{text.signInBeforePin}</p> : <form className="stack-form" onSubmit={savePin} noValidate>
        {pinExists && <label>{text.currentWithdrawalPin}<input type="password" inputMode="numeric" autoComplete="off" maxLength={6} pattern="[0-9]{6}" required value={oldPin} onChange={(event) => setOldPin(event.target.value.replace(/\D/g, "").slice(0, 6))} placeholder={text.sixDigits} /></label>}
        <label>{text.newWithdrawalPin}<input type="password" inputMode="numeric" autoComplete="new-password" maxLength={6} pattern="[0-9]{6}" required value={newPin} onChange={(event) => setNewPin(event.target.value.replace(/\D/g, "").slice(0, 6))} placeholder={text.sixDigits} /></label>
        <label>{text.confirmNewPin}<input type="password" inputMode="numeric" autoComplete="new-password" maxLength={6} pattern="[0-9]{6}" required value={confirmPin} onChange={(event) => setConfirmPin(event.target.value.replace(/\D/g, "").slice(0, 6))} placeholder={text.enterDigitsAgain} /></label>
        {note && <p className={noteIsError ? "form-error" : "success-note"} role="status">{note}</p>}
        <button className="button button-primary button-wide" type="submit" disabled={busy}>{busy ? text.saving : pinExists ? text.verifySavePin : text.setWithdrawalPin}</button>
      </form>}
    </section>
  </div>;
}
