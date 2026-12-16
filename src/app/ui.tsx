import { useEffect, useRef, useState, type ReactNode } from 'react'
import QRCode from 'qrcode'
import { BY_ID, ICONS, TEAM_LABEL, type Team } from '../shared/characters'
import { DISTRIBUTION, type Action, type PlayerAction, type View } from '../shared/game'

export const stTokenKey = (code: string) => `gk:st:${code}`
const playerTokenKey = (code: string) => `gk:player:${code}`
export const readPlayerToken = (code: string) => sessionStorage.getItem(playerTokenKey(code)) ?? localStorage.getItem(playerTokenKey(code))
export const savePlayerToken = (code: string, token: string) => {
  sessionStorage.setItem(playerTokenKey(code), token)
  localStorage.setItem(playerTokenKey(code), token)
}
export const clearPlayerToken = (code: string) => {
  sessionStorage.removeItem(playerTokenKey(code))
  localStorage.removeItem(playerTokenKey(code))
}

type Status = 'connecting' | 'open' | 'closed' | 'kicked' | 'missing'

export function useGame<T extends View>(code: string, token: string | null) {
  const [view, setView] = useState<T | null>(null)
  const [status, setStatus] = useState<Status>('connecting')
  const [rejection, setRejection] = useState<string | null>(null)
  const socket = useRef<WebSocket | null>(null)

  useEffect(() => {
    if (!token) return
    let isStopped = false
    let retry = 0
    let ping: ReturnType<typeof setInterval>
    const connect = () => {
      const protocol = location.protocol === 'https:' ? 'wss' : 'ws'
      const ws = new WebSocket(`${protocol}://${location.host}/api/games/${code}/ws?token=${token}`)
      socket.current = ws
      setStatus('connecting')
      ws.onopen = () => {
        retry = 0
        setStatus('open')
        ping = setInterval(() => ws.readyState === 1 && ws.send(JSON.stringify({ type: 'ping' })), 25000)
      }
      ws.onmessage = (e) => {
        const message = JSON.parse(e.data)
        if (message.type === 'view') setView(message.view)
        if (message.type === 'rejected') setRejection(message.message)
        if (message.type === 'kicked') {
          isStopped = true
          setStatus('kicked')
        }
      }
      ws.onclose = (e) => {
        clearInterval(ping)
        if (isStopped) return
        if (e.code === 1006 && retry > 3) setStatus('missing')
        else setStatus('closed')
        retry += 1
        setTimeout(connect, Math.min(8000, 500 * 2 ** retry))
      }
    }
    connect()
    const onVisible = () => document.visibilityState === 'visible' && socket.current?.readyState === 3 && connect()
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      isStopped = true
      clearInterval(ping)
      document.removeEventListener('visibilitychange', onVisible)
      socket.current?.close()
    }
  }, [code, token])

  const send = (action: Action) => socket.current?.readyState === 1 && socket.current.send(JSON.stringify({ type: 'action', action }))
  const sendPlayer = (playerAction: PlayerAction) => socket.current?.readyState === 1 && socket.current.send(JSON.stringify({ type: 'playerAction', playerAction }))
  return { view, status, send, sendPlayer, rejection, clearRejection: () => setRejection(null) }
}

export function StatusDot({ status }: { status: Status }) {
  const label = status === 'open' ? 'Live' : status === 'connecting' ? 'Connecting' : 'Reconnecting'
  return <span className={`status status-${status}`}>{label}</span>
}

export const teamClass = (team: Team | undefined) => `team-${team ?? 'none'}`

export function Token({ characterId, size = 'md', isDead, label, team }: { characterId: string | null; size?: 'sm' | 'md' | 'lg'; isDead?: boolean; label?: string; team?: Team }) {
  const ch = BY_ID[characterId ?? '']
  return (
    <span className={`token token-${size} ${teamClass(ch?.team ?? team)} ${isDead ? 'is-dead' : ''}`} title={ch?.name}>
      <span className={label === undefined ? 'token-icon' : 'token-initials'}>{label ?? ICONS[characterId ?? ''] ?? '?'}</span>
    </span>
  )
}

function CharacterLine({ characterId, children }: { characterId: string; children?: ReactNode }) {
  const ch = BY_ID[characterId]
  if (!ch) return null
  return (
    <div className="character-line">
      <Token characterId={characterId} size="sm" />
      <div>
        <div className={`character-name ${teamClass(ch.team)}`}>{ch.name}</div>
        <div className="ability">{ch.ability}</div>
        {children}
      </div>
    </div>
  )
}

export function ScriptSheet({ characterIds, fabledIds = [], travellerIds = [], playerCount }: { characterIds: string[]; fabledIds?: string[]; travellerIds?: string[]; playerCount?: number }) {
  const teams: Team[] = ['townsfolk', 'outsider', 'minion', 'demon']
  const dist = playerCount ? DISTRIBUTION[Math.min(15, Math.max(5, playerCount))] : null
  return (
    <div className="script-sheet">
      {dist && (
        <p className="muted small">
          With {playerCount} players: {dist[0]} Townsfolk · {dist[1]} Outsider{dist[1] === 1 ? '' : 's'} · {dist[2]} Minion{dist[2] === 1 ? '' : 's'} · {dist[3]} Demon (some characters change this)
        </p>
      )}
      {teams.map((team) => {
        const ids = characterIds.filter((id) => BY_ID[id]?.team === team)
        if (!ids.length) return null
        return (
          <section key={team}>
            <h3 className={teamClass(team)}>{TEAM_LABEL[team]}</h3>
            {ids.map((id) => <CharacterLine key={id} characterId={id} />)}
          </section>
        )
      })}
      {travellerIds.length > 0 && (
        <section>
          <h3 className="team-traveller">Travellers in play</h3>
          {travellerIds.map((id) => <CharacterLine key={id} characterId={id} />)}
        </section>
      )}
      {fabledIds.length > 0 && (
        <section>
          <h3 className="team-fabled">Fabled</h3>
          {fabledIds.map((id) => <CharacterLine key={id} characterId={id} />)}
        </section>
      )}
    </div>
  )
}

const REMINDER_ICONS: [RegExp, string][] = [
  [/poison/i, '🧪'], [/drunk/i, '🍺'], [/^(safe|protected|cannot die)$/i, '🛡️'], [/survives execution/i, '🪢'],
  [/^mad$/i, '🌀'], [/cursed/i, '🧿'], [/master/i, '🎩'], [/red herring/i, '🐟'], [/no ability/i, '🚫'],
  [/has ability|ability twice|^once$/i, '✨'], [/grandchild/i, '👶'], [/twin/i, '👯'], [/chosen/i, '👁️'], [/votes?$/i, '🗳️'],
  [/sober/i, '💧'], [/^wrong$/i, '❌'], [/^correct$/i, '✔️'], [/haircut/i, '✂️'], [/attack/i, '⚔️'], [/dead|died|executed/i, '⚰️'],
  [/is the (philosopher|apprentice)/i, '🎭'], [/^(townsfolk|outsider|minion|demon)$/i, '🏷️'], [/final night/i, '🌑'],
]
export const reminderIcon = (text: string) => REMINDER_ICONS.find(([re]) => re.test(text))?.[1] ?? '📍'

export interface Mark { key: string; icon: string; label: string; isDanger?: boolean }

export function Marks({ marks, max = 4 }: { marks: Mark[]; max?: number }) {
  if (!marks.length) return null
  const shown = marks.length > max ? marks.slice(0, max - 1) : marks
  return (
    <span className="marks">
      {shown.map((m) => <span key={m.key} className={`mark ${m.isDanger ? 'is-danger' : ''}`} title={m.label}>{m.icon}</span>)}
      {shown.length < marks.length && <span className="mark" title={marks.slice(shown.length).map((m) => m.label).join(', ')}>+{marks.length - shown.length}</span>}
    </span>
  )
}

interface CircleSeat {
  id: string
  name: string
  characterId: string | null
  isDead: boolean
  hasGhostVote: boolean
  badge?: ReactNode
  role?: string
  team?: Team
  isMe?: boolean
  isDim?: boolean
  deathNote?: string
  isExecuted?: boolean
}

export function TownCircle({ seats, onSelect, centre }: { seats: CircleSeat[]; onSelect?: (id: string) => void; centre?: ReactNode }) {
  const n = seats.length
  const me = Math.max(0, seats.findIndex((s) => s.isMe))
  const start = seats.some((s) => s.isMe) ? Math.PI / 2 : -Math.PI / 2
  return (
    <div className="circle">
      <div className="circle-centre">{centre}</div>
      {seats.map((seat, i) => {
        const angle = ((i - me) / Math.max(n, 1)) * 2 * Math.PI + start
        const style = { left: `${50 + 41 * Math.cos(angle)}%`, top: `${50 + 41 * Math.sin(angle)}%` }
        return (
          <button key={seat.id} className={`seat ${seat.isMe ? 'is-me' : ''} ${seat.isDim ? 'is-dim' : ''} ${seat.isDead ? 'is-dead' : ''}`} style={style} onClick={() => onSelect?.(seat.id)} type="button">
            <span className="token-wrap">
              <Token characterId={seat.characterId} isDead={seat.isDead} label={seat.characterId ? undefined : ''} team={seat.team} />
              {seat.isDead && <span className="shroud" title={seat.deathNote ?? 'Dead'}>{seat.isExecuted ? '⚖' : '☠'}</span>}
            </span>
            {seat.isDead && <span className={`ghost-vote ${seat.hasGhostVote ? '' : 'is-spent'}`}>{seat.hasGhostVote ? 'ghost vote' : 'no vote'}</span>}
            {seat.badge}
            <span className="seat-name">{seat.name}{seat.isMe && <span className="you"> · You</span>}</span>
            {seat.role && <span className={`seat-role ${teamClass(BY_ID[seat.characterId ?? '']?.team ?? seat.team)}`}>{seat.role}</span>}
          </button>
        )
      })}
    </div>
  )
}

export function Qr({ value, size = 180 }: { value: string; size?: number }) {
  const [src, setSrc] = useState('')
  useEffect(() => {
    QRCode.toDataURL(value, { margin: 1, width: size * 2, color: { dark: '#0f0d16', light: '#f4ecd8' } }).then(setSrc)
  }, [value, size])
  return src ? <img className="qr" src={src} width={size} height={size} alt="QR code" /> : null
}

export function Sheet({ title, onClose, children }: { title: ReactNode; onClose: () => void; children: ReactNode }) {
  return (
    <div className="sheet-backdrop" onClick={onClose}>
      <div className="sheet" onClick={(e) => e.stopPropagation()}>
        <div className="sheet-head">
          <h2>{title}</h2>
          <button className="ghost" onClick={onClose} type="button">Close</button>
        </div>
        {children}
      </div>
    </div>
  )
}

export function Tabs<T extends string>({ tabs, value, onChange }: { tabs: { id: T; label: ReactNode }[]; value: T; onChange: (id: T) => void }) {
  return (
    <nav className="tabs">
      {tabs.map((t) => (
        <button key={t.id} className={t.id === value ? 'is-active' : ''} onClick={() => onChange(t.id)} type="button">{t.label}</button>
      ))}
    </nav>
  )
}

export const GLOSSARY: [string, string][] = [
  ['Alive / dead', 'Dead players keep talking and can still win. They lose their ability and may not nominate.'],
  ['Ghost vote', 'Each dead player has one vote left for the rest of the game. Once used, it is gone.'],
  ['Nomination', 'Each living player may nominate once per day, and each player may be nominated once per day.'],
  ['Execution', 'The player with the most votes (at least half the living players, and no tie) is executed at the end of the day.'],
  ['Drunk / poisoned', 'The player has no ability but does not know it. The Storyteller may give them false information.'],
  ['Mad', 'Trying to convince the group of something. A character may punish you for not acting "mad".'],
  ['Register', 'How a player appears to other abilities. Some characters can register as a different character or alignment.'],
  ['Storyteller', 'Runs the game, decides the effects of drunkenness and poison, and aims to keep it close and fun.'],
  ['Travellers', 'Players who join late or leave early. Their character is public; their alignment is secret. They are exiled, not executed.'],
  ['Fabled', 'Storyteller characters that adjust the rules for everyone, shown publicly.'],
]

export function WinReveal({ phase, winner, myAlignment }: { phase: string; winner: 'good' | 'evil' | null; myAlignment?: 'good' | 'evil' | null }) {
  const previousPhase = useRef(phase)
  const [isShown, setIsShown] = useState(false)
  useEffect(() => {
    const hasJustEnded = previousPhase.current !== 'ended' && phase === 'ended'
    previousPhase.current = phase
    if (!hasJustEnded || !winner) return
    setIsShown(true)
    const timer = setTimeout(() => setIsShown(false), 6000)
    return () => clearTimeout(timer)
  }, [phase, winner])
  if (!isShown || !winner) return null
  const verdict = myAlignment ? (myAlignment === winner ? 'You won' : 'You lost') : null
  return (
    <button type="button" className={`win-reveal win-${winner}`} onClick={() => setIsShown(false)}>
      <span className="win-title">{winner === 'good' ? 'Good wins' : 'Evil wins'}</span>
      {verdict && <span className="win-verdict">{verdict}</span>}
    </button>
  )
}
