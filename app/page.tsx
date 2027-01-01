"use client";

import { FormEvent, useCallback, useEffect, useRef, useState } from "react";
import Image from "next/image";

type User = { nickname: string; role: "fan" | "manager" };
type Idol = { idol_number: number; name: string; age: number; personality: string; world: string; likes: string; catchphrase: string; image_url: string | null };
type Schedule = { schedule_number: number; title: string; kind: string; starts_at: string };
type Message = { role: "user" | "assistant"; content: string; image_url: string | null; created_at: string };
type Memo = { memo_number: number; idol_number: number; content: string };

class ApiError extends Error { constructor(message: string, public status: number) { super(message); } }
async function api<T>(path: string, options?: RequestInit): Promise<T> {
  let response: Response;
  try { response = await fetch(`/api/${path}`, { ...options, cache: "no-store", headers: { ...(options?.body ? { "Content-Type": "application/json" } : {}), ...options?.headers } }); }
  catch { throw new ApiError("연결이 원활하지 않아요. 잠시 후 다시 시도해 주세요.", 503); }
  if (!response.ok) {
    let detail = "요청을 처리하지 못했어요. 다시 시도해 주세요.";
    try { const data = await response.json(); if (typeof data.detail === "string") detail = data.detail; } catch { /* 응답 내용이 없을 수 있습니다. */ }
    throw new ApiError(detail, response.status);
  }
  return response.json() as Promise<T>;
}
function imagePath(path: string | null) { return path && /^\/(profiles|photos)\/[a-zA-Z0-9_-]+\.(png|jpg|jpeg|webp)$/.test(path) ? `/api${path}` : null; }
function dateText(value: string) { return value.replace("T", " ").slice(0, 16); }

export default function Home() {
  const [user, setUser] = useState<User | null>(null);
  const [checking, setChecking] = useState(true);
  const [mode, setMode] = useState<"login" | "signup">("login");
  const [loginId, setLoginId] = useState("");
  const [password, setPassword] = useState("");
  const [nickname, setNickname] = useState("");
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [idols, setIdols] = useState<Idol[]>([]);
  const [selected, setSelected] = useState<number | null>(null);
  const [schedules, setSchedules] = useState<Schedule[]>([]);
  const [messages, setMessages] = useState<Message[]>([]);
  const [memos, setMemos] = useState<Memo[]>([]);
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const [streamStatus, setStreamStatus] = useState("");
  const [activePanel, setActivePanel] = useState<"chat" | "schedule">("chat");
  const [scheduleTitle, setScheduleTitle] = useState("");
  const [scheduleKind, setScheduleKind] = useState("라이브 방송");
  const [scheduleDate, setScheduleDate] = useState("");
  const [scheduleTime, setScheduleTime] = useState("");
  const selectedRef = useRef<number | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const streamAbort = useRef<AbortController | null>(null);

  const handleError = useCallback((cause: unknown) => {
    if (cause instanceof ApiError && cause.status === 401) {
      setUser(null); setIdols([]); setMessages([]); setMemos([]); setSelected(null);
      setError(""); setNotice("로그인이 만료되었어요. 다시 로그인해 주세요.");
    } else setError(cause instanceof Error ? cause.message : "문제가 생겼어요. 다시 시도해 주세요.");
  }, []);
  useEffect(() => {
    let live = true;
    api<User>("me").then((data) => { if (live) setUser(data); })
      .catch((cause) => { if (live && !(cause instanceof ApiError && cause.status === 401)) handleError(cause); })
      .finally(() => { if (live) setChecking(false); });
    return () => { live = false; };
  }, [handleError]);
  useEffect(() => {
    if (!user) return;
    let live = true;
    api<Idol[]>("idols").then((data) => { if (live) { setIdols(data); setSelected((current) => current ?? data[0]?.idol_number ?? null); } }).catch((e) => { if (live) handleError(e); });
    api<Memo[]>("me/memos").then((data) => { if (live) setMemos(data); }).catch((e) => { if (live) handleError(e); });
    return () => { live = false; };
  }, [user, handleError]);
  useEffect(() => {
    selectedRef.current = selected;
    if (!user || selected === null) return;
    let live = true;
    Promise.all([api<Message[]>(`me/messages?idol_number=${selected}`), api<Schedule[]>(`schedules?idol_number=${selected}`)])
      .then(([history, items]) => { if (live) { setMessages(history); setSchedules(items); } })
      .catch((e) => { if (live) handleError(e); });
    return () => { live = false; };
  }, [user, selected, handleError]);
  useEffect(() => { scrollRef.current?.scrollIntoView({ behavior: "smooth", block: "end" }); }, [messages, streamStatus]);
  useEffect(() => () => streamAbort.current?.abort(), []);

  async function authenticate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setError(""); setNotice(""); setBusy(true);
    try {
      if (mode === "signup") {
        await api("signup", { method: "POST", body: JSON.stringify({ login_id: loginId, password, nickname }) });
        setMode("login"); setPassword(""); setNotice("가입이 완료됐어요. 로그인하고 이야기를 시작해 보세요.");
      } else {
        await api("login", { method: "POST", body: JSON.stringify({ login_id: loginId, password }) });
        const me = await api<User>("me"); setUser(me); setPassword(""); setActivePanel("chat");
      }
    } catch (cause) { setError(cause instanceof Error ? cause.message : "다시 시도해 주세요."); }
    finally { setBusy(false); }
  }
  async function logout() {
    try { await api("logout", { method: "POST" }); streamAbort.current?.abort(); setUser(null); setSelected(null); setIdols([]); setMessages([]); setMemos([]); setError(""); setNotice("로그아웃했어요. 다음에 또 만나요!"); }
    catch (cause) { handleError(cause); }
  }
  async function sendMessage(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const text = input.trim(); if (!text || selected === null || sending) return;
    const idolNumber = selected;
    const controller = new AbortController(); streamAbort.current = controller;
    setError(""); setInput(""); setSending(true); setStreamStatus("답장을 기다리고 있어요");
    setMessages((old) => [...old, { role: "user", content: text, image_url: null, created_at: "" }, { role: "assistant", content: "", image_url: null, created_at: "" }]);
    try {
      const response = await fetch("/api/chat/stream", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ idol_number: idolNumber, message: text }), signal: controller.signal });
      if (!response.ok) { let detail = "대화를 보내지 못했어요."; try { const data = await response.json(); if (typeof data.detail === "string") detail = data.detail; } catch {} throw new ApiError(detail, response.status); }
      if (!response.body) throw new Error("답변을 받아오지 못했어요.");
      const reader = response.body.getReader(); const decoder = new TextDecoder(); let buffer = ""; let doneEvent = false;
      while (true) {
        const { value, done } = await reader.read(); buffer += decoder.decode(value, { stream: !done });
        const blocks = buffer.split(/\r?\n\r?\n/); buffer = blocks.pop() ?? "";
        for (const block of blocks) {
          const lines = block.split(/\r?\n/); const name = lines.find((line) => line.startsWith("event:"))?.slice(6).trim();
          const payload = lines.filter((line) => line.startsWith("data:")).map((line) => line.slice(5).trimStart()).join("\n");
          if (!name || !payload) continue;
          const data = JSON.parse(payload);
          if (name === "status") setStreamStatus(data.text);
          if (name === "token") { setStreamStatus(""); setMessages((old) => old.map((item, index) => index === old.length - 1 ? { ...item, content: item.content + data.text } : item)); }
          if (name === "done") { doneEvent = true; setMessages((old) => old.map((item, index) => index === old.length - 1 ? { ...item, image_url: data.image_url } : item)); }
        }
        if (done) break;
      }
      if (!doneEvent) throw new Error("답변이 중간에 끊겼어요. 다시 확인해 주세요.");
      const [history, latestMemos] = await Promise.all([api<Message[]>(`me/messages?idol_number=${idolNumber}`), api<Memo[]>("me/memos")]);
      if (selectedRef.current === idolNumber) setMessages(history);
      setMemos(latestMemos);
    } catch (cause) {
      if (controller.signal.aborted) return;
      setMessages((old) => old.filter((item, index) => !(index === old.length - 1 && item.role === "assistant" && !item.content)));
      handleError(cause);
    } finally { setSending(false); setStreamStatus(""); streamAbort.current = null; }
  }
  async function removeMemo(number: number) {
    setError(""); try { await api(`me/memos/${number}`, { method: "DELETE" }); setMemos((old) => old.filter((m) => m.memo_number !== number)); }
    catch (cause) { handleError(cause); }
  }
  async function createSchedule(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); if (selected === null) return;
    setBusy(true); setError(""); setNotice("");
    try {
      await api("manager/schedules", { method: "POST", body: JSON.stringify({ idol_number: selected, title: scheduleTitle, kind: scheduleKind, starts_at: `${scheduleDate}T${scheduleTime}` }) });
      setSchedules(await api<Schedule[]>(`schedules?idol_number=${selected}`)); setScheduleTitle(""); setNotice("새 일정이 등록됐어요.");
    } catch (cause) { handleError(cause); } finally { setBusy(false); }
  }
  const idol = idols.find((item) => item.idol_number === selected);
  const profileImage = imagePath(idol?.image_url ?? null);
  const currentMemos = memos.filter((memo) => memo.idol_number === selected);

  if (checking) return <main className="loading"><span className="spark">✦</span><p>별빛 우체국을 열고 있어요</p></main>;
  if (!user) return <main className="auth-shell"><section className="auth-art"><div className="auth-top"><span className="brand-mark">✳</span> STARLIGHT POST</div><div className="auth-copy"><span className="eyebrow light">A LITTLE CLOSER TO YOUR STAR</span><h1>오늘의 마음을<br /><em>별에게</em> 보내요.</h1><p>좋아하는 아이돌과 일상을 나누는<br />우리만의 작은 우체국</p><div className="art-orbit"><span>✦</span><span>✧</span><span>✺</span></div></div><span className="art-footer">MADE FOR YOUR EVERYDAY MOMENTS ✦</span></section><section className="auth-form-wrap"><div className="auth-form"><span className="eyebrow">WELCOME TO STARLIGHT</span><h2>{mode === "login" ? "다시 만나 반가워요" : "우리 처음 만나나요?"}</h2><p className="muted">{mode === "login" ? "로그인하고 별과의 이야기를 이어가세요." : "팬 계정을 만들고 첫 편지를 보내 보세요."}</p><div className="tabs"><button className={mode === "login" ? "active" : ""} onClick={() => { setMode("login"); setError(""); }}>로그인</button><button className={mode === "signup" ? "active" : ""} onClick={() => { setMode("signup"); setError(""); }}>회원가입</button></div>{notice && <p className="notice" role="status">{notice}</p>}{error && <p className="error" role="alert">{error}</p>}<form onSubmit={authenticate} className="form-stack"><label>아이디<input value={loginId} onChange={(e) => setLoginId(e.target.value)} placeholder="아이디를 입력해 주세요" required maxLength={20} autoComplete="username" /></label>{mode === "signup" && <label>닉네임<input value={nickname} onChange={(e) => setNickname(e.target.value)} placeholder="어떻게 불러 드릴까요?" required maxLength={20} /></label>}<label>비밀번호<input type="password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="비밀번호를 입력해 주세요" required maxLength={50} autoComplete={mode === "login" ? "current-password" : "new-password"} /></label><button className="primary wide" disabled={busy}>{busy ? "확인하고 있어요..." : mode === "login" ? "로그인하고 시작하기  ↗" : "회원가입하기  ↗"}</button></form><p className="auth-bottom">당신의 이야기가 별에게 닿기를 <span>✦</span></p></div></section></main>;

  return <main className="app-shell"><aside className="sidebar"><div className="brand"><span className="brand-mark">✳</span><div><strong>별빛 우체국</strong><small>STARLIGHT POST</small></div></div><div className="sidebar-label">YOUR SPACE <span>✦</span></div><button className={`nav-item ${activePanel === "chat" ? "current" : ""}`} onClick={() => { setActivePanel("chat"); setNotice(""); }}><span>✉</span> 나의 우체국 <b>↗</b></button>{user.role === "manager" && <button className={`nav-item ${activePanel === "schedule" ? "current" : ""}`} onClick={() => { setActivePanel("schedule"); setNotice(""); }}><span>▦</span> 일정 관리 <b>↗</b></button>}<div className="side-divider"/><div className="sidebar-label">MY STARS <span>{String(idols.length).padStart(2, "0")}</span></div><div className="idol-list">{idols.map((item, index) => <button disabled={sending} className={`idol-option ${selected === item.idol_number ? "selected" : ""}`} key={item.idol_number} onClick={() => { setMessages([]); setSchedules([]); setSelected(item.idol_number); setError(""); }}><span className="idol-dot">{item.name.slice(0, 1)}</span><span>{item.name}<small>{index === 0 ? "우리의 첫 번째 별" : "나의 빛나는 별"}</small></span><span className="idol-arrow">↗</span></button>)}</div><div className="side-note"><span>✧</span><p>작은 마음 하나가<br /><strong>반짝이는 이야기가 돼요.</strong></p></div><div className="sidebar-user"><div className="user-initial">{user.nickname.slice(0, 1)}</div><div><strong>{user.nickname}</strong><small>{user.role === "manager" ? "매니저" : "팬"}</small></div><button onClick={logout} aria-label="로그아웃" title="로그아웃">↪</button></div></aside><section className="workspace"><header className="topbar"><div className="breadcrumbs">MY SPACE <span>/</span> {activePanel === "chat" ? "나의 우체국" : "일정 관리"}</div><div className="top-right"><span className="status-dot"/> YOUR LITTLE UNIVERSE <button className="logout-mobile" onClick={logout}>로그아웃</button></div></header><div className="main-content"><div className="mobile-stars"><label htmlFor="mobile-idol">나의 아이돌</label><select id="mobile-idol" value={selected ?? ""} disabled={sending} onChange={(e) => { setMessages([]); setSchedules([]); setSelected(Number(e.target.value)); }}>{idols.map((item) => <option key={item.idol_number} value={item.idol_number}>{item.name}</option>)}</select>{user.role === "manager" && <button onClick={() => setActivePanel(activePanel === "chat" ? "schedule" : "chat")}>{activePanel === "chat" ? "일정 관리" : "대화로"}</button>}</div><div className="page-heading"><div><div className="eyebrow">A LITTLE NOTE FOR YOU <span>✦</span></div><h1>{activePanel === "chat" ? <>오늘도, <em>반가워요.</em></> : <>별의 일정을 <em>기록해요.</em></>}</h1><p>{activePanel === "chat" ? "좋아하는 별과 나만의 이야기를 나눠보세요." : "팬들과 함께할 반짝이는 순간을 알려 주세요."}</p></div><div className="heading-stamp">TO MY<br/><strong>STAR ✳</strong></div></div>{notice && <p className="notice" role="status">{notice}<button className="dismiss" onClick={() => setNotice("")} aria-label="닫기">×</button></p>}{error && <p className="error" role="alert">{error}<button className="dismiss" onClick={() => setError("")} aria-label="닫기">×</button></p>}{!idol ? <div className="empty-state">아직 만날 수 있는 아이돌이 없어요. 잠시 후 다시 확인해 주세요.</div> : activePanel === "schedule" && user.role === "manager" ? <div className="manager-grid"><section className="card manager-card"><div className="section-kicker">MAKE A MOMENT <span>01</span></div><h2>새로운 일정</h2><p className="muted">{idol.name}의 소식을 팬들에게 전해 주세요.</p><form className="form-stack" onSubmit={createSchedule}><label>일정 이름<input required maxLength={50} value={scheduleTitle} onChange={(e) => setScheduleTitle(e.target.value)} placeholder="예: 우리 같이 만나요" /></label><label>일정 종류<select value={scheduleKind} onChange={(e) => setScheduleKind(e.target.value)}><option>라이브 방송</option><option>팬미팅</option><option>신곡 공개</option></select></label><div className="form-row"><label>날짜<input required type="date" value={scheduleDate} onChange={(e) => setScheduleDate(e.target.value)} /></label><label>시간<input required type="time" value={scheduleTime} onChange={(e) => setScheduleTime(e.target.value)} /></label></div><p className="form-hint">입력한 날짜와 시간은 한국 시각이에요.</p><button className="primary" disabled={busy}>{busy ? "등록하고 있어요..." : "일정 등록하기 ↗"}</button></form></section><section className="card schedule-card"><div className="section-kicker">COMING UP <span>✦</span></div><h2>{idol.name}의 일정</h2><ScheduleList items={schedules} /></section></div> : <div className="dashboard"><div className="left-column"><section className="profile-card"><div className="profile-heading"><span>YOUR STAR</span><span>NO. {String(idol.idol_number).padStart(2, "0")}</span></div><div className="profile-center"><div className="portrait-ring">{profileImage ? <Image src={profileImage} alt={`${idol.name} 프로필`} width={115} height={115} unoptimized /> : <span>✦</span>}</div><div className="profile-spark spark-one">✧</div><div className="profile-spark spark-two">✳</div><h2>{idol.name}</h2><p>{idol.age}세 · {idol.personality}</p><span className="profile-tag">✦ &nbsp; MY STAR</span></div><div className="profile-bottom"><p>“{idol.catchphrase}”</p><span>{idol.world}</span><small>좋아하는 것 · {idol.likes}</small></div></section><section className="card schedule-card"><div className="section-kicker">SAVE THE DATE <span>↗</span></div><h2>다가오는 일정</h2><ScheduleList items={schedules} /></section></div><div className="right-column"><section className="card chat-card"><div className="card-head"><div><div className="section-kicker">OUR LITTLE CONVERSATION <span>✦</span></div><h2>{idol.name}에게 보내는 편지</h2><p>소소한 하루부터 마음속 이야기까지 자유롭게 나눠요.</p></div><div className="chat-icon">✉</div></div><div className="chat-body" aria-live="polite">{messages.length === 0 && <div className="chat-empty"><span>✧</span><strong>아직 주고받은 편지가 없어요</strong><p>{idol.name}에게 첫 인사를 건네 볼까요?</p></div>}{messages.map((item, index) => <div className={`message-row ${item.role === "user" ? "mine" : "theirs"}`} key={`${index}-${item.role}`}><div className="message-meta">{item.role === "user" ? "나" : idol.name} {item.created_at && <span>· {dateText(item.created_at)}</span>}</div><div className="bubble">{item.content || (sending && index === messages.length - 1 ? "답장을 쓰고 있어요..." : "")}{imagePath(item.image_url) && <Image src={imagePath(item.image_url)!} alt="아이돌이 보낸 사진" className="chat-photo" width={260} height={260} unoptimized />}</div></div>)}{streamStatus && <div className="stream-status">✦ {streamStatus}</div>}<div ref={scrollRef}/></div><form className="chat-compose" onSubmit={sendMessage}><input aria-label="대화 내용" value={input} onChange={(e) => setInput(e.target.value)} placeholder={`${idol.name}에게 하고 싶은 말을 적어 주세요`} maxLength={500} disabled={sending} /><button className="send-button" disabled={sending || !input.trim()} aria-label="대화 보내기">↗</button></form><div className="compose-note"><span>따뜻한 말 한마디가 큰 힘이 돼요</span><span>{input.length} / 500</span></div></section><section className="card memo-card"><div className="memo-title"><div><div className="section-kicker">LITTLE THINGS ABOUT YOU <span>✦</span></div><h2>별이 기억하는 나</h2><p>{idol.name}이 소중히 간직한 이야기예요.</p></div><span className="memo-icon">✳</span></div>{currentMemos.length === 0 ? <div className="memo-empty">아직 기록된 기억이 없어요. 함께 이야기를 쌓아가요.</div> : <ul className="memo-list">{currentMemos.map((memo) => <li key={memo.memo_number}><span>✦</span><p>{memo.content}</p><button onClick={() => removeMemo(memo.memo_number)} aria-label="메모 삭제">삭제</button></li>)}</ul>}</section></div></div>}<footer>MADE WITH A LITTLE STARDUST <span>✦</span> <span>너와 나의 이야기는 계속돼요</span></footer></div></section></main>;
}

function ScheduleList({ items }: { items: Schedule[] }) {
  if (!items.length) return <p className="list-empty">아직 등록된 일정이 없어요.<br />새로운 소식을 기다려 주세요.</p>;
  return <div className="schedule-list">{items.map((item) => <div className="schedule-item" key={item.schedule_number}><div className="schedule-date"><b>{item.starts_at.slice(8, 10)}</b><span>{item.starts_at.slice(0, 7).replace("-", ".")}</span></div><div><strong>{item.title}</strong><p>{item.kind} · {dateText(item.starts_at)}</p></div></div>)}</div>;
}
