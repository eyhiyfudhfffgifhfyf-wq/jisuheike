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
    try { setImage(await readImageDataUrl(file)); submitLock.current = false; setNote("图片已压缩并添加到本条评论。"); }
    catch (error) { setNote(error instanceof Error ? error.message : "无法添加图片。"); }
    event.target.value = "";
  };

  const submitComment = (event: FormEvent) => {
    event.preventDefault();
    if (submitLock.current) return;
    if (!current || current.banned) { onAuth("login"); return; }
    if (!body.trim() && !image) { setNote("请填写文字或选择一张图片。"); return; }
    submitLock.current = true;
    const comment: DemoComment = { id: crypto.randomUUID(), email: current.email, body: body.trim(), image: image || undefined, approved: false, generated: false };
    let validationError = "";
    const saved = commitNow((old) => {
      if (old.currentEmail !== current.email || !old.users.some((user) => user.email === current.email && !user.banned)) {
        validationError = "登录状态已变化，请重新登录后再提交评论。";
        return null;
      }
      return { ...old, comments: [comment, ...old.comments] };
    });
    if (!saved) {
      submitLock.current = false;
      setNote(validationError || "提交失败：浏览器未能保存评论，请检查本地存储空间后重试。");
      return;
    }
    setBody(""); setImage(""); setNote("提交成功！评论已显示在下方待审核列表，审核通过后会公开展示。");
  };

  const jumpToComments = () => document.getElementById("community")?.scrollIntoView({ behavior: "smooth" });

  return <main>
    <div className="demo-strip">{state.copy.demoBanner}</div>
    <section className="hero" aria-label="极速黑客主页横幅">
      <img className="hero-image" src={state.heroImage} alt="暗色网络安全工作空间演示横幅" />
      <div className="hero-shade" />
      <div className="hero-content">
        <span className="hero-kicker"><span className="online-dot" />{state.copy.heroKicker}</span>
        <h1>{state.copy.heroHeadline}<br /><span className="accent">{state.copy.heroAccent}</span></h1>
        <p>{state.copy.heroIntro}</p>
        <div className="button-row"><button className="button button-primary" onClick={jumpToComments}>进入社区讨论 <ArrowRight size={15} /></button><Link href="/account" className="button button-ghost">个人中心 <ArrowDownRight size={15} /></Link></div>
      </div>
    </section>

    <a className="telegram-bar" href={state.telegramUrl || "https://t.me/"} target="_blank" rel="noreferrer">
      <span>{state.telegramText}</span><small>CONTACT / DEMO</small><ExternalLink size={15} />
    </a>
    <div className="announce"><strong>公告 / NOTICE</strong><span>{state.announcement}</span><ChevronDown size={14} /></div>
    {current && <div className="page-wrap"><section className="account-preview"><div><span className="eyebrow">SIGNED IN / ACCOUNT</span><strong>${current.balance.toFixed(2)}</strong><p>账户余额</p></div><Link href="/account" className="button">打开个人中心 <ArrowRight size={15} /></Link></section></div>}
    {state.showMediaSection && <div className="page-wrap"><section className="managed-media-section"><div className="managed-media-copy"><span className="eyebrow">EDITORIAL / FEATURED</span><h2>{state.mediaSectionTitle || "精选内容"}</h2>{state.mediaSectionContent && <p>{state.mediaSectionContent}</p>}</div>{state.mediaSectionVideo && <video className="managed-media-video" controls preload="metadata" src={state.mediaSectionVideo} />}</section></div>}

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
          <div className="content-copy"><span className="mini-label">{state.contentTitle ? "JISUHEIKE / NOTE" : "EDITOR'S NOTE"}</span><h2>{state.contentTitle}</h2><p>{state.contentCopy}</p><Link href="/about" className="button button-ghost">了解更多 <ArrowRight size={14} /></Link></div>
          <div className="content-visual">{state.titleImage && <img src={state.titleImage} alt="管理端设置的主题图片" />}</div>
        </div>
      </section>

      <section className="section" id="community">
        <div className="section-head"><div><span className="eyebrow">03 / COMMUNITY</span><h2>{state.copy.communityHeading}</h2></div><p>{state.copy.communityIntro}</p></div>
        <details className="comments-box" open>
          <summary><strong>展开 / 收起留言区 <span className="muted">({visibleComments.length} 条公开留言)</span></strong><span>COLLAPSIBLE <ChevronDown size={14} /></span></summary>
          <div className="comments-inner">
            <form className="comment-compose" onSubmit={submitComment}>
              <span className="eyebrow">留下你的想法</span>
              {!current && <p className="muted" style={{ fontSize: 11 }}>登录后可以提交评论；新评论需管理员审核。</p>}
              <textarea value={body} onChange={(event) => { submitLock.current = false; setBody(event.target.value); }} placeholder={current ? "写下评论…" : "请先登录"} aria-label="评论内容" />
              {image && <div className="comment-image-preview"><img src={image} alt="待发布评论图片预览" /><button type="button" className="tiny-button danger" onClick={() => setImage("")}>移除图片</button></div>}
              <div className="form-row"><label className="button button-ghost file-pick"><ImagePlus size={15} />添加图片<input type="file" accept="image/*" onChange={chooseImage} /></label><button className="button button-primary" type="submit" disabled={submitLock.current || (!body.trim() && !image)}>{current ? "提交审核" : "登录后评论"}<ArrowRight size={14} /></button></div>
              {note && <p className={note.startsWith("提交成功") ? "success-note" : "form-error"} role="status">{note}</p>}
            </form>
            <div className="comment-list">
              {visibleComments.length === 0 ? <div className="empty-note">暂无已审核留言。成为第一条评论的作者吧。</div> : visibleComments.map((comment) => <article className="comment" key={comment.id}>
                <div className="comment-top"><span className="comment-name">匿名账户</span>{comment.generated && <span className="status-tag">站方内容</span>}</div>
                {comment.body && <div className="comment-body">{comment.body}</div>}
                {comment.image && <img className="comment-image" src={comment.image} alt="评论附图" />}
                {comment.adminReply?.trim() && <div className="comment-admin-reply"><strong>站方回复</strong><p>{comment.adminReply}</p></div>}
              </article>)}
            </div>
            {current && myPendingComments.length > 0 && <div className="comment-list"><div className="mini-label" style={{ marginTop: 18 }}>我的待审核留言</div>{myPendingComments.map((comment) => <article className="comment" key={comment.id}><div className="comment-top"><span className="comment-name">我的评论</span><span className="status-tag">等待审核</span></div>{comment.body && <div className="comment-body">{comment.body}</div>}{comment.image && <img className="comment-image" src={comment.image} alt="我提交的评论图片" />}</article>)}</div>}
          </div>
        </details>
      </section>

      <section className="section" style={{ paddingTop: 35, paddingBottom: 60 }}><div className="demo-warning"><BadgeCheck size={17} /><span><strong>透明说明：</strong>{state.copy.financialDisclosure}</span></div></section>
    </div>
  </main>;
}
