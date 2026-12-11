import { NextResponse, type NextRequest } from "next/server";

const PUBLICAS = ["/login", "/registro", "/recuperar", "/redefinir", "/manifest.webmanifest", "/sw.js", "/icon", "/offline.html"];

export function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;
  if (PUBLICAS.some((p) => pathname.startsWith(p))) return NextResponse.next();
  if (!req.cookies.get("lex_session")) {
    const url = req.nextUrl.clone();
    url.pathname = "/login";
    url.search = pathname !== "/" ? `?next=${encodeURIComponent(pathname)}` : "";
    return NextResponse.redirect(url);
  }
  return NextResponse.next();
}

export const config = { matcher: ["/((?!_next|favicon.ico|uploads|api/health).*)"] };
