import { Link } from "wouter";
import { ArrowLeft } from "lucide-react";
import { useDemo } from "../lib/demoStore";
import { uiText } from "../lib/i18n";

export default function AboutPage() {
  const { state } = useDemo();
  const text = uiText[state.language ?? "en"];
  return <main><div className="page-wrap"><div className="page-heading about-page-heading"><div><span className="eyebrow">ABOUT JISUHEIKE</span><h1>{text.about}</h1><p>{state.copy.aboutIntro}</p></div><Link href="/" className="button button-ghost"><ArrowLeft size={14} />{text.returnHome}</Link></div><article className="about-card"><h2>{state.copy.aboutHeading}</h2>{state.copy.aboutBody.split(/\n\n+/).map((paragraph, index) => <p key={index}>{paragraph}</p>)}</article></div></main>;
}
