import { useEffect, useMemo, useState } from 'react'
import { BY_ID, type Team } from '../shared/characters'
import { votingOrder, type PlayerView, type Prompt, type PromptResponse, type PublicSeat } from '../shared/game'
import { GLOSSARY, Marks, ScriptSheet, StatusDot, Tabs, Token, TownCircle, WinReveal, clearPlayerToken, reminderIcon, readPlayerToken, savePlayerToken, teamClass, useGame } from './ui'

type Tab = 'me' | 'town' | 'script'

function JoinForm({ code, onJoined }: { code: string; onJoined: (token: string) => void }) {
  const claimToken = new URLSearchParams(location.search).get('claim')
  const [error, setError] = useState('')

  useEffect(() => {
    if (!claimToken) return
    fetch(`/api/games/${code}/join`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ claimToken }) })
      .then(async (response) => {
        const data = (await response.json()) as { token?: string; error?: string }
        if (!response.ok || !data.token) return setError(data.error ?? 'Could not join')
        savePlayerToken(code, data.token)
        history.replaceState(null, '', `/play/${code}`)
        onJoined(data.token)
      })
  }, [claimToken])

  return (
    <main className="home">
      <h1 className="wordmark">Grimkeeper</h1>
      <div className="card">
        {claimToken && !error ? <p className="muted">Taking your seat…</p> : (
          <>
            <h2>Scan your seat code</h2>
            <p className="muted">{error || 'Your seat is set up by the Storyteller. Ask them to show you your code, then scan it with this phone\'s camera.'}</p>
          </>
        )}
      </div>
    </main>
  )
}

const KNOWN_MARK = {
  demon: { role: 'Demon', team: 'demon' }, minion: { role: 'Minion', team: 'minion' }, lunatic: { role: 'Lunatic', team: 'outsider' },
} satisfies Record<PlayerView['knownTeam'][number]['role'], { role: string; team: Team }>

const knownMark = (view: PlayerView, seatId: string) => {
  const known = view.knownTeam?.find((k) => k.seatId === seatId)
  return known ? KNOWN_MARK[known.role] : {}
}

type FormSpec = Pick<Prompt, 'title' | 'ability' | 'choosePlayers' | 'chooseCharacters' | 'characterIds' | 'canChooseSelf' | 'isOptional' | 'textLabel'>

function PromptForm({ spec, view, eyebrow, isFreeForm, onSubmit, onCancel }: { spec: FormSpec; view: PlayerView; eyebrow: string; isFreeForm?: boolean; onSubmit: (r: PromptResponse) => void; onCancel?: () => void }) {
  const [playerIds, setPlayerIds] = useState<string[]>([])
  const [characterIds, setCharacterIds] = useState<string[]>([])
  const [text, setText] = useState('')
  const toggle = (list: string[], id: string, max: number) => (list.includes(id) ? list.filter((x) => x !== id) : [...list, id].slice(-max))
  const hasEnoughPlayers = spec.isOptional ? playerIds.length > 0 || spec.choosePlayers === 0 : playerIds.length === spec.choosePlayers
  const hasChoice = spec.choosePlayers > 0 || spec.chooseCharacters > 0
  const isTextRequired = !!spec.textLabel && !spec.textLabel.includes('optional')
  const canSubmit = isFreeForm ? playerIds.length > 0 || !!text.trim() : hasChoice ? hasEnoughPlayers && characterIds.length === spec.chooseCharacters : !isTextRequired || !!text.trim()

  return (
    <div className="sheet-backdrop">
      <div className="sheet reveal">
        <div className="eyebrow">{eyebrow}</div>
        <h2>{spec.title}</h2>
        {spec.ability && <p className="ability">{spec.ability}</p>}
        {spec.choosePlayers > 0 && (
          <>
            <h3>Choose {spec.choosePlayers === 1 ? 'a player' : `${spec.choosePlayers} players`}</h3>
            <div className="pick-grid">
              {view.seats.map((seat) => {
                const isSelf = seat.id === view.seatId
                return (
                  <button key={seat.id} type="button" disabled={isSelf && !spec.canChooseSelf} className={`pick ${playerIds.includes(seat.id) ? 'is-on' : ''} ${seat.isDead ? 'is-dead' : ''}`}
                    onClick={() => setPlayerIds(toggle(playerIds, seat.id, spec.choosePlayers))}>
                    <span>{seat.name}{isSelf ? ' (you)' : ''}</span>
                    {seat.isDead && <span className="tiny muted">dead</span>}
                  </button>
                )
              })}
            </div>
          </>
        )}
        {spec.chooseCharacters > 0 && (
          <>
            <h3>Choose a character</h3>
            <div className="chips">
              {spec.characterIds.map((id) => (
                <button key={id} type="button" className={`chip ${teamClass(BY_ID[id]?.team)} ${characterIds.includes(id) ? 'is-on' : ''}`} onClick={() => setCharacterIds(toggle(characterIds, id, spec.chooseCharacters))}>{BY_ID[id]?.name}</button>
              ))}
            </div>
          </>
        )}
        {spec.textLabel && <label>{spec.textLabel}<textarea rows={3} value={text} onChange={(e) => setText(e.target.value)} /></label>}
        <button type="button" className="primary wide big" disabled={!canSubmit} onClick={() => onSubmit({ playerIds, characterIds, text })}>Confirm</button>
        {spec.isOptional && <button type="button" className="wide" onClick={() => onSubmit({ playerIds: [], characterIds: [], text: '' })}>Choose nobody tonight</button>}
        {onCancel && <button type="button" className="ghost wide" onClick={onCancel}>Cancel</button>}
      </div>
    </div>
  )
}

export function Player({ code }: { code: string }) {
  const [token, setToken] = useState(() => (new URLSearchParams(location.search).has('claim') ? null : readPlayerToken(code)))
  const { view, status, sendPlayer, rejection, clearRejection } = useGame<PlayerView>(code, token)
  const [form, setForm] = useState<'ability' | 'message' | null>(null)
  const [tab, setTab] = useState<Tab>('me')
  const seenKey = `gk:seen:${code}:${view?.seatId ?? ''}`
  const [seenIds, setSeenIds] = useState<string[]>([])
  useEffect(() => setSeenIds(JSON.parse(localStorage.getItem(seenKey) ?? '[]')), [seenKey])

  const messages = view?.messages ?? []
  const unread = messages.filter((m) => m.to !== 'all' && !seenIds.includes(m.id))
  const markSeen = () => {
    const next = messages.map((m) => m.id)
    setSeenIds(next)
    localStorage.setItem(seenKey, JSON.stringify(next))
  }

  const myName = view?.seats.find((s) => s.id === view.seatId)?.name
  useEffect(() => { document.title = myName ? `${myName} · Grimkeeper` : 'Grimkeeper' }, [myName])

  const seatName = (id: string) => view?.seats.find((s) => s.id === id)?.name ?? '?'
  const circle = useMemo(() => (view?.seats ?? []).map((s: PublicSeat) => ({
    id: s.id, name: s.name, isDead: s.isDead, hasGhostVote: s.hasGhostVote,
    characterId: s.revealedCharacterId ?? s.travellerId ?? (s.id === view?.seatId ? view.me.characterId : null),
    isMe: s.id === view?.seatId,
    ...(view ? knownMark(view, s.id) : {}),
  })), [view])

  if (!token) return <JoinForm code={code} onJoined={setToken} />
  if (status === 'kicked') {
    return (
      <main className="home">
        <div className="card">
          <h2>Seat reset</h2>
          <p>The Storyteller has removed your seat or moved it to another device.</p>
          <button className="primary" type="button" onClick={() => { clearPlayerToken(code); setToken(null) }}>Join again</button>
        </div>
      </main>
    )
  }
  if (!view) return <main className="home"><p className="muted">Connecting to game {code}… <StatusDot status={status} /></p></main>

  const me = view.seats.find((s) => s.id === view.seatId)
  const wakePrompt = view.prompts.find((p) => p.origin === 'storyteller' && p.status === 'waiting')
  const justAnswered = view.prompts.filter((p) => p.origin === 'storyteller' && p.status === 'answered' && p.night === view.nightNumber && view.phase === 'night').at(-1)
  const myRequests = view.prompts.filter((p) => p.origin === 'player')
  const nameOf = (id: string) => view.seats.find((s) => s.id === id)?.name ?? '?'
  const describe = (p: Prompt) => [p.response?.playerIds.map(nameOf).join(', '), p.response?.characterIds.map((id) => BY_ID[id]?.name).join(', '), p.response?.text].filter(Boolean).join(' · ') || 'nobody'
  const ch = view.me.characterId ? BY_ID[view.me.characterId] : null
  const activeNomination = view.nominations.find((n) => !n.isClosed)
  const travellerIds = view.seats.flatMap((s) => (s.travellerId ? [s.travellerId] : []))
  const phaseLabel = view.phase === 'night' ? `Night ${view.nightNumber}` : view.phase === 'day' ? `Day ${view.dayNumber}` : view.phase === 'ended' ? 'Game over' : 'Waiting to start'

  return (
    <div className={`app phase-${view.phase}`}>
      <WinReveal phase={view.phase} winner={view.winner} myAlignment={me?.revealedAlignment} />
      <header className="topbar">
        <div>
          <div className="eyebrow">{view.scriptName} · {code}</div>
          <div className="topbar-title">{me?.name} {me?.isDead && <span className="pill">dead</span>}</div>
        </div>
        <div className="topbar-right"><span className="phase">{phaseLabel}</span><StatusDot status={status} /></div>
      </header>

      {wakePrompt && (
        <PromptForm key={wakePrompt.id} spec={wakePrompt} view={view} eyebrow="The Storyteller wakes you"
          onSubmit={(response) => sendPlayer({ type: 'answerPrompt', promptId: wakePrompt.id, response })} />
      )}
      {!wakePrompt && form && (form === 'message' || view.phase === 'day') && (
        <PromptForm isFreeForm spec={form === 'ability'
          ? { title: 'Use an ability', ability: 'Pick any players involved and say what you are doing. Everyone sees this same form, whatever their character.', choosePlayers: 2, chooseCharacters: 0, characterIds: [], canChooseSelf: true, isOptional: false, textLabel: 'Details, e.g. "Slayer shot" or your question' }
          : { title: 'Message the Storyteller', ability: 'Only the Storyteller sees this.', choosePlayers: 0, chooseCharacters: 0, characterIds: [], canChooseSelf: true, isOptional: false, textLabel: 'Message' }}
          view={view} eyebrow="Private to the Storyteller"
          onSubmit={(response) => { sendPlayer({ type: 'request', kind: form, response }); setForm(null) }} onCancel={() => setForm(null)} />
      )}
      {!wakePrompt && !form && unread.length > 0 && (
        <div className="sheet-backdrop">
          <div className="sheet reveal">
            <div className="eyebrow">From the Storyteller</div>
            {unread.map((m) => (
              <div key={m.id} className="message big">
                <h2>{m.title}</h2>
                <p className="pre">{m.body}</p>
              </div>
            ))}
            <button className="primary wide" onClick={markSeen} type="button">Got it</button>
          </div>
        </div>
      )}

      <main className="content">
        {tab === 'me' && (
          <>
            {view.me.isHidden ? (
              <div className="card hidden-card">
                <div className="eyebrow">Day {view.dayNumber}</div>
                <h2>Your character is hidden</h2>
                <p className="muted">During the day this phone shows nothing that could prove who you are: no character, no alignment, no private information. It all comes back when night falls. Anything you want others to know, you'll have to tell them.</p>
              </div>
            ) : ch ? (
              <div className={`character-card ${teamClass(ch.team)}`}>
                <Token characterId={ch.id} size="lg" />
                <div>
                  <div className="eyebrow">You are the</div>
                  <h2 className="character-title">{ch.name}</h2>
                  <div className={`alignment alignment-${view.me.alignment}`}>{view.me.alignment === 'good' ? 'Good' : 'Evil'}</div>
                </div>
                <p className="ability large">{ch.ability}</p>
                <p className="muted small">
                  {ch.firstNight && ch.otherNight ? 'You may be woken on the first night and every night after.' : ch.firstNight ? 'You may be woken on the first night.' : ch.otherNight ? 'You may be woken each night except the first.' : 'You are not woken at night by default.'}
                </p>
              </div>
            ) : (
              <div className="card">
                <h2>{view.me.isDealt ? 'No character yet' : 'You are seated'}</h2>
                <p className="muted">{view.me.isDealt ? 'The Storyteller has not given you a character.' : 'Wait for the Storyteller to deal characters. Keep this page open.'}</p>
              </div>
            )}
            {rejection && (
              <div className="warn row-between">
                <span className="small">{rejection}</span>
                <button type="button" className="ghost" onClick={clearRejection}>OK</button>
              </div>
            )}
            {justAnswered && <p className="note">You chose {describe(justAnswered)}. Close your eyes; the Storyteller may wake you with information.</p>}
            {view.me.isDealt && view.phase !== 'ended' && (
              <div className="row wrap">
                {view.phase === 'day' && <button type="button" className="primary" onClick={() => setForm('ability')}>Use an ability</button>}
                <button type="button" className={view.phase === 'day' ? '' : 'primary'} onClick={() => setForm('message')}>Message the Storyteller</button>
              </div>
            )}
            {myRequests.length > 0 && (
              <div className="stack small">
                {[...myRequests].reverse().map((p) => (
                  <div key={p.id} className="row-between request-line">
                    <span>{p.at} · {p.title}: {describe(p)}</span>
                    <span className="muted">{p.status === 'resolved' ? 'seen' : 'sent'}</span>
                  </div>
                ))}
              </div>
            )}
            {view.fabledIds.includes('toymaker') && view.me.alignment === 'evil' && (
              <p className="note">Toymaker is in play: evil gets normal starting info, and the Demon may (and must, at least once) choose not to attack.</p>
            )}
            <h3>{view.me.isHidden ? 'Announcements' : 'Your information'}</h3>
            {messages.length === 0 && <p className="muted">{view.me.isHidden ? 'Public announcements appear here.' : 'Anything the Storyteller tells you appears here.'}</p>}
            <div className="stack">
              {[...messages].reverse().map((m) => (
                <div key={m.id} className={`message ${m.to === 'all' ? 'is-public' : ''}`}>
                  <div className="eyebrow">{m.at}{m.to === 'all' ? ' · everyone' : ' · just you'}</div>
                  <strong>{m.title}</strong>
                  <p className="pre">{m.body}</p>
                </div>
              ))}
            </div>
          </>
        )}

        {tab === 'town' && (
          <>
            {view.grimoire && <SpyGrimoire view={view} />}
            {!view.grimoire && <TownCircle seats={circle} centre={<div className="centre-stats"><strong>{view.seats.filter((s) => !s.isDead).length}</strong><span>alive</span><small>{Math.ceil(view.seats.filter((s) => !s.isDead).length / 2)} votes to execute</small></div>} />}
            {!view.grimoire && !!view.knownTeam?.length && <p className="muted small">The marked players are the ones the Storyteller told you about. Only you can see this, and it's hidden by day.</p>}
            {activeNomination && (
              <div className="card">
                <div className="eyebrow">Vote in progress</div>
                <h3>{seatName(activeNomination.nominatorId)} nominated {seatName(activeNomination.nomineeId)}</h3>
                <div className="vote-row">
                  {votingOrder(view.seats, activeNomination.nomineeId).map((s, i) => (
                    <span key={s.id} className={`vote-chip ${activeNomination.votes[s.id] ? 'is-up' : ''} ${i === activeNomination.clockIndex ? 'is-clock' : ''}`}>{s.name}</span>
                  ))}
                </div>
                <p><strong>{Object.values(activeNomination.votes).filter(Boolean).length}</strong> hands so far</p>
              </div>
            )}
            {view.nominations.filter((n) => n.isClosed).length > 0 && (
              <div className="card">
                <h3>Today's nominations</h3>
                {view.nominations.filter((n) => n.isClosed).map((n) => (
                  <div key={n.id} className="row-between"><span>{seatName(n.nominatorId)} → {seatName(n.nomineeId)}</span><strong>{n.total} votes</strong></div>
                ))}
              </div>
            )}
            {view.phase === 'ended' && <div className="card"><h2>{view.winner === 'good' ? 'Good wins' : view.winner === 'evil' ? 'Evil wins' : 'Game over'}</h2><p className="muted">Every character is shown on the circle.</p></div>}
            {view.endReveal && <EndReveal reveal={view.endReveal} seatName={seatName} />}
          </>
        )}

        {tab === 'script' && (
          <>
            <h2>{view.scriptName}</h2>
            <ScriptSheet characterIds={view.scriptCharacterIds} fabledIds={view.fabledIds} travellerIds={travellerIds} playerCount={view.seats.filter((s) => !s.travellerId).length} />
            <h3>Rules in brief</h3>
            <dl className="glossary">{GLOSSARY.map(([term, text]) => <div key={term}><dt>{term}</dt><dd>{text}</dd></div>)}</dl>
          </>
        )}

      </main>

      <Tabs<Tab>
        value={tab}
        onChange={setTab}
        tabs={[
          { id: 'me', label: 'Me' },
          { id: 'town', label: activeNomination ? 'Town •' : 'Town' },
          { id: 'script', label: 'Script' },
        ]}
      />
    </div>
  )
}

function EndReveal({ reveal, seatName }: { reveal: NonNullable<PlayerView['endReveal']>; seatName: (id: string) => string }) {
  const falseInfo = reveal.infoGiven.filter((e) => e.isTrue === false)
  const line = (e: (typeof reveal.infoGiven)[number]) => (
    <div key={e.id} className="reveal-line">
      <div className="small"><strong>{seatName(e.seatId)}</strong> <span className="muted">· {BY_ID[e.characterId]?.name ?? e.characterId} · Night {e.night}</span></div>
      <p className="pre small">{e.text}</p>
      {e.isTrue === false && <p className="small error">False{e.unreliable ? `: ${e.unreliable}` : ''}</p>}
    </div>
  )
  return (
    <>
      {reveal.summary.length > 0 && (
        <div className="card">
          <h3>What happened</h3>
          {reveal.summary.map((line) => <p key={line} className="small">{line}</p>)}
        </div>
      )}
      {reveal.demonBluffs.length > 0 && (
        <div className="card">
          <h3>Demon bluffs</h3>
          <div className="row wrap">{reveal.demonBluffs.map((id) => <span key={id} className="pill">{BY_ID[id]?.name ?? id}</span>)}</div>
        </div>
      )}
      <div className="card">
        <h3>False information</h3>
        {falseInfo.length ? falseInfo.map(line) : <p className="muted">{reveal.infoGiven.length ? 'Everything the Storyteller told players was true.' : 'No information was recorded.'}</p>}
        {reveal.infoGiven.length > 0 && (
          <details>
            <summary>All information given ({reveal.infoGiven.length})</summary>
            {reveal.infoGiven.map(line)}
          </details>
        )}
      </div>
    </>
  )
}

function SpyGrimoire({ view }: { view: PlayerView }) {
  const grimoire = view.grimoire ?? []
  const seats = grimoire.map((g) => spyCircleSeat(view, g))
  return (
    <>
      <div className="note small">You are the Spy: this is the Grimoire. It disappears at dawn.</div>
      <TownCircle seats={seats} centre={<div className="centre-stats"><strong>{grimoire.filter((g) => !g.isDead).length}</strong><span>alive</span><small>the Grimoire</small></div>} />
      <div className="stack small">
        {grimoire.filter((g) => g.marks.length).map((g) => <p key={g.id} className="small"><strong>{view.seats.find((s) => s.id === g.id)?.name}</strong> {g.marks.join(', ')}</p>)}
      </div>
    </>
  )
}

function spyCircleSeat(view: PlayerView, g: NonNullable<PlayerView['grimoire']>[number]) {
  const seat = view.seats.find((s) => s.id === g.id)
  const ch = BY_ID[g.characterId ?? '']
  const isEvilTeam = ch?.team === 'minion' || ch?.team === 'demon'
  const side = ch && (g.side === 'evil') !== isEvilTeam ? ` (${g.side})` : ''
  return {
    id: g.id, name: seat?.name ?? '?', characterId: g.characterId, isDead: g.isDead, hasGhostVote: !!seat?.hasGhostVote, isMe: g.id === view.seatId,
    role: `${ch?.name ?? 'No character'}${side}`,
    badge: <Marks marks={g.marks.map((text, i) => ({ key: `${i}`, icon: reminderIcon(text), label: text }))} />,
  }
}
