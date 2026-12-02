import { NextRequest, NextResponse } from "next/server";

const PUBLIC_ADMIN_PAGES = new Set(["/admin/login", "/admin/signup"]);
const PUBLIC_ADMIN_APIS = new Set([
  "/api/admin/auth/signin",
  "/api/admin/auth/signup",
]);

function isAdminPage(pathname: string) {
  return pathname === "/admin" || pathname.startsWith("/admin/");
}

function isAdminApi(pathname: string) {
  return pathname.startsWith("/api/admin/");
}

function pathMatches(pathname: string, base: string) {
  return pathname === base || pathname.startsWith(`${base}/`);
}

function isProtectedCustomerPage(pathname: string) {
  return (
    pathMatches(pathname, "/customer") ||
    pathMatches(pathname, "/store/cart") ||
    pathMatches(pathname, "/store/checkout") ||
    pathMatches(pathname, "/booking") ||
    pathMatches(pathname, "/consultation/schedule") ||
    pathMatches(pathname, "/packages/schedule")
  );
}

function redirectToLogin(request: NextRequest, loginPath: string) {
  const loginUrl = request.nextUrl.clone();
  loginUrl.pathname = loginPath;
  loginUrl.search = "";
  const next = `${request.nextUrl.pathname}${request.nextUrl.search}`;
  loginUrl.searchParams.set("next", next);
  return NextResponse.redirect(loginUrl);
}

export function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;

  if (isAdminPage(pathname) || isAdminApi(pathname)) {
    if (PUBLIC_ADMIN_PAGES.has(pathname) || PUBLIC_ADMIN_APIS.has(pathname)) {
      return NextResponse.next();
    }

    const adminToken = request.cookies.get("admin_token")?.value;
    if (adminToken) {
      return NextResponse.next();
    }

    if (isAdminApi(pathname)) {
      return NextResponse.json(
        { success: false, message: "Authentication required" },
        { status: 401 },
      );
    }

    return redirectToLogin(request, "/admin/login");
  }

  if (isProtectedCustomerPage(pathname)) {
    const userToken = request.cookies.get("user_token")?.value;
    if (userToken) {
      return NextResponse.next();
    }
    return redirectToLogin(request, "/login");
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    "/admin",
    "/admin/:path*",
    "/customer",
    "/customer/:path*",
    "/store/cart",
    "/store/cart/:path*",
    "/store/checkout",
    "/store/checkout/:path*",
    "/booking",
    "/booking/:path*",
    "/consultation/schedule",
    "/consultation/schedule/:path*",
    "/packages/schedule",
    "/packages/schedule/:path*",
  ],
};
