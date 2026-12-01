import { NextResponse, type NextRequest } from "next/server";
import { createServerClient } from "@supabase/ssr";
import { getSupabaseConfig, hasSupabaseConfig } from "@/src/lib/supabase/config";

const protectedPaths = [
  "/",
  "/home-dashboard",
  "/profile",
  "/tasks",
  "/task-creation",
  "/task-detail",
  "/task-kanban",
  "/tasks-calendar",
  "/tasks-search",
  "/focus-home",
  "/focus-stats",
  "/focus-session-setup",
  "/focus-active-session",
  "/focus-session-complete",
  "/settings",
  "/ai-chat",
  "/analytics",
  "/goals-milestones",
  "/habits-tracker",
  "/tasks-inbox",
  "/profile-edit",
  "/notifications-settings",
];

export async function proxy(request: NextRequest) {
  const response = NextResponse.next({
    request: {
      headers: request.headers,
    },
  });

  const pathname = request.nextUrl.pathname;
  const isPublicPath =
    pathname === "/Login" ||
    pathname === "/create-account" ||
    pathname === "/forgot-password" ||
    pathname === "/auth/callback" ||
    pathname.startsWith("/_next") ||
    pathname.startsWith("/api") ||
    pathname.startsWith("/static");

  if (isPublicPath) {
    return response;
  }

  const protectedPath = protectedPaths.some(
    (path) => pathname === path || pathname.startsWith(`${path}/`),
  );

  if (!protectedPath) {
    return response;
  }

  if (!hasSupabaseConfig()) {
    const redirectUrl = new URL("/Login", request.url);
    redirectUrl.searchParams.set("next", pathname);
    redirectUrl.searchParams.set("error", "supabase_config");
    return NextResponse.redirect(redirectUrl);
  }

  const { url, key } = getSupabaseConfig();
  const supabase = createServerClient(url, key, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet) {
        cookiesToSet.forEach(({ name, value, options }) => {
          response.cookies.set({ name, value, ...options });
        });
      },
    },
  });

  const { data } = await supabase.auth.getUser();
  if (!data.user) {
    const redirectUrl = new URL("/Login", request.url);
    redirectUrl.searchParams.set("next", pathname);
    return NextResponse.redirect(redirectUrl);
  }

  return response;
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)",
  ],
};
