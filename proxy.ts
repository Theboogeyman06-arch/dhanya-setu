import { createServerClient } from "@supabase/ssr"
import { NextResponse, type NextRequest } from "next/server"

const WORKSPACE_PREFIXES = [
  "/dashboard",
  "/transactions",
  "/farmers",
  "/disputes",
  "/payments",
  "/centres",
  "/policies",
  "/grievances",
  "/settings",
  "/admin",
]

export async function proxy(request: NextRequest) {
  let supabaseResponse = NextResponse.next({
    request,
  })

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll()
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) =>
            request.cookies.set(name, value)
          )
          supabaseResponse = NextResponse.next({
            request,
          })
          cookiesToSet.forEach(({ name, value, options }) =>
            supabaseResponse.cookies.set(name, value, options)
          )
        },
      },
    }
  )

  const {
    data: { user },
  } = await supabase.auth.getUser()

  const pathname = request.nextUrl.pathname

  // Public grievance status tracker does not require auth
  const isPublicGrievanceTrack = pathname.startsWith("/grievances/track/")

  const isFarmerProtected =
    pathname === "/farmer" ||
    (pathname.startsWith("/farmer/") && pathname !== "/farmer/login")

  if (isFarmerProtected && !user) {
    const farmerLoginUrl = request.nextUrl.clone()
    farmerLoginUrl.pathname = "/farmer/login"
    farmerLoginUrl.searchParams.set("next", pathname)
    return NextResponse.redirect(farmerLoginUrl)
  }

  const isWorkspaceProtected =
    !isPublicGrievanceTrack &&
    WORKSPACE_PREFIXES.some(
      (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`)
    )

  if (isWorkspaceProtected && !user) {
    const loginUrl = request.nextUrl.clone()
    loginUrl.pathname = "/login"
    loginUrl.searchParams.set("next", pathname)
    return NextResponse.redirect(loginUrl)
  }

  return supabaseResponse
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)",
  ],
}
