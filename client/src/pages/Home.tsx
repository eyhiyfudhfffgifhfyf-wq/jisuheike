import { useMemo, useRef, useState, type ChangeEvent, type FormEvent } from "react";
import { Link } from "wouter";
import { ArrowDownRight, ArrowRight, BadgeCheck, ChevronDown, ExternalLink, ImagePlus, LockKeyhole, MessageSquareText, ShieldCheck, TerminalSquare } from "lucide-react";
import { useDemo, type DemoComment } from "../lib/demoStore";
import { readImageDataUrl } from "../lib/imageData";

type AuthMode = "login" | "register" | "password" | null;

export default function Home({ onAuth }: { onAuth: (mode: AuthMode) => void }) {
  const { state, commitNow } = useDemo();
  const current = state.users.find((user) => user.email === state.currentEmail);
  const visibleComments = useMemo(() => state.comments.filter((comment) => comment.approved).sort((a, b) => Number(Boolean(b.pinned)) - Number(Boolean(a.pinned))), [state.comments]);
  const myPendingComments = useMemo(() => current ? state.comments.filter((comment) => comment.email === current.email && !comment.approved && !comment.generated) : [], [state.comments, current]);
  const [body, setBody] = useState("");
  const [image, setImage] = useState("");
  const [note, setNote] = useState("");
  const submitLock = useRef(false);

  const chooseImage = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    try { setImage(await readImageDataUrl(file)); submitLock.current = false; setNote("Image uploaded successfully and added to this comment."); }
    catch (error) { setNote(error instanceof Error ? error.message : "Could not add the image."); }
    event.target.value = "";
  };

  const submitComment = (event: FormEvent) => {
    event.preventDefault();
    if (submitLock.current) return;
    if (!current || current.banned) { onAuth("login"); return; }
    if (!body.trim() && !image) { setNote("Enter text or choose an image."); return; }
    submitLock.current = true;
    const comment: DemoComment = { id: crypto.randomUUID(), email: current.email, body: body.trim(), image: image || undefined, approved: false, generated: false };
    let validationError = "";
    const saved = commitNow((old) => {
      if (old.currentEmail !== current.email || !old.users.some((user) => user.email === current.email && !user.banned)) {
        validationError = "Your sign-in state changed. Sign in again before submitting the comment.";
        return null;
      }
      return { ...old, comments: [comment, ...old.comments] };
    });
    if (!saved) {
      submitLock.current = false;
      setNote(validationError || "Submission failed: the browser could not save the comment. Check local storage and try again.");
      return;
    }
    setBody(""); setImage(""); setNote("Comment submitted successfully. It is now pending review and will be public after approval.");
  };

  const jumpToComments = () => document.getElementById("community")?.scrollIntoView({ behavior: "smooth" });

  return <main>
    <div className="demo-strip">{state.copy.demoBanner}</div>
    <section className="hero" aria-label="Jisuheike home page banner">
      <img className="hero-image" src={state.heroImage} alt="Dark digital security workspace demo banner" />
      <div className="hero-shade" />
      <div className="hero-content">
        <span className="hero-kicker"><span className="online-dot" />{state.copy.heroKicker}</span>
        <h1>{state.copy.heroHeadline}<br /><span className="accent">{state.copy.heroAccent}</span></h1>
        <p>{state.copy.heroIntro}</p>
        <div className="button-row"><button className="button button-primary" onClick={jumpToComments}>Join the community discussion <ArrowRight size={15} /></button><Link href="/account" className="button button-ghost">Account Center <ArrowDownRight size={15} /></Link></div>
      </div>
    </section>

    <a className="telegram-bar" href={state.telegramUrl || "https://t.me/"} target="_blank" rel="noreferrer">
      <span>{state.telegramText}</span><small>CONTACT / DEMO</small><ExternalLink size={15} />
    </a>
    <div className="announce"><strong>NOTICE</strong><span>{state.announcement}</span><ChevronDown size={14} /></div>
    {current && <div className="page-wrap"><section className="account-preview"><div><span className="eyebrow">SIGNED IN / ACCOUNT</span><strong>${current.balance.toFixed(2)}</strong><p>Account balance</p></div><Link href="/account" className="button">Open account center <ArrowRight size={15} /></Link></section></div>}
    {state.showMediaSection && <div className="page-wrap"><section className="managed-media-section"><div className="managed-media-copy"><span className="eyebrow">EDITORIAL / FEATURED</span><h2>{state.mediaSectionTitle || "Featured content"}</h2>{state.mediaSectionContent && <p>{state.mediaSectionContent}</p>}</div>{state.mediaSectionVideo && <video className="managed-media-video" controls preload="metadata" src={state.mediaSectionVideo} />}</section></div>}

    <div className="page-wrap">
      <section className="section">
        <div className="section-head"><div><span className="eyebrow">01 / PRINCIPLES</span><h2>{state.copy.featureHeading}</h2></div><p>{state.copy.featureIntro}</p></div>
        <div className="feature-grid">
          {[ShieldCheck, LockKeyhole, MessageSquareText].map((Icon, index) => <article className="feature-card" key={index}><span className="feature-no">FIELD NOTE / 0{index + 1}</span><span className="feature-icon"><Icon size={19} /></span><h3>{state.copy.features[index]?.title}</h3><p>{state.copy.features[index]?.body}</p></article>)}
        </div>
      </section>

      <section className="section" id="about-preview">
        <div className="section-head"><div><span className="eyebrow">02 / EDITORIAL</span><h2>{state.copy.editorialHeading}</h2></div></div>
        <div className="content-panel">
          <div className="content-copy"><span className="mini-label">{state.contentTitle ? "JISUHEIKE / NOTE" : "EDITOR'S NOTE"}</span><h2>{state.contentTitle}</h2><p>{state.contentCopy}</p><Link href="/about" className="button button-ghost">Learn more <ArrowRight size={14} /></Link></div>
          <div className="content-visual">{state.titleImage && <img src={state.titleImage} alt="Theme image configured by the admin" />}</div>
        </div>
      </section>

      <section className="section" id="community">
        <div className="section-head"><div><span className="eyebrow">03 / COMMUNITY</span><h2>{state.copy.communityHeading}</h2></div><p>{state.copy.communityIntro}</p></div>
        <details className="comments-box" open>
          <summary><strong>Expand / collapse comments <span className="muted">({visibleComments.length}  public comments)</span></strong><span>COLLAPSIBLE <ChevronDown size={14} /></span></summary>
          <div className="comments-inner">
            <form className="comment-compose" onSubmit={submitComment} noValidate>
              <span className="eyebrow">Share your thoughts</span>
              {!current && <p className="muted" style={{ fontSize: 11 }}>Sign in to submit a comment; new comments require admin approval.</p>}
              <textarea value={body} onChange={(event) => { submitLock.current = false; setBody(event.target.value); }} placeholder={current ? "Write a comment…" : "Please sign in first"} aria-label="Comment content" />
              {image && <div className="comment-image-preview"><img src={image} alt="Pending comment image preview" /><button type="button" className="tiny-button danger" onClick={() => setImage("")}>Remove image</button></div>}
              <div className="form-row"><label className="button button-ghost file-pick"><ImagePlus size={15} />Add image<input type="file" accept="image/*" onChange={chooseImage} /></label><button className="button button-primary" type="submit" disabled={submitLock.current || (!body.trim() && !image)}>{current ? "Submit for review" : "Sign in to comment"}<ArrowRight size={14} /></button></div>
              {note && <p className={note.startsWith("Comment submitted successfully") || note.startsWith("Image uploaded successfully") ? "success-note" : "form-error"} role="status">{note}</p>}
            </form>
            <div className="comment-list">
              {visibleComments.length === 0 ? <div className="empty-note">No approved comments yet. Be the first to comment.</div> : visibleComments.map((comment) => <article className="comment" key={comment.id}>
                <div className="comment-top"><span className="comment-name">Anonymous account</span>{comment.generated && <span className="status-tag">Official content</span>}</div>
                {comment.body && <div className="comment-body">{comment.body}</div>}
                {comment.image && <img className="comment-image" src={comment.image} alt="Comment image" />}
                {comment.adminReply?.trim() && <div className="comment-admin-reply"><strong>Official reply</strong><p>{comment.adminReply}</p></div>}
              </article>)}
            </div>
            {current && myPendingComments.length > 0 && <div className="comment-list"><div className="mini-label" style={{ marginTop: 18 }}>My pending comments</div>{myPendingComments.map((comment) => <article className="comment" key={comment.id}><div className="comment-top"><span className="comment-name">My comment</span><span className="status-tag">Pending review</span></div>{comment.body && <div className="comment-body">{comment.body}</div>}{comment.image && <img className="comment-image" src={comment.image} alt="Image attached to my comment" />}</article>)}</div>}
          </div>
        </details>
      </section>

      <section className="section" style={{ paddingTop: 35, paddingBottom: 60 }}><div className="demo-warning"><BadgeCheck size={17} /><span><strong>Transparency note:</strong>{state.copy.financialDisclosure}</span></div></section>
    </div>
  </main>;
}
