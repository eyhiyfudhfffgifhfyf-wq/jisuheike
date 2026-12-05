import { useMemo, useRef, useState, type ChangeEvent, type FormEvent } from "react";
import { Link } from "wouter";
import { ArrowDownRight, ArrowRight, BadgeCheck, ChevronDown, ExternalLink, ImagePlus, LockKeyhole, MessageSquareText, ShieldCheck, TerminalSquare } from "lucide-react";
import { useDemo, type DemoComment } from "../lib/demoStore";
import { readImageDataUrl } from "../lib/imageData";
import { interpolate, uiText } from "../lib/i18n";

type AuthMode = "login" | "register" | "password" | null;

function LocalizedVideoPlayer({ src, text }: { src: string; text: Record<string, string> }) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [playing, setPlaying] = useState(false);
  const [muted, setMuted] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);

  const togglePlay = () => {
    const video = videoRef.current;
    if (!video) return;
    if (video.paused) void video.play();
    else video.pause();
  };

  const seek = (seconds: number) => {
    const video = videoRef.current;
    if (!video) return;
    video.currentTime = Math.min(Math.max(video.currentTime + seconds, 0), video.duration || Infinity);
  };

  const toggleFullscreen = () => {
    const video = videoRef.current;
    if (!video) return;
    if (document.fullscreenElement) void document.exitFullscreen();
    else void video.requestFullscreen?.();
  };

  return <div className="localized-video-player">
    <video
      ref={videoRef}
      className="managed-media-video"
      preload="metadata"
      src={src}
      onLoadedMetadata={(event) => setDuration(event.currentTarget.duration || 0)}
      onTimeUpdate={(event) => setCurrentTime(event.currentTarget.currentTime)}
      onPlay={() => setPlaying(true)}
      onPause={() => setPlaying(false)}
      onVolumeChange={(event) => setMuted(event.currentTarget.muted)}
    />
    <div className="localized-video-controls">
      <button type="button" className="tiny-button" onClick={togglePlay} title={playing ? text.videoPause : text.videoPlay} aria-label={playing ? text.videoPause : text.videoPlay}>{playing ? "Ⅱ" : "▶"}</button>
      <button type="button" className="tiny-button" onClick={() => seek(-10)} title={text.videoBack10} aria-label={text.videoBack10}>↶ 10</button>
      <button type="button" className="tiny-button" onClick={() => seek(10)} title={text.videoForward10} aria-label={text.videoForward10}>10 ↷</button>
      <input className="localized-video-progress" type="range" min="0" max={duration || 0} step="0.1" value={Math.min(currentTime, duration || 0)} onChange={(event) => { const next = Number(event.target.value); if (videoRef.current) videoRef.current.currentTime = next; setCurrentTime(next); }} aria-label={text.videoProgress} />
      <button type="button" className="tiny-button" onClick={() => { const video = videoRef.current; if (!video) return; video.muted = !video.muted; setMuted(video.muted); }} title={muted ? text.videoUnmute : text.videoMute} aria-label={muted ? text.videoUnmute : text.videoMute}>{muted ? "🔇" : "🔊"}</button>
      <button type="button" className="tiny-button" onClick={toggleFullscreen} title={document.fullscreenElement ? text.videoExitFullscreen : text.videoFullscreen} aria-label={document.fullscreenElement ? text.videoExitFullscreen : text.videoFullscreen}>⛶</button>
    </div>
  </div>;
}

export default function Home({ onAuth }: { onAuth: (mode: AuthMode) => void }) {
  const { state, commitNow } = useDemo();
  const text = uiText[state.language ?? "en"];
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
    try { setImage(await readImageDataUrl(file)); submitLock.current = false; setNote(text.imageUploaded); }
    catch (error) { setNote(error instanceof Error ? error.message : text.couldNotAddImage); }
    event.target.value = "";
  };

  const submitComment = (event: FormEvent) => {
    event.preventDefault();
    if (submitLock.current) return;
    if (!current || current.banned) { onAuth("login"); return; }
    if (!body.trim() && !image) { setNote(text.enterTextImage); return; }
    submitLock.current = true;
    const comment: DemoComment = { id: crypto.randomUUID(), email: current.email, body: body.trim(), image: image || undefined, approved: false, generated: false };
    let validationError = "";
    const saved = commitNow((old) => {
      if (old.currentEmail !== current.email || !old.users.some((user) => user.email === current.email && !user.banned)) {
        validationError = text.signInBeforeComment;
        return null;
      }
      return { ...old, comments: [comment, ...old.comments] };
    });
    if (!saved) {
      submitLock.current = false;
      setNote(validationError || text.commentSubmissionFailed);
      return;
    }
    setBody(""); setImage(""); setNote(text.commentSubmitted);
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
        <div className="button-row"><button className="button button-primary" onClick={jumpToComments}>{text.joinDiscussion} <ArrowRight size={15} /></button><Link href="/account" className="button button-ghost">{text.accountCenter} <ArrowDownRight size={15} /></Link></div>
      </div>
    </section>

    <a className="telegram-bar" href={state.telegramUrl || "https://t.me/"} target="_blank" rel="noreferrer">
      <span>{state.telegramText}</span><small>{text.contactDemo}</small><ExternalLink size={15} />
    </a>
    <div className="announce"><strong>{text.notice}</strong><span>{state.announcement}</span><ChevronDown size={14} /></div>
    {current && <div className="page-wrap"><section className="account-preview"><div><span className="eyebrow">{text.signedInAccount}</span><strong>${current.balance.toFixed(2)}</strong><p>{text.accountBalance}</p></div><Link href="/account" className="button">{text.openAccountCenter} <ArrowRight size={15} /></Link></section></div>}
    {state.showMediaSection && <div className="page-wrap"><section className="managed-media-section"><div className="managed-media-copy"><span className="eyebrow">{text.editorialFeatured}</span><h2>{state.mediaSectionTitle || text.featuredContent}</h2>{state.mediaSectionContent && <p>{state.mediaSectionContent}</p>}</div>{state.mediaSectionVideo && <LocalizedVideoPlayer src={state.mediaSectionVideo} text={text} />}</section></div>}

    <div className="page-wrap">
      <section className="section">
        <div className="section-head"><div><span className="eyebrow">{text.principles}</span><h2>{state.copy.featureHeading}</h2></div><p>{state.copy.featureIntro}</p></div>
        <div className="feature-grid">
          {[ShieldCheck, LockKeyhole, MessageSquareText].map((Icon, index) => <article className="feature-card" key={index}><span className="feature-no">{interpolate(text.fieldNote, { number: index + 1 })}</span><span className="feature-icon"><Icon size={19} /></span><h3>{state.copy.features[index]?.title}</h3><p>{state.copy.features[index]?.body}</p></article>)}
        </div>
      </section>

      <section className="section" id="about-preview">
        <div className="section-head"><div><span className="eyebrow">{text.editorial}</span><h2>{state.copy.editorialHeading}</h2></div></div>
        <div className="content-panel">
          <div className="content-copy"><span className="mini-label">{state.contentTitle ? text.noteLabel : text.editorNote}</span><h2>{state.contentTitle}</h2><p>{state.contentCopy}</p><Link href="/about" className="button button-ghost">{text.learnMore} <ArrowRight size={14} /></Link></div>
          <div className="content-visual">{state.titleImage && <img src={state.titleImage} alt="Theme image configured by the admin" />}</div>
        </div>
      </section>

      <section className="section" id="community">
        <div className="section-head"><div><span className="eyebrow">{text.community}</span><h2>{state.copy.communityHeading}</h2></div><p>{state.copy.communityIntro}</p></div>
        <details className="comments-box" open>
          <summary><strong>{text.expandComments} <span className="muted">({visibleComments.length} {text.publicComments})</span></strong><span>{text.collapsible} <ChevronDown size={14} /></span></summary>
          <div className="comments-inner">
            <form className="comment-compose" onSubmit={submitComment} noValidate>
              <span className="eyebrow">{text.shareThoughts}</span>
              {!current && <p className="muted" style={{ fontSize: 11 }}>{text.signInCommentHint}</p>}
              <textarea value={body} onChange={(event) => { submitLock.current = false; setBody(event.target.value); }} placeholder={current ? text.writeComment : text.signInFirst} aria-label={text.shareThoughts} />
              {image && <div className="comment-image-preview"><img src={image} alt={text.pendingReview} /><button type="button" className="tiny-button danger" onClick={() => setImage("")}>{text.removeImage}</button></div>}
              <div className="form-row"><label className="button button-ghost file-pick"><ImagePlus size={15} />{text.addImage}<input type="file" accept="image/*" onChange={chooseImage} /></label><button className="button button-primary" type="submit" disabled={submitLock.current || (!body.trim() && !image)}>{current ? text.submitReview : text.signInToComment}<ArrowRight size={14} /></button></div>
              {note && <p className={note === text.commentSubmitted || note === text.imageUploaded ? "success-note" : "form-error"} role="status">{note}</p>}
            </form>
            <div className="comment-list">
              {visibleComments.length === 0 ? <div className="empty-note">{text.noApprovedComments}</div> : visibleComments.map((comment) => <article className="comment" key={comment.id}>
                <div className="comment-top"><span className="comment-name">{text.anonymousAccount}</span>{comment.generated && <span className="status-tag">{text.officialContent}</span>}</div>
                {comment.body && <div className="comment-body">{comment.body}</div>}
                {comment.image && <img className="comment-image" src={comment.image} alt={text.addImage} />}
                {comment.adminReply?.trim() && <div className="comment-admin-reply"><strong>{text.officialReply}</strong><p>{comment.adminReply}</p></div>}
              </article>)}
            </div>
            {current && myPendingComments.length > 0 && <div className="comment-list"><div className="mini-label" style={{ marginTop: 18 }}>{text.pendingComments}</div>{myPendingComments.map((comment) => <article className="comment" key={comment.id}><div className="comment-top"><span className="comment-name">{text.myComment}</span><span className="status-tag">{text.pendingReview}</span></div>{comment.body && <div className="comment-body">{comment.body}</div>}{comment.image && <img className="comment-image" src={comment.image} alt={text.addImage} />}</article>)}</div>}
          </div>
        </details>
      </section>

      <section className="section" style={{ paddingTop: 35, paddingBottom: 60 }}><div className="demo-warning"><BadgeCheck size={17} /><span><strong>{text.transparencyNote}</strong>{state.copy.financialDisclosure}</span></div></section>
    </div>
  </main>;
}
