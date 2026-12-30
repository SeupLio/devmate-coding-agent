import { NextResponse, type NextRequest } from 'next/server'

/**
 * Production security middleware:
 *  1. Attaches standard hardening headers on all responses.
 *  2. Enforces optional `DEVMATE_ACCESS_TOKEN` gate on mutating API routes
 *     when deployed on the public internet (zero-cost protection against API quota abuse).
 */
const PROTECTED_PREFIXES = ['/api/agent', '/api/approvals', '/api/eval', '/api/review']

function applySecurityHeaders(res: NextResponse): NextResponse {
  res.headers.set('X-Content-Type-Options', 'nosniff')
  res.headers.set('X-Frame-Options', 'SAMEORIGIN')
  res.headers.set('Referrer-Policy', 'strict-origin-when-cross-origin')
  res.headers.set('Permissions-Policy', 'camera=(), microphone=(), geolocation=()')
  return res
}

export function middleware(req: NextRequest) {
  const token = process.env.DEVMATE_ACCESS_TOKEN?.trim()
  const { pathname } = req.nextUrl

  if (token && req.method !== 'GET' && req.method !== 'HEAD') {
    const isProtected =
      PROTECTED_PREFIXES.some((p) => pathname.startsWith(p)) ||
      pathname.startsWith('/api/workspace/') ||
      (pathname.startsWith('/api/sessions') && req.method === 'DELETE')

    if (isProtected) {
      const auth = req.headers.get('authorization')
      const bearer = auth?.startsWith('Bearer ') ? auth.slice(7).trim() : ''
      const headerToken = req.headers.get('x-devmate-token')?.trim() ?? ''
      const cookieToken = req.cookies.get('devmate_token')?.value?.trim() ?? ''
      if (bearer !== token && headerToken !== token && cookieToken !== token) {
        return applySecurityHeaders(
          NextResponse.json(
            { error: '未授权：当前实例启用了 DEVMATE_ACCESS_TOKEN 访问保护' },
            { status: 401 },
          ),
        )
      }
    }
  }

  return applySecurityHeaders(NextResponse.next())
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico).*)'],
}
