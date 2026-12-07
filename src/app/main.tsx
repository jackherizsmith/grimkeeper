import { useEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { Storyteller } from './Storyteller'
import { Player } from './Player'
import { Token, stTokenKey, teamClass } from './ui'
import { BY_ID, SCRIPTS } from '../shared/characters'
import './styles.css'

interface Me {
  user: { email: string; name: string } | null
  games: { code: string; createdAt: number; phase: string; scriptName: string; seats: number; dayNumber: number; nightNumber: number }[]
}

const phaseText = (g: Me['games'][number]) =>
  g.phase === 'lobby' ? 'Setting up' : g.phase === 'night' ? `Night ${g.nightNumber}` : g.phase === 'day' ? `Day ${g.dayNumber}` : 'Game over'

function Home() {
  const [me, setMe] = useState<Me | null>(null)
  const [error, setError] = useState(new URLSearchParams(location.search).get('signin') === 'failed' ? 'Sign-in did not work. Try again.' : '')
  const [isCreating, setIsCreating] = useState(false)

  const load = async () => {
    const data = (await (await fetch('/api/me')).json()) as Me
    if (data.user) {
      const known = new Set(data.games.map((g) => g.code))
      const local = Object.keys(localStorage).filter((k) => k.startsWith('gk:st:')).map((k) => k.slice(6)).filter((c) => !known.has(c))
      const claimed = await Promise.all(local.map((c) => fetch(`/api/games/${c}/claim`, { method: 'POST', body: JSON.stringify({ stToken: localStorage.getItem(stTokenKey(c)) }) }).then((r) => r.ok)))
      if (claimed.some(Boolean)) return load()
    }
    setMe(data)
  }

  useEffect(() => { load() }, [])

  const create = async () => {
    setIsCreating(true)
    const response = await fetch('/api/games', { method: 'POST' })
    const data = (await response.json()) as { code: string; stToken: string; error?: string }
    if (!response.ok) {
      setError(data.error ?? 'Could not create a game')
      setIsCreating(false)
      return
    }
    localStorage.setItem(stTokenKey(data.code), data.stToken)
    location.href = `/st/${data.code}`
  }

  const signOut = () => {
    for (const k of Object.keys(localStorage)) if (k.startsWith('gk:st:')) localStorage.removeItem(k)
  }

  const forget = async (code: string) => {
    if (!confirm(`Remove game ${code} from your list? Players in it are not affected.`)) return
    await fetch(`/api/games/${code}/forget`, { method: 'POST' })
    localStorage.removeItem(stTokenKey(code))
    load()
  }

  return (
    <main className="home">
      <div>
        <h1 className="wordmark">Grimkeeper</h1>
        <p className="muted tagline">For playing Blood on the Clocktower</p>
      </div>
      {me && !me.user && (
        <div className="card">
          <h2>Are you a player?</h2>
          <p>You don't need an account.</p>
          <SampleCharacter />
        </div>
      )}
      <div className="card">
        <h2>{me?.user ? 'Storyteller' : 'Are you a Storyteller?'}</h2>
        {!me && <p className="muted">Loading…</p>}
        {me && !me.user && (
          <>
            <a className="button primary wide" href="/auth/google">Sign in with Google</a>
          </>
        )}
        {me?.user && (
          <>
            <p className="muted small">Signed in as {me.user.email} · <a href="/auth/logout" onClick={signOut}>Sign out</a></p>
            <button className="primary wide" onClick={create} disabled={isCreating} type="button">{isCreating ? 'Creating…' : 'Start a new game'}</button>
            {me.games.length > 0 && (
              <div className="stack">
                <h3>Your games</h3>
                {me.games.map((g) => (
                  <div key={g.code} className="row-between game-row">
                    <a href={`/st/${g.code}`}><strong>{g.code}</strong> <span className="muted small">{g.scriptName || 'No script'} · {g.seats} seats · {phaseText(g)} · {new Date(g.createdAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}</span></a>
                    <button type="button" className="ghost small" onClick={() => forget(g.code)}>Remove</button>
                  </div>
                ))}
              </div>
            )}
          </>
        )}
        {error && <p className="error">{error}</p>}
      </div>
    </main>
  )
}

const SEEN_KEY = 'gk:sample-seen'

function nextSampleId(currentId?: string) {
  const ids = SCRIPTS.find((x) => x.id === 'tb')!.characterIds
  const seen: string[] = JSON.parse(sessionStorage.getItem(SEEN_KEY) ?? '[]')
  const unseen = ids.filter((id) => !seen.includes(id))
  const pool = unseen.length ? unseen : ids.filter((id) => id !== currentId)
  const id = pool[Math.floor(Math.random() * pool.length)]
  sessionStorage.setItem(SEEN_KEY, JSON.stringify(unseen.length ? [...seen, id] : [id]))
  return id
}

function SampleCharacter() {
  const [id, setId] = useState(() => nextSampleId())
  const ch = BY_ID[id]
  const isEvil = ch.team === 'minion' || ch.team === 'demon'
  return (
    <div className="stack">
      <div className="row-between">
        <span className="muted small">Example character:</span>
        <button type="button" className="ghost small" aria-label="Show another character" onClick={() => setId(nextSampleId(id))}>↻ Another</button>
      </div>
      <div className={`character-card sample-character ${teamClass(ch.team)}`}>
        <Token characterId={ch.id} size="md" />
        <div>
          <div className="eyebrow">You are the</div>
          <h2 className="character-title">{ch.name}</h2>
          <div className={`alignment alignment-${isEvil ? 'evil' : 'good'}`}>{isEvil ? 'Evil' : 'Good'}</div>
        </div>
        <p className="ability large">{ch.ability}</p>
      </div>
    </div>
  )
}

function App() {
  const [, kind, code] = location.pathname.split('/')
  if (kind === 'st' && code) return <Storyteller code={code.toUpperCase()} />
  if (kind === 'play' && code) return <Player code={code.toUpperCase()} />
  return <Home />
}

createRoot(document.getElementById('root')!).render(<App />)
