export interface AuthEnv {
  GOOGLE_CLIENT_ID?: string
  GOOGLE_CLIENT_SECRET?: string
  SESSION_SECRET?: string
  DEV_LOGIN?: string
}

export interface Session {
  sub: string
  email: string
  name: string
  exp: number
}

const SESSION_COOKIE = 'gk_session'
const STATE_COOKIE = 'gk_oauth_state'
const SESSION_DAYS = 30

const encoder = new TextEncoder()
const toBase64Url = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
const fromBase64Url = (text: string) => Uint8Array.from(atob(text.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0))

const hmacKey = (secret: string) => crypto.subtle.importKey('raw', encoder.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign', 'verify'])

async function sign(secret: string, payload: string) {
  return toBase64Url(new Uint8Array(await crypto.subtle.sign('HMAC', await hmacKey(secret), encoder.encode(payload))))
}

function readCookie(request: Request, name: string) {
  const header = request.headers.get('cookie') ?? ''
  return header.split(';').map((p) => p.trim().split('=')).find(([k]) => k === name)?.[1] ?? null
}

function cookie(request: Request, name: string, value: string, maxAge: number) {
  const isSecure = new URL(request.url).protocol === 'https:'
  return `${name}=${value}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge}${isSecure ? '; Secure' : ''}`
}

const redirect = (location: string, cookies: string[] = []) => {
  const headers = new Headers({ location })
  for (const c of cookies) headers.append('set-cookie', c)
  return new Response(null, { status: 302, headers })
}

async function startSession(request: Request, env: AuthEnv, user: Omit<Session, 'exp'>) {
  const session: Session = { ...user, exp: Date.now() + SESSION_DAYS * 86400000 }
  const payload = toBase64Url(encoder.encode(JSON.stringify(session)))
  const value = `${payload}.${await sign(env.SESSION_SECRET!, payload)}`
  return redirect('/', [cookie(request, SESSION_COOKIE, value, SESSION_DAYS * 86400), cookie(request, STATE_COOKIE, '', 0)])
}

export async function readSession(request: Request, env: AuthEnv): Promise<Session | null> {
  const value = readCookie(request, SESSION_COOKIE)
  if (!value || !env.SESSION_SECRET) return null
  const [payload, signature] = value.split('.')
  if (!payload || !signature) return null
  try {
    if (!(await crypto.subtle.verify('HMAC', await hmacKey(env.SESSION_SECRET), fromBase64Url(signature), encoder.encode(payload)))) return null
  } catch {
    return null
  }
  const session = JSON.parse(new TextDecoder().decode(fromBase64Url(payload))) as Session
  return session.exp > Date.now() ? session : null
}

export async function handleAuth(request: Request, env: AuthEnv, path: string): Promise<Response> {
  const url = new URL(request.url)
  const callback = `${url.origin}/auth/callback`

  if (path === 'logout') return redirect('/', [cookie(request, SESSION_COOKIE, '', 0)])

  if (path === 'dev') {
    if (env.DEV_LOGIN !== '1' || !env.SESSION_SECRET) return new Response('Not found', { status: 404 })
    const email = url.searchParams.get('email') || 'storyteller@example.com'
    return startSession(request, env, { sub: `dev:${email}`, email, name: email.split('@')[0] })
  }

  if (!env.GOOGLE_CLIENT_ID || !env.GOOGLE_CLIENT_SECRET || !env.SESSION_SECRET) return new Response('Sign-in is not set up yet.', { status: 503 })

  if (path === 'google') {
    const state = toBase64Url(crypto.getRandomValues(new Uint8Array(16)))
    const params = new URLSearchParams({ client_id: env.GOOGLE_CLIENT_ID, redirect_uri: callback, response_type: 'code', scope: 'openid email profile', state, prompt: 'select_account' })
    return redirect(`https://accounts.google.com/o/oauth2/v2/auth?${params}`, [cookie(request, STATE_COOKIE, state, 600)])
  }

  if (path === 'callback') {
    const state = url.searchParams.get('state')
    const code = url.searchParams.get('code')
    if (!code || !state || state !== readCookie(request, STATE_COOKIE)) return redirect('/?signin=failed')
    const response = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ code, client_id: env.GOOGLE_CLIENT_ID, client_secret: env.GOOGLE_CLIENT_SECRET, redirect_uri: callback, grant_type: 'authorization_code' }),
    })
    if (!response.ok) return redirect('/?signin=failed')
    const { id_token } = (await response.json()) as { id_token?: string }
    // The id_token came straight from Google's token endpoint over TLS, so its signature needs no separate check:
    // https://developers.google.com/identity/openid-connect/openid-connect#obtainuserinfo
    const claims = id_token ? (JSON.parse(new TextDecoder().decode(fromBase64Url(id_token.split('.')[1]))) as { sub: string; email: string; email_verified: boolean; name?: string; aud: string; iss: string }) : null
    const isValid = claims && claims.aud === env.GOOGLE_CLIENT_ID && ['accounts.google.com', 'https://accounts.google.com'].includes(claims.iss) && claims.email_verified
    if (!claims || !isValid) return redirect('/?signin=failed')
    return startSession(request, env, { sub: claims.sub, email: claims.email, name: claims.name ?? claims.email })
  }

  return new Response('Not found', { status: 404 })
}
