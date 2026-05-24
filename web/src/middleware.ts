import { NextResponse, type NextRequest } from 'next/server'
import { updateSession } from '@/utils/supabase/middleware'
import { createServerClient, type CookieOptions } from '@supabase/ssr'

export async function middleware(request: NextRequest) {
    // Check if Supabase keys are defined before continuing
    if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY) {
        return new NextResponse(
            `<html>
                <body style="font-family: sans-serif; background: #09090b; color: #ef4444; display: flex; flex-direction: column; align-items: center; justify-content: center; height: 100vh; margin: 0; padding: 1rem;">
                    <div style="background: #18181b; padding: 2rem; border-radius: 1rem; border: 1px solid #27272a; max-width: 500px; text-align: center; box-shadow: 0 10px 15px -3px rgba(0, 0, 0, 0.3);">
                        <h1 style="color: #f43f5e; margin-top: 0; margin-bottom: 1rem; font-size: 1.5rem; font-weight: 700;">Configuration Required</h1>
                        <p style="color: #a1a1aa; line-height: 1.5; font-size: 0.95rem; margin-bottom: 1rem;">Your Supabase credentials are missing. Please create a <code>.env.local</code> file in the <code>web</code> directory and define the following variables:</p>
                        <pre style="background: #09090b; color: #38bdf8; padding: 1rem; border-radius: 0.5rem; text-align: left; font-family: monospace; overflow-x: auto; font-size: 0.85rem; border: 1px solid #27272a; margin: 1rem 0;">
NEXT_PUBLIC_SUPABASE_URL=your_supabase_url_here
NEXT_PUBLIC_SUPABASE_ANON_KEY=your_supabase_anon_key_here
                        </pre>
                        <p style="color: #71717a; font-size: 0.8rem; margin-top: 1rem; margin-bottom: 0;">Refer to <code>.env.example</code> or the project README for setup instructions.</p>
                    </div>
                </body>
            </html>`,
            {
                headers: { 'content-type': 'text/html' }
            }
        )
    }

    // 1. Maintain Supabase session hook
    const { response, supabase } = await updateSession(request)


    // 2. Check Authentication
    const { data: { user } } = await supabase.auth.getUser()
    const path = request.nextUrl.pathname

    // Public Paths (No auth required)
    const isPublicPath = path === '/' || path.startsWith('/login') || path.startsWith('/signup') || path.startsWith('/pricing') || path.startsWith('/auth')

    if (!user && !isPublicPath) {
        return NextResponse.redirect(new URL('/login', request.url))
    }

    if (user) {
        // If logged in user tries to visit a public path, push them to dashboard
        if (isPublicPath && !path.startsWith('/auth')) {
            // We must determine WHICH dashboard based on their role
            const { data: roleData } = await supabase.from('user_roles').select('role').eq('id', user.id).single()
            const role = roleData?.role || 'customer'

            if (role === 'supreme_admin') return NextResponse.redirect(new URL('/supreme/dashboard', request.url))
            if (role === 'admin') return NextResponse.redirect(new URL('/admin/dashboard', request.url))
            return NextResponse.redirect(new URL('/dashboard', request.url))
        }

        // Role-based Path Protection
        const { data: roleData } = await supabase.from('user_roles').select('role').eq('id', user.id).single()
        const role = roleData?.role || 'customer'

        // Tenant constraints (Customer role)
        if (role === 'customer' && (path.startsWith('/admin') || path.startsWith('/supreme'))) {
            return NextResponse.redirect(new URL('/dashboard', request.url))
        }

        // Admin constraints
        if (role === 'admin' && path.startsWith('/supreme')) {
            return NextResponse.redirect(new URL('/admin/dashboard', request.url))
        }
    }

    return response
}

export const config = {
    matcher: [
        /*
         * Match all request paths except for the ones starting with:
         * - _next/static (static files)
         * - _next/image (image optimization files)
         * - favicon.ico (favicon file)
         * Feel free to modify this pattern to include more paths.
         */
        '/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)',
    ],
}
