"use client";

import { useMemo, useRef, useState } from "react";
import { toPng } from "html-to-image";
import { jsPDF } from "jspdf";
import type { WorksheetBlock, WorksheetPlan } from "@/lib/types";

const templates = [
  { id: "cute", name: "귀여운 캐릭터형", desc: "따뜻한 파스텔과 둥근 요소", emoji: "🌷", cls: "theme-cute" },
  { id: "minimal", name: "깔끔한 미니멀형", desc: "여백이 넉넉하고 정돈된 구성", emoji: "✦", cls: "theme-minimal" },
  { id: "info", name: "인포그래픽형", desc: "개념과 활동을 시각적으로", emoji: "📊", cls: "theme-info" },
  { id: "note", name: "손그림 노트형", desc: "공책과 낙서 느낌", emoji: "✏️", cls: "theme-note" },
  { id: "rubric", name: "평가 루브릭형", desc: "표와 평가 기준 중심", emoji: "☑️", cls: "theme-rubric" },
  { id: "project", name: "프로젝트 활동형", desc: "탐구와 협력 활동에 적합", emoji: "🚀", cls: "theme-project" }
];

const starter = `5학년 도덕적 딜레마 글쓰기 활동지

1. 주어진 상황을 읽어봅시다.
친구가 곤란한 상황에 처했을 때, 나는 어떻게 행동할까요?

2. 나라면 어떻게 행동할까요?
나의 선택과 그 까닭을 생각해 봅시다.

3. 나의 생각과 까닭을 글로 써봅시다.`;

function fallbackPlan(text: string): WorksheetPlan {
  const lines = text.split(/\n+/).map(s => s.trim()).filter(Boolean);
  const title = lines[0] || "나의 생각을 펼쳐 봐요";
  const blocks: WorksheetBlock[] = [];
  let current: string[] = [];
  const flush = () => {
    if (current.length) {
      blocks.push({ type: "paragraph", title: "", text: current.join("\n"), lines: 0, items: [], rows: [] });
      current = [];
    }
  };
  for (const line of lines.slice(1)) {
    if (/^(\d+[.)]|[①②③④⑤⑥⑦⑧⑨⑩])/.test(line)) {
      flush();
      blocks.push({ type: "question", title: line, text: "", lines: 0, items: [], rows: [] });
    } else current.push(line);
  }
  flush();
  if (!blocks.length) blocks.push({ type: "question", title: "생각해 봅시다", text: text, lines: 4, items: [], rows: [] });
  return { title, subtitle: "생각을 차근차근 표현해 봐요", blocks, closing: "나의 생각을 소중히 기록해요!" };
}

function BlockView({ block, index }: { block: WorksheetBlock; index: number }) {
  if (block.type === "paragraph") return <div className="worksheet-paragraph">{block.text}</div>;
  if (block.type === "callout") return <div className="worksheet-callout"><b>{block.title}</b><p>{block.text}</p></div>;
  if (block.type === "checklist") return <section className="worksheet-block"><h3>{block.title || "확인해 봅시다"}</h3><div className="check-items">{(block.items || []).map((item, i) => <div className="check-item" key={i}><span className="checkbox" />{item}</div>)}</div></section>;
  if (block.type === "table") return <section className="worksheet-block"><h3>{block.title}</h3><table className="worksheet-table"><tbody>{(block.rows || []).map((row, i) => <tr key={i}>{row.map((cell, j) => <td key={j}>{cell}</td>)}</tr>)}</tbody></table></section>;
  const isWriting = block.type === "writing";
  return <section className="worksheet-block"><h3><span className="number-chip">{index + 1}</span>{block.title || (isWriting ? "나의 생각을 써 봅시다" : "생각해 봅시다")}</h3>{block.text && <p className="block-text">{block.text}</p>}{isWriting && <div className="writing-lines">{Array.from({ length: Math.min(Math.max(block.lines || 4, 2), 8) }).map((_, i) => <div key={i} />)}</div>}</section>;
}

export default function Home() {
  const [content, setContent] = useState(starter);
  const [grade, setGrade] = useState("5학년");
  const [paper, setPaper] = useState("A4 세로");
  const [mode, setMode] = useState("template");
  const [template, setTemplate] = useState("cute");
  const [style, setStyle] = useState("따뜻한 파스텔");
  const [plan, setPlan] = useState<WorksheetPlan | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [editedTitle, setEditedTitle] = useState("");
  const previewRef = useRef<HTMLDivElement>(null);

  const activeTemplate = templates.find(t => t.id === template) || templates[0];
  const paperClass = paper === "A4 가로" ? "paper-landscape" : paper === "정방형" ? "paper-square" : "paper-portrait";
  const displayedPlan = useMemo(() => plan ? { ...plan, title: editedTitle || plan.title } : null, [plan, editedTitle]);

  async function makeWorksheet() {
    if (!content.trim()) { setMessage("학습지 내용을 먼저 입력해 주세요."); return; }
    setBusy(true); setMessage("");
    try {
      const res = await fetch("/api/plan", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ content, grade, paper, style: mode === "auto" ? "AI가 선택" : style, mode: mode === "auto" ? "AI 자동 디자인" : activeTemplate.name })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "학습지 생성에 실패했습니다.");
      setPlan(data.plan); setEditedTitle(data.plan.title);
      setMessage("학습지 구성이 완성됐어요. 미리보기에서 제목을 수정할 수 있어요.");
    } catch (e) {
      // API 미설정 상태에서도 화면과 다운로드 흐름을 체험할 수 있도록 로컬 시안을 제공합니다.
      setPlan(fallbackPlan(content)); setEditedTitle(fallbackPlan(content).title);
      setMessage((e as Error).message + " 우선 로컬 미리보기를 만들었습니다. AI 기능은 API 키 설정 후 사용할 수 있어요.");
    } finally { setBusy(false); }
  }

  async function exportPng() {
    if (!previewRef.current) return;
    try {
      const dataUrl = await toPng(previewRef.current, { pixelRatio: 2, backgroundColor: "#ffffff" });
      const a = document.createElement("a"); a.href = dataUrl; a.download = "냠냠-학습지.png"; a.click();
    } catch { setMessage("이미지 저장 중 문제가 생겼어요. 다시 시도해 주세요."); }
  }

  async function exportPdf() {
    if (!previewRef.current) return;
    try {
      const dataUrl = await toPng(previewRef.current, { pixelRatio: 2, backgroundColor: "#ffffff" });
      const landscape = paper === "A4 가로";
      const pdf = new jsPDF({ orientation: landscape ? "landscape" : "portrait", unit: "mm", format: "a4" });
      const w = landscape ? 297 : 210, h = landscape ? 210 : 297;
      const ratio = previewRef.current.scrollHeight / previewRef.current.scrollWidth;
      let imageW = w, imageH = imageW * ratio;
      if (imageH > h) { imageH = h; imageW = imageH / ratio; }
      pdf.addImage(dataUrl, "PNG", (w-imageW)/2, (h-imageH)/2, imageW, imageH);
      pdf.save("냠냠-학습지.pdf");
    } catch { setMessage("PDF 저장 중 문제가 생겼어요. 다시 시도해 주세요."); }
  }

  return <main className="app-shell">
    <header className="topbar"><a className="brand" href="#"><span className="brand-mark">냠</span><span>냠냠 <b>학습지 스튜디오</b></span></a><span className="top-tag">TEACHER CREATOR LAB</span></header>
    <section className="hero">
      <div className="hero-copy"><div className="eyebrow">AI WORKSHEET MAKER</div><h1>텍스트 하나로,<br/><em>학습지 한 장</em> 완성!</h1><p>선생님의 아이디어를 입력하면 AI가 읽고, 정리하고, 예쁘게 디자인해 드려요.</p><div className="hero-pills"><span>✦ 초등교사 맞춤</span><span>▤ A4 인쇄 최적화</span><span>♡ 자유로운 수정</span></div></div>
      <div className="hero-art"><div className="paper-stack"><div className="mini-sticker">오늘도<br/>잘했어요!</div><div className="mini-title">생각 쑥쑥!<br/><small>나의 생각을 펼쳐 봐요</small></div><div className="mini-line"/><div className="mini-line short"/><div className="mini-box">□ 내가 생각한 까닭은...</div><div className="mini-writing"/><div className="mini-writing"/><div className="mini-writing"/></div><span className="sparkle s1">✳</span><span className="sparkle s2">✦</span></div>
    </section>

    <div className="workspace">
      <section className="panel editor-panel">
        <div className="section-heading"><div><span className="step">01</span><h2>학습지 내용 입력</h2></div><span className="hint">텍스트를 자유롭게 붙여넣으세요</span></div>
        <textarea className="content-input" value={content} onChange={e => setContent(e.target.value)} placeholder={"학습지 제목과 활동 내용을 입력하세요.\n\n예)\n1. 생각해 봅시다.\n2. 나의 생각을 써 봅시다."}/>
        <div className="input-footer"><span>✎ 문항과 안내 문구를 최대한 원문 그대로 보존해요.</span><span>{content.length.toLocaleString()}자</span></div>
        <div className="settings-grid">
          <label>대상 학년<select value={grade} onChange={e => setGrade(e.target.value)}>{["3학년","4학년","5학년","6학년","전 학년"].map(x => <option key={x}>{x}</option>)}</select></label>
          <label>용지 형태<select value={paper} onChange={e => setPaper(e.target.value)}>{["A4 세로","A4 가로","정방형"].map(x => <option key={x}>{x}</option>)}</select></label>
        </div>
        <div className="section-heading design-heading"><div><span className="step">02</span><h2>디자인 방식 선택</h2></div></div>
        <div className="mode-switch"><button className={mode === "auto" ? "selected" : ""} onClick={() => setMode("auto")}><span>✦</span><b>AI에게 맡기기</b><small>내용에 맞는 디자인을 자동 선택</small></button><button className={mode === "template" ? "selected" : ""} onClick={() => setMode("template")}><span>▦</span><b>템플릿 고르기</b><small>원하는 디자인을 직접 선택</small></button></div>
        {mode === "template" && <div className="template-grid">{templates.map(t => <button key={t.id} className={`template-card ${template === t.id ? "active" : ""}`} onClick={() => setTemplate(t.id)}><span className="template-emoji">{t.emoji}</span><b>{t.name}</b><small>{t.desc}</small></button>)}</div>}
        <label className="style-label">전체 분위기<select value={style} onChange={e => setStyle(e.target.value)}><option>따뜻한 파스텔</option><option>산뜻한 컬러 포인트</option><option>흑백 인쇄 친화</option><option>차분한 자연 색감</option></select></label>
        <button className="primary-button" onClick={makeWorksheet} disabled={busy}>{busy ? <><span className="spinner"/> 학습지 구성 중...</> : <>✦ 학습지 만들기 <span>→</span></>}</button>
        {message && <div className="status-message" role="status">{message}</div>}
        <p className="privacy-note">🔒 입력한 내용은 AI 구성을 위해 서버로 전송됩니다. 민감한 학생 개인정보는 입력하지 마세요.</p>
      </section>

      <section className="panel preview-panel">
        <div className="section-heading preview-heading"><div><span className="step">03</span><h2>학습지 미리보기</h2></div><span className="preview-label">LIVE PREVIEW</span></div>
        {displayedPlan ? <>
          <div className="preview-toolbar"><span>미리보기 결과</span><div><button onClick={exportPng}>↓ PNG</button><button onClick={exportPdf}>↓ PDF</button></div></div>
          <div className="preview-stage"><div ref={previewRef} className={`worksheet ${activeTemplate.cls} ${paperClass}`}>
            <div className="worksheet-top"><span className="worksheet-kicker">MY LEARNING NOTE</span><span className="worksheet-flower">✿</span></div>
            <input className="worksheet-title-edit" value={editedTitle} onChange={e => setEditedTitle(e.target.value)} aria-label="학습지 제목 수정"/>
            {displayedPlan.subtitle && <p className="worksheet-subtitle">{displayedPlan.subtitle}</p>}
            <div className="worksheet-rule"/>
            <div className="worksheet-content">{displayedPlan.blocks.map((block, i) => <BlockView block={block} index={i} key={i}/>)}</div>
            {displayedPlan.closing && <div className="worksheet-closing">{displayedPlan.closing}</div>}
            <div className="worksheet-footer">냠냠 학습지 스튜디오 <span>✦</span></div>
          </div></div>
        </> : <div className="empty-preview"><div className="empty-icon">✎</div><h3>여기에 학습지가 나타나요</h3><p>내용을 입력하고 <b>학습지 만들기</b>를 눌러주세요.</p><div className="empty-sample"><span>✦</span><div/><div/><div className="wide"/></div></div>}
        <div className="preview-tip">💡 제목은 미리보기에서 직접 클릭해 수정할 수 있어요.</div>
      </section>
    </div>
    <footer className="footer"><span>© 냠냠 학습지 스튜디오</span><span>선생님의 수업 준비를 조금 더 가볍게.</span></footer>
  </main>;
}
