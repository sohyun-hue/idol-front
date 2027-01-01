import { cookies } from "next/headers";
import { NextRequest, NextResponse } from "next/server";

const COOKIE = "idol_session";
const imagePath = /^(profiles|photos)\/[a-zA-Z0-9_-]+\.(png|jpg|jpeg|webp)$/;

function allowed(method: string, path: string): boolean {
  if (method === "GET") return ["me", "idols", "schedules", "me/messages", "me/memos"].includes(path) || /^idols\/\d+$/.test(path) || imagePath.test(path);
  if (method === "POST") return ["login", "signup", "logout", "chat/stream", "manager/schedules"].includes(path);
  return method === "DELETE" && /^me\/memos\/\d+$/.test(path);
}

async function handle(request: NextRequest, context: { params: Promise<{ path: string[] }> }) {
  const { path: segments } = await context.params;
  const path = segments.join("/");
  if (!allowed(request.method, path)) return NextResponse.json({ detail: "요청을 찾을 수 없습니다." }, { status: 404 });
  if (request.method !== "GET") {
    const origin = request.headers.get("origin");
    if (!origin || origin !== request.nextUrl.origin) return NextResponse.json({ detail: "요청 출처를 확인해 주세요." }, { status: 403 });
  }
  const jar = await cookies();
  if (path === "logout") {
    jar.delete(COOKIE);
    return NextResponse.json({ ok: true });
  }
  const apiUrl = process.env.API_URL;
  const apiKey = process.env.SERVICE_API_KEY;
  if (!apiUrl || !apiKey) return NextResponse.json({ detail: "서버 연결 설정을 확인해 주세요." }, { status: 503 });
  const token = jar.get(COOKIE)?.value;
  const needsLogin = path === "me" || path.startsWith("me/") || path.startsWith("manager/") || path === "chat/stream";
  if (needsLogin && !token) return NextResponse.json({ detail: "로그인이 필요합니다." }, { status: 401 });
  const headers = new Headers();
  if (token) headers.set("Authorization", `Bearer ${token}`);
  if (path === "chat/stream" || path === "me/messages" || path.startsWith("manager/")) headers.set("X-API-Key", apiKey);
  let body: string | undefined;
  if (request.method === "POST") {
    headers.set("Content-Type", "application/json");
    body = await request.text();
    if (body.length > 4096) return NextResponse.json({ detail: "입력이 너무 깁니다." }, { status: 413 });
  }
  const search = path === "schedules" || path === "me/messages" ? request.nextUrl.search : "";
  try {
    const upstream = await fetch(`${apiUrl.replace(/\/$/, "")}/${path}${search}`, { method: request.method, headers, body, cache: "no-store", redirect: "error", signal: request.signal });
    if ([502, 503, 504].includes(upstream.status)) {
      return NextResponse.json({ detail: "챗봇 서버에 연결할 수 없습니다. 잠시 후 다시 시도해 주세요." }, { status: 503 });
    }
    if (path === "login" && upstream.ok) {
      const data = await upstream.json();
      if (typeof data.token !== "string") return NextResponse.json({ detail: "로그인 응답을 확인할 수 없습니다." }, { status: 502 });
      jar.set(COOKIE, data.token, { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/", maxAge: 3600 });
      return NextResponse.json({ ok: true });
    }
    if (upstream.status === 401 && needsLogin) {
      // A bad service key is a server configuration error, not an expired login.
      if (path !== "me") {
        const me = await fetch(`${apiUrl.replace(/\/$/, "")}/me`, { headers: { Authorization: `Bearer ${token}` }, cache: "no-store", signal: request.signal });
        if (me.ok) return NextResponse.json({ detail: "서버 인증 설정을 확인해 주세요." }, { status: 502 });
      }
      jar.delete(COOKIE);
      return NextResponse.json({ detail: "로그인이 만료되었습니다. 다시 로그인해 주세요." }, { status: 401 });
    }
    const responseHeaders = new Headers({ "Cache-Control": "no-store" });
    const contentType = upstream.headers.get("content-type");
    if (contentType) responseHeaders.set("Content-Type", contentType);
    responseHeaders.set("X-Content-Type-Options", "nosniff");
    return new Response(upstream.body, { status: upstream.status, headers: responseHeaders });
  } catch {
    return NextResponse.json({ detail: "챗봇 서버에 연결할 수 없습니다. 잠시 후 다시 시도해 주세요." }, { status: 503 });
  }
}

export const GET = handle;
export const POST = handle;
export const DELETE = handle;
