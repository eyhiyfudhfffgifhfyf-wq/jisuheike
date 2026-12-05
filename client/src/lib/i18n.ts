import type { SiteCopy } from "./demoStore";

export type Language = "en" | "es" | "pt" | "ko" | "ja";

export const LANGUAGE_OPTIONS: { code: Language; label: string; nativeLabel: string }[] = [
  { code: "en", label: "English", nativeLabel: "English" },
  { code: "es", label: "Spanish", nativeLabel: "Español" },
  { code: "pt", label: "Portuguese", nativeLabel: "Português" },
  { code: "ko", label: "Korean", nativeLabel: "한국어" },
  { code: "ja", label: "Japanese", nativeLabel: "日本語" },
];

const overrides: Record<Language, Partial<SiteCopy>> = {
  en: {},
  es: {
    heroKicker: "CULTURA DIGITAL / PORTAL DEMO", heroHeadline: "Mira los riesgos,", heroAccent: "respeta los límites.",
    heroIntro: "Explora la seguridad digital y la cultura tecnológica con información clara y conversación responsable. Este es un prototipo interactivo, no un servicio financiero o de seguridad real.",
    featureHeading: "Haz más claro cada paso", featureIntro: "Desde la seguridad hasta la moderación, las etiquetas distinguen hechos, demos y opiniones.",
    features: [{ title: "La seguridad primero", body: "Comparte conocimientos digitales con una comunicación clara, cuidadosa y responsable." }, { title: "Demo de cuenta", body: "Explora cuentas, saldos y direcciones localmente; todos los valores son simulados." }, { title: "Revisión antes de publicar", body: "Los comentarios requieren aprobación del administrador demo." }],
    editorialHeading: "Cultura tecnológica expresada con transparencia", communityHeading: "Comentarios de la comunidad", communityIntro: "Solo se muestra contenido aprobado y el contenido del administrador lleva una etiqueta demo.", demoBanner: "VISTA PREVIA / DEMO LOCAL · los saldos y operaciones son simulaciones locales", financialDisclosure: "Todos los saldos, depósitos y retiros son interfaces demo. No se procesan activos reales.", aboutHeading: "Claridad primero, límites siempre", aboutIntro: "Un proyecto de interfaz sobre seguridad digital.", aboutBody: "Jisuheike es un prototipo interactivo sobre seguridad digital, con una página principal, cuentas, comentarios y un panel local. No representa una firma de auditoría ni un servicio financiero regulado.", footerNote: "Prototipo de interacción digital · sin servicios financieros",
  },
  pt: {
    heroKicker: "CULTURA DIGITAL / PORTAL DEMO", heroHeadline: "Veja os riscos,", heroAccent: "respeite os limites.",
    heroIntro: "Explore segurança digital e cultura tecnológica com informação clara e discussão responsável. Este é um protótipo interativo, não um serviço financeiro ou de segurança real.",
    featureHeading: "Torne cada passo mais claro", featureIntro: "Da conscientização à moderação, os rótulos distinguem fatos, demos e opiniões.",
    features: [{ title: "Segurança em primeiro lugar", body: "Compartilhe conhecimento digital com comunicação clara, cuidadosa e responsável." }, { title: "Demonstração de conta", body: "Explore contas, saldos e endereços localmente; todos os valores são simulados." }, { title: "Revisão antes de publicar", body: "Comentários exigem aprovação do administrador demo." }],
    editorialHeading: "Cultura tecnológica com transparência", communityHeading: "Comentários da comunidade", communityIntro: "Somente conteúdo aprovado é exibido e o conteúdo do administrador recebe uma etiqueta demo.", demoBanner: "PRÉVIA / DEMO LOCAL · saldos e operações são simulações locais", financialDisclosure: "Todos os saldos, depósitos e saques são interfaces demo. Nenhum ativo real é processado.", aboutHeading: "Clareza primeiro, limites sempre", aboutIntro: "Um projeto de interface sobre segurança digital.", aboutBody: "Jisuheike é um protótipo interativo sobre segurança digital, com página inicial, contas, comentários e painel local. Não representa uma empresa de auditoria nem um serviço financeiro regulado.", footerNote: "Protótipo de interação digital · sem serviços financeiros",
  },
  ko: {
    heroKicker: "디지털 문화 / 데모 포털", heroHeadline: "위험을 보고,", heroAccent: "경계를 존중하세요.",
    heroIntro: "명확한 정보와 책임 있는 대화를 통해 디지털 보안과 기술 문화를 살펴보세요. 실제 금융 또는 보안 서비스가 아닌 인터랙티브 웹사이트 프로토타입입니다.",
    featureHeading: "모든 단계를 더 명확하게", featureIntro: "보안 인식부터 커뮤니티 관리까지, 명확한 라벨로 사실과 데모 및 의견을 구분합니다.",
    features: [{ title: "보안을 먼저 생각하기", body: "디지털 보안과 기술 문화를 공유할 때 명확하고 신중하며 책임 있게 소통하세요." }, { title: "계정 상호작용 데모", body: "계정, 잔액, 주소 관리를 로컬에서 살펴보세요. 모든 값과 과정은 시뮬레이션입니다." }, { title: "게시 전 검토", body: "사용자 댓글은 데모 관리자의 승인이 필요합니다." }],
    editorialHeading: "투명하게 표현하는 기술 문화", communityHeading: "커뮤니티 댓글", communityIntro: "승인된 콘텐츠만 표시되며 관리자 생성 콘텐츠에는 데모 라벨이 붙습니다.", demoBanner: "프로토타입 미리보기 / 로컬 데모 · 잔액과 입출금은 로컬 시뮬레이션입니다", financialDisclosure: "USDT, TRC-20 및 모든 잔액·입출금 화면은 데모 인터페이스입니다. 실제 자산은 처리되지 않습니다.", aboutHeading: "명확함을 먼저, 경계는 항상", aboutIntro: "디지털 보안에 관한 인터페이스 데모 프로젝트입니다.", aboutBody: "Jisuheike는 디지털 보안을 주제로 한 인터랙티브 프로토타입입니다. 실제 보안 감사 회사나 금융 서비스가 아닙니다.", footerNote: "디지털 보안 상호작용 프로토타입 · 금융 서비스 없음",
  },
  ja: {
    heroKicker: "デジタル文化 / デモポータル", heroHeadline: "リスクを見つめ、", heroAccent: "境界を尊重する。", heroIntro: "明確な情報と責任ある対話を通して、デジタルセキュリティとテクノロジー文化を探ります。実際の金融・セキュリティサービスではありません。", featureHeading: "一つひとつの手順を明確に", featureIntro: "セキュリティ意識からコミュニティ管理まで、事実・デモ・意見を明確に区別します。", features: [{ title: "セキュリティを最優先", body: "デジタルセキュリティの知識は、明確で慎重かつ責任ある形で共有しましょう。" }, { title: "アカウント操作デモ", body: "アカウント、残高、アドレス管理をローカルで体験できます。すべてシミュレーションです。" }, { title: "公開前に確認", body: "ユーザーコメントにはデモ管理者の承認が必要です。" }], editorialHeading: "透明性のあるテクノロジー文化", communityHeading: "コミュニティコメント", communityIntro: "承認済みの内容だけを表示し、管理者作成コンテンツにはデモラベルを付けます。", demoBanner: "プロトタイププレビュー / ローカルデモ · 残高と入出金はローカルシミュレーションです", financialDisclosure: "USDT、TRC-20、残高、入出金はすべてデモ画面です。実際の資産は処理されません。", aboutHeading: "明確さを第一に、境界を常に", aboutIntro: "デジタルセキュリティに関するインターフェースデモです。", aboutBody: "Jisuheikeはデジタルセキュリティをテーマにしたインタラクティブなプロトタイプです。実際の監査会社や金融サービスではありません。", footerNote: "デジタルセキュリティ体験プロトタイプ · 金融サービスなし",
  },
};

export function localizedCopy(base: SiteCopy, language: Language): SiteCopy {
  const override = overrides[language] ?? {};
  return { ...base, ...override, features: override.features ?? base.features.map((feature) => ({ ...feature })) };
}

export function languageLabel(language: Language): string {
  return LANGUAGE_OPTIONS.find((item) => item.code === language)?.nativeLabel ?? "English";
}

export const uiText: Record<Language, Record<string, string>> = {
  en: { menu: "Menu", quick: "Quick navigation", account: "Account Center", pin: "Withdrawal PIN", changePassword: "Change password", signOut: "Sign out", login: "Email login", signUp: "Sign up", forgot: "Forgot password", about: "About", language: "Language", returnHome: "Return home" },
  es: { menu: "Menú", quick: "Navegación rápida", account: "Centro de cuenta", pin: "PIN de retiro", changePassword: "Cambiar contraseña", signOut: "Cerrar sesión", login: "Acceso por correo", signUp: "Registrarse", forgot: "Olvidé mi contraseña", about: "Acerca de", language: "Idioma", returnHome: "Volver al inicio" },
  pt: { menu: "Menu", quick: "Navegação rápida", account: "Central da conta", pin: "PIN de saque", changePassword: "Alterar senha", signOut: "Sair", login: "Login por e-mail", signUp: "Cadastrar", forgot: "Esqueci a senha", about: "Sobre", language: "Idioma", returnHome: "Voltar ao início" },
  ko: { menu: "메뉴", quick: "빠른 탐색", account: "계정 센터", pin: "출금 PIN", changePassword: "비밀번호 변경", signOut: "로그아웃", login: "이메일 로그인", signUp: "가입하기", forgot: "비밀번호 찾기", about: "소개", language: "언어", returnHome: "홈으로 돌아가기" },
  ja: { menu: "メニュー", quick: "クイックナビゲーション", account: "アカウントセンター", pin: "出金PIN", changePassword: "パスワード変更", signOut: "ログアウト", login: "メールログイン", signUp: "登録", forgot: "パスワードを忘れた", about: "概要", language: "言語", returnHome: "ホームに戻る" },
};
