import { useEffect, useMemo, useRef, useState } from 'react'
import { findLast, findLastIndex, isEqual, uniqBy } from 'lodash-es'
import { BY_ID, CHARACTERS, SCRIPTS, TEAM_LABEL, type Team } from '../shared/characters'
import {
  DISTRIBUTION, aliveCount, defaultAlignment, exileThreshold, gameSummary, hasEvilStartingInfo, isTraveller, nominationRules, onTheBlock, teamOf, voteThreshold, voteTotal, votingOrder,
  type Action, type Alignment, type GameState, type KnownPlayer, type Prompt, type Seat, type StView,
} from '../shared/game'
import { checkInfo, choiceHint, gameOverCheck, infoCheck, describeResponse, generateSetup, infoShape, nightSteps, promptSpecFor, renderInfo, suggest, teamText, unreliableReason, type Draft, type InfoFields, type NightStep } from './rules'
import { Marks, Qr, ScriptSheet, Sheet, StatusDot, Tabs, Token, TownCircle, WinReveal, reminderIcon, stTokenKey, teamClass, useGame, type Mark } from './ui'

type Tab = 'setup' | 'grimoire' | 'night' | 'day' | 'log'
type Send = (action: Action) => void

const EFFECT_REMINDERS = ['Poisoned', 'Drunk', 'Safe', 'Protected', 'Dead', 'Mad', 'Cursed']
const chName = (id: string | null | undefined) => (id ? BY_ID[id]?.name ?? id : 'No character')
const isLocalHost = ['localhost', '127.0.0.1'].includes(location.hostname)

export function Storyteller({ code }: { code: string }) {
  const [token, setToken] = useState(() => localStorage.getItem(stTokenKey(code)))
  const [isLookingUp, setIsLookingUp] = useState(!token)
  useEffect(() => {
    if (token) return
    fetch(`/api/games/${code}/st-token`).then((r) => (r.ok ? (r.json() as Promise<{ stToken: string }>) : null)).then((data) => {
      if (data) {
        localStorage.setItem(stTokenKey(code), data.stToken)
        setToken(data.stToken)
      }
      setIsLookingUp(false)
    })
  }, [code])
  const { view, status, send } = useGame<StView>(code, token)
  useEffect(() => { document.title = `Storyteller · ${code}` }, [code])
  const [tab, setTab] = useState<Tab>('grimoire')
  const [selectedSeatId, setSelectedSeatId] = useState<string | null>(null)
  const [onScreen, setOnScreen] = useState<Draft | null>(null)
  const [handOut, setHandOut] = useState<{ startId?: string } | null>(null)
  const [isInboxOpen, setIsInboxOpen] = useState(false)
  const phase = view?.state.phase

  useEffect(() => {
    if (phase === 'lobby') setTab('setup')
    if (phase === 'night') setTab('night')
    if (phase === 'day') setTab('day')
    if (phase === 'ended') setTab('grimoire')
  }, [phase])

  useEffect(() => {
    if (view && !view.state.scriptCharacterIds.length) {
      const tb = SCRIPTS[0]
      send({ type: 'setScript', scriptName: tb.name, characterIds: tb.characterIds, isTeensy: false })
    }
  }, [view?.state.scriptCharacterIds.length])

  if (!token && isLookingUp) return <main className="home"><p className="muted">Opening the Grimoire…</p></main>
  if (!token) {
    return <main className="home"><div className="card"><h2>Not your Grimoire</h2><p className="muted">Game {code} belongs to another Storyteller, or you're not signed in. <a href="/">Sign in</a> with the account that started it. Players join by scanning the seat code the Storyteller shows them.</p></div></main>
  }
  if (!view) return <main className="home"><p className="muted">Opening the Grimoire… <StatusDot status={status} /></p></main>

  const state = view.state
  const selectedSeat = state.seats.find((s) => s.id === selectedSeatId)
  const currentStepKey = state.phase === 'night' ? nightSteps(state)[state.nightStep]?.key : null
  const inbox = (state.prompts ?? []).filter((p) => p.status === 'answered' && (p.origin === 'player' || p.night !== state.nightNumber || p.stepKey !== currentStepKey))
  const phaseLabel = state.phase === 'night' ? `Night ${state.nightNumber}` : state.phase === 'day' ? `Day ${state.dayNumber}` : state.phase === 'ended' ? 'Game over' : 'Setup'

  return (
    <div className={`app storyteller phase-${state.phase}`}>
      <WinReveal phase={state.phase} winner={state.winner} />
      <header className="topbar">
        <div>
          <div className="eyebrow">Storyteller · {state.scriptName}</div>
          <div className="topbar-title">Game {code}</div>
        </div>
        <div className="topbar-right">
          {inbox.length > 0 && <button type="button" className="inbox-button" onClick={() => setIsInboxOpen(true)}>{inbox.length} request{inbox.length === 1 ? '' : 's'}</button>}
          <span className="phase">{phaseLabel}</span><StatusDot status={status} />
        </div>
      </header>
      <main className="content">
        <GameOverCard key={state.phase === 'lobby' ? 'lobby' : 'game'} state={state} send={send} />
        {tab === 'setup' && state.phase === 'lobby' && <SetupTab state={state} connected={view.connectedSeatIds} send={send} onSelect={setSelectedSeatId} onHandOut={(startId) => setHandOut({ startId })} />}
        {tab === 'grimoire' && <GrimoireTab state={state} onSelect={setSelectedSeatId} send={send} onHandOut={() => setHandOut({})} />}
        {tab === 'night' && <NightTab state={state} send={send} onShow={setOnScreen} onSelect={setSelectedSeatId} />}
        {tab === 'day' && <DayTab state={state} send={send} />}
        {tab === 'log' && <LogTab state={state} send={send} />}
      </main>
      <Tabs<Tab>
        value={tab}
        onChange={setTab}
        tabs={([
          { id: 'setup', label: 'Setup' },
          { id: 'grimoire', label: 'Grimoire' },
          { id: 'night', label: 'Night' },
          { id: 'day', label: 'Day' },
          { id: 'log', label: 'Notes' },
        ] satisfies { id: Tab; label: string }[]).filter((t) => t.id !== 'setup' || state.phase === 'lobby')}
      />
      {selectedSeat && <SeatSheet state={state} seat={selectedSeat} isConnected={view.connectedSeatIds.includes(selectedSeat.id)} send={send} onClose={() => setSelectedSeatId(null)} onHandOut={() => { setSelectedSeatId(null); setHandOut({ startId: selectedSeat.id }) }} />}
      {isInboxOpen && (
        <Sheet title="Requests" onClose={() => setIsInboxOpen(false)}>
          {inbox.length === 0 && <p className="muted">Nothing waiting.</p>}
          {inbox.map((p) => <RequestCard key={p.id} state={state} prompt={p} send={send} onShow={(d) => { setIsInboxOpen(false); setOnScreen(d) }} />)}
        </Sheet>
      )}
      {handOut && <HandOut state={state} startId={handOut.startId} send={send} onClose={() => setHandOut(null)} />}
      {onScreen && (
        <div className="on-screen" onClick={() => setOnScreen(null)}>
          <h2>{onScreen.title}</h2>
          <p className="pre">{onScreen.body}</p>
          <span className="muted small">Tap to close</span>
        </div>
      )}
    </div>
  )
}

function CountsTable({ isTeensy, playerCount }: { isTeensy: boolean; playerCount: number }) {
  const sizes = Object.keys(DISTRIBUTION).map(Number).filter((n) => !isTeensy || n <= 6)
  const teams: Team[] = ['townsfolk', 'outsider', 'minion', 'demon']
  return (
    <div className="counts-scroll">
      <table className="counts">
        <thead>
          <tr>
            <th>Players</th>
            {sizes.map((n) => <th key={n} className={n === playerCount ? 'is-current' : ''}>{n}</th>)}
          </tr>
        </thead>
        <tbody>
          {teams.map((team, row) => (
            <tr key={team}>
              <th className={teamClass(team)}>{TEAM_LABEL[team]}</th>
              {sizes.map((n) => <td key={n} className={n === playerCount ? 'is-current' : ''}>{DISTRIBUTION[n][row]}</td>)}
            </tr>
          ))}
        </tbody>
      </table>
      <p className="muted">Before any changes from characters in play, such as the Baron adding Outsiders.</p>
    </div>
  )
}

function SetupTab({ state, connected, send, onSelect, onHandOut }: { state: GameState; connected: string[]; send: Send; onSelect: (id: string) => void; onHandOut: (startId?: string) => void }) {
  const [newName, setNewName] = useState('')
  const [isBuilding, setIsBuilding] = useState(false)
  const [problems, setProblems] = useState<string[]>([])
  const players = state.seats.filter((s) => !isTraveller(s))
  const count = players.length
  const dist = DISTRIBUTION[Math.min(15, Math.max(5, count))]
  const isDealt = state.phase !== 'lobby'
  const isReady = players.length >= 5 && players.every((s) => s.characterId)

  const generate = () => {
    const result = generateSetup(state)
    setProblems(result.problems)
    send({ type: 'applySetup', assignments: result.assignments, bluffs: result.bluffs })
  }

  const toggleFabled = (id: string) =>
    send({ type: 'setFabled', fabledIds: state.fabledIds.includes(id) ? state.fabledIds.filter((x) => x !== id) : [...state.fabledIds, id] })

  return (
    <div className="stack-lg">
      {isDealt && <p className="note">Characters have been dealt. Changes here still apply, but use the Grimoire for in-game changes.</p>}

      <section>
        <h2>1 · Script</h2>
        <div className="script-grid">
          {SCRIPTS.map((script) => (
            <button key={script.id} type="button" className={`script-card ${state.scriptName === script.name ? 'is-active' : ''}`}
              onClick={() => send({ type: 'setScript', scriptName: script.name, characterIds: script.characterIds, isTeensy: !!script.isTeensy })}>
              <strong>{script.name}</strong>
              {script.isTeensy && <span className="pill">Teensyville</span>}
              <span className="small muted">{script.blurb}</span>
            </button>
          ))}
          <button type="button" className={`script-card ${!SCRIPTS.some((s) => s.name === state.scriptName) ? 'is-active' : ''}`} onClick={() => setIsBuilding(true)}>
            <strong>Custom script</strong>
            <span className="small muted">Pick any characters from the three editions, or import a script JSON.</span>
          </button>
        </div>
        <details className="small">
          <summary>{state.scriptName}: {state.scriptCharacterIds.length} characters</summary>
          <ScriptSheet characterIds={state.scriptCharacterIds} />
        </details>
        <details className="small">
          <summary>Characters per player count</summary>
          <CountsTable isTeensy={state.isTeensy} playerCount={count} />
        </details>
      </section>

      <section>
        <h2>2 · Players</h2>
        {isLocalHost && <p className="error small">Phones cannot reach "localhost". Open this page using your computer's network address (shown in the terminal) so the seat codes work.</p>}
        <p className="muted small">Type everyone in clockwise seating order, starting anywhere. Seat order drives neighbours, the Chef, the Empath and voting. Players only get in by scanning their own seat code.</p>
        <ol className="seat-list">
          {state.seats.map((seat) => (
            <li key={seat.id}>
              <span className={`dot ${connected.includes(seat.id) ? 'is-on' : seat.hasDevice ? 'is-away' : ''}`} title={connected.includes(seat.id) ? 'Connected' : seat.hasDevice ? 'Joined, not connected' : 'No phone yet'} />
              <button type="button" className="link grow" onClick={() => onSelect(seat.id)}>
                {seat.name}
                {seat.characterId && <span className={`small ${teamClass(teamOf(seat.characterId) ?? undefined)}`}> · {chName(seat.characterId)}{seat.shownCharacterId !== seat.characterId ? ` (thinks ${chName(seat.shownCharacterId)})` : ''}</span>}
              </button>
              <button type="button" className="icon" onClick={() => send({ type: 'moveSeat', seatId: seat.id, by: -1 })} aria-label="Move up">↑</button>
              <button type="button" className="icon" onClick={() => send({ type: 'moveSeat', seatId: seat.id, by: 1 })} aria-label="Move down">↓</button>
              {!seat.hasDevice && <button type="button" className="icon" onClick={() => onHandOut(seat.id)} aria-label={`Show ${seat.name}'s code`}>QR</button>}
            </li>
          ))}
        </ol>
        <form className="row" onSubmit={(e) => { e.preventDefault(); if (newName.trim()) { send({ type: 'addSeat', name: newName }); setNewName('') } }}>
          <input value={newName} onChange={(e) => setNewName(e.target.value)} placeholder="Add players: Ana, Ben, Cat…" />
          <button type="submit">Add</button>
        </form>
        <AddTraveller state={state} send={send} />
        {state.seats.some((s) => !s.hasDevice) && (
          <button type="button" className="primary wide" onClick={() => onHandOut()}>
            Hand out seats one by one ({state.seats.filter((s) => !s.hasDevice).length} waiting)
          </button>
        )}
        <p className="muted small">Your phone shows one player's code at a time, and each code works once. You can deal before everyone has scanned: a late scan still shows only that seat.</p>
      </section>

      <section>
        <h2>3 · Fabled</h2>
        <div className="chips">
          {CHARACTERS.filter((c) => c.team === 'fabled').map((c) => (
            <button key={c.id} type="button" className={`chip ${state.fabledIds.includes(c.id) ? 'is-on' : ''}`} onClick={() => toggleFabled(c.id)}>{c.name}</button>
          ))}
        </div>
        {state.fabledIds.map((id) => <p key={id} className="small muted"><strong>{chName(id)}:</strong> {BY_ID[id].ability}</p>)}
        {count > 0 && count < 7 && !state.fabledIds.includes('toymaker') && (
          <p className="note small">With fewer than 7 players, Minions and the Demon do not learn each other or get bluffs. Add the Toymaker to give evil normal starting info.</p>
        )}
      </section>

      <section>
        <h2>4 · Characters</h2>
        <p className="muted small">{count} players: {dist[0]} Townsfolk · {dist[1]} Outsiders · {dist[2]} Minions · {dist[3]} Demon, before any setup changes (Baron, Godfather, Fang Gu, Vigormortis).</p>
        <button type="button" className="primary wide" onClick={generate} disabled={count < 5}>{players.some((s) => s.characterId) ? 'Re-roll characters' : 'Generate characters'}</button>
        {problems.map((p) => <p key={p} className="error small">{p}</p>)}
        {players.some((s) => s.characterId) && (
          <>
            <p className="muted small">Tap a player above to swap their character. Bluffs for the Demon:</p>
            <div className="row">
              {[0, 1, 2].map((i) => (
                <select key={i} value={state.bluffs[i] ?? ''} onChange={(e) => { const b = [...state.bluffs]; b[i] = e.target.value; send({ type: 'setBluffs', bluffs: b }) }}>
                  <option value="">—</option>
                  {availableBluffs(state, i).map((id) => <option key={id} value={id}>{chName(id)}</option>)}
                </select>
              ))}
            </div>
            <SetupWarnings state={state} />
          </>
        )}
      </section>

      {!isDealt && (
        <button type="button" className="primary wide big" disabled={!isReady} onClick={() => send({ type: 'deal' })}>Deal characters and start Night 1</button>
      )}

      {isBuilding && <CustomScriptSheet state={state} send={send} onClose={() => setIsBuilding(false)} />}
    </div>
  )
}

function HandOut({ state, startId, send, onClose }: { state: GameState; startId?: string; send: Send; onClose: () => void }) {
  const [currentId, setCurrentId] = useState<string | null>(startId ?? null)
  const [stage, setStage] = useState<'cover' | 'code' | 'joined'>(startId ? 'code' : 'cover')
  const current = state.seats.find((s) => s.id === currentId)
  const waiting = state.seats.filter((s) => !s.hasDevice)
  const next = waiting.find((s) => s.id !== currentId) ?? null
  const claimUrl = current?.claimToken ? `${location.origin}/play/${state.code}?claim=${current.claimToken}` : null

  useEffect(() => {
    if (stage === 'code' && current?.hasDevice) setStage('joined')
  }, [stage, current?.hasDevice])

  useEffect(() => {
    if (stage === 'code' && current && !current.hasDevice && !current.claimToken) send({ type: 'newClaim', seatId: current.id })
  }, [stage, current?.id, current?.claimToken])

  const showCode = (id: string) => {
    setCurrentId(id)
    setStage('code')
  }
  const toCover = () => {
    setCurrentId(waiting.find((s) => s.id !== currentId)?.id ?? null)
    setStage('cover')
  }
  const coverTarget = stage === 'cover' ? (current && !current.hasDevice ? current : waiting[0]) : null

  return (
    <div className="hand-out">
      <div className="row-between">
        <span className="eyebrow">{state.seats.length - waiting.length} of {state.seats.length} seated</span>
        <button type="button" className="ghost" onClick={onClose}>Done</button>
      </div>

      {stage === 'cover' && (
        coverTarget ? (
          <div className="hand-out-body">
            <div className="eyebrow">Next</div>
            <h1>{coverTarget.name}</h1>
            <p className="muted">Hand the phone over, or hold it up so only {coverTarget.name} can see it.</p>
            <button type="button" className="primary big wide" onClick={() => showCode(coverTarget.id)}>Show {coverTarget.name}'s code</button>
            {waiting.length > 1 && (
              <div className="chips center-chips">
                {waiting.filter((s) => s.id !== coverTarget.id).map((s) => <button key={s.id} type="button" className="chip" onClick={() => setCurrentId(s.id)}>{s.name}</button>)}
              </div>
            )}
          </div>
        ) : (
          <div className="hand-out-body">
            <h1>Everyone is seated</h1>
            <p className="muted">Every seat has claimed its phone.</p>
            <button type="button" className="primary big wide" onClick={onClose}>Back to the Grimoire</button>
          </div>
        )
      )}

      {stage === 'code' && current && (
        <div className="hand-out-body">
          <div className="eyebrow">Only for</div>
          <h1>{current.name}</h1>
          {claimUrl ? (
            <>
              <Qr value={claimUrl} size={260} />
              <a className="muted" href={claimUrl} target="_blank" rel="noreferrer">Open this seat in a new tab</a>
            </>
          ) : <p className="muted">Making a code…</p>}
          <p className="muted small">Scan with your phone's camera. This code works once.</p>
          <div className="row wrap center-chips">
            <button type="button" onClick={() => setStage('cover')}>Hide</button>
            <button type="button" onClick={() => send({ type: 'newClaim', seatId: current.id })}>Someone else saw it: new code</button>
          </div>
        </div>
      )}

      {stage === 'joined' && current && (
        <div className="hand-out-body">
          <div className="joined-tick">✓</div>
          <h1>{current.name} is in</h1>
          <p className="muted">{next ? `Pass the phone back. Next up: ${next.name}.` : 'That was the last seat.'}</p>
          <button type="button" className="primary big wide" onClick={toCover}>{next ? 'Continue' : 'Finish'}</button>
        </div>
      )}
    </div>
  )
}

function availableBluffs(state: GameState, slot: number) {
  const taken = new Set([...state.seats.flatMap((s) => [s.characterId, s.shownCharacterId]), ...state.bluffs.filter((_, i) => i !== slot)])
  return state.scriptCharacterIds.filter((id) => ['townsfolk', 'outsider'].includes(BY_ID[id].team) && (!taken.has(id) || state.bluffs[slot] === id))
}

function SetupWarnings({ state }: { state: GameState }) {
  const ids = state.seats.map((s) => s.characterId)
  const notes = CHARACTERS.filter((c) => c.setupNote && ids.includes(c.id)).map((c) => `${c.name}: ${c.setupNote}`)
  const shown = new Set(state.seats.map((s) => s.shownCharacterId))
  const clash = state.bluffs.filter((b) => b && (ids.includes(b) || shown.has(b)))
  return (
    <>
      {notes.map((n) => <p key={n} className="note small">{n}</p>)}
      {clash.length > 0 && <p className="error small">Bluff {clash.map(chName).join(', ')} is in play or shown to someone.</p>}
    </>
  )
}

function CustomScriptSheet({ state, send, onClose }: { state: GameState; send: Send; onClose: () => void }) {
  const [name, setName] = useState(SCRIPTS.some((s) => s.name === state.scriptName) ? 'My script' : state.scriptName)
  const [selected, setSelected] = useState<string[]>(state.scriptCharacterIds)
  const [isTeensy, setIsTeensy] = useState(state.isTeensy)
  const [importText, setImportText] = useState('')
  const [importNote, setImportNote] = useState('')
  const teams: Team[] = ['townsfolk', 'outsider', 'minion', 'demon']
  const limits: Record<string, number> = isTeensy ? { townsfolk: 6, outsider: 2, minion: 2, demon: 1 } : { townsfolk: 13, outsider: 4, minion: 4, demon: 4 }

  const runImport = () => {
    try {
      const raw = JSON.parse(importText) as (string | { id: string; name?: string })[]
      const meta = raw.find((x) => typeof x === 'object' && x.id === '_meta') as { name?: string } | undefined
      const ids = raw.map((x) => (typeof x === 'string' ? x : x.id).toLowerCase().replace(/[^a-z]/g, ''))
      const known = ids.filter((id) => BY_ID[id] && BY_ID[id].team !== 'traveller' && BY_ID[id].team !== 'fabled')
      const unknown = ids.filter((id) => !BY_ID[id] && id !== 'meta')
      setSelected(known)
      if (meta?.name) setName(meta.name)
      setImportNote(`Imported ${known.length} characters.${unknown.length ? ` Not available yet: ${unknown.join(', ')}.` : ''}`)
    } catch {
      setImportNote('That is not valid script JSON.')
    }
  }

  return (
    <Sheet title="Custom script" onClose={onClose}>
      <label>Name<input value={name} onChange={(e) => setName(e.target.value)} /></label>
      <label className="toggle"><input type="checkbox" checked={isTeensy} onChange={(e) => setIsTeensy(e.target.checked)} /> Teensyville (5 to 6 players: 6 Townsfolk, 2 Outsiders, 2 Minions, 1 Demon)</label>
      {teams.map((team) => {
        const chosen = selected.filter((id) => BY_ID[id].team === team).length
        return (
          <section key={team}>
            <h3 className={teamClass(team)}>{TEAM_LABEL[team]} <span className={`small ${chosen > limits[team] ? 'error' : 'muted'}`}>{chosen}/{limits[team]}</span></h3>
            <div className="chips">
              {CHARACTERS.filter((c) => c.team === team).map((c) => (
                <button key={c.id} type="button" className={`chip ${selected.includes(c.id) ? 'is-on' : ''}`} onClick={() => setSelected(selected.includes(c.id) ? selected.filter((x) => x !== c.id) : [...selected, c.id])}>{c.name}</button>
              ))}
            </div>
          </section>
        )
      })}
      <details>
        <summary>Import script JSON</summary>
        <textarea rows={4} value={importText} onChange={(e) => setImportText(e.target.value)} placeholder='[{"id":"_meta","name":"…"},"washerwoman","chef",…]' />
        <button type="button" onClick={runImport}>Import</button>
        {importNote && <p className="small muted">{importNote}</p>}
      </details>
      <button type="button" className="primary wide" disabled={!selected.some((id) => BY_ID[id].team === 'demon')}
        onClick={() => { send({ type: 'setScript', scriptName: name.trim() || 'Custom script', characterIds: selected, isTeensy }); onClose() }}>
        Use this script
      </button>
    </Sheet>
  )
}

const DEATH_REMINDER = /^(dead|died today|executed)$/i

const isExecuted = (state: GameState, s: Seat) => s.deathCause ? s.deathCause === 'executed' : state.executions.some((e) => e.seatId === s.id)

function deathNote(state: GameState, s: Seat) {
  const execution = isExecuted(state, s) && findLast(state.executions, (e) => e.seatId === s.id)
  if (execution) return `Executed on Day ${execution.day}`
  const killer = s.reminders.find((r) => DEATH_REMINDER.test(r.text) && BY_ID[r.sourceId])
  return killer ? `Killed by the ${BY_ID[killer.sourceId].name}` : 'Killed'
}

function seatMarks(s: Seat): Mark[] {
  const marks: Mark[] = []
  if (s.diesAtDawn) marks.push({ key: 'dawn', icon: '🗡️', label: 'Dies at dawn', isDanger: true })
  if (s.alignment !== defaultAlignment(s.characterId ?? '')) marks.push({ key: 'align', icon: s.alignment === 'evil' ? '😈' : '😇', label: s.alignment === 'evil' ? 'Turned evil' : 'Turned good', isDanger: s.alignment === 'evil' })
  for (const r of s.reminders.filter((r) => !(s.isDead && DEATH_REMINDER.test(r.text)))) marks.push({ key: r.id, icon: reminderIcon(r.text), label: r.sourceId && BY_ID[r.sourceId] ? `${r.text} (${BY_ID[r.sourceId].name})` : r.text })
  return marks
}

function GrimoireTab({ state, onSelect, send, onHandOut }: { state: GameState; onSelect: (id: string) => void; send: Send; onHandOut: () => void }) {
  const [isList, setIsList] = useState(false)
  const circle = state.seats.map((s) => ({
    id: s.id, name: s.name, characterId: s.characterId, isDead: s.isDead, hasGhostVote: s.hasGhostVote, deathNote: s.isDead ? deathNote(state, s) : undefined, isExecuted: s.isDead && isExecuted(state, s),
    role: s.characterId === s.shownCharacterId ? chName(s.characterId) : `${chName(s.characterId)} (${chName(s.shownCharacterId)})`,
    badge: <Marks marks={seatMarks(s)} />,
  }))
  const legend = uniqBy(state.seats.flatMap(seatMarks), 'label')
  const waiting = state.seats.filter((s) => !s.hasDevice)
  return (
    <div className="stack-lg">
      <PlayAgainCard state={state} send={send} />
      {state.phase !== 'lobby' && state.phase !== 'ended' && waiting.length > 0 && (
        <div className="note row-between">
          <span className="small">{waiting.map((s) => s.name).join(', ')} {waiting.length === 1 ? "hasn't" : "haven't"} scanned in yet.</span>
          <button type="button" onClick={onHandOut}>Hand out codes</button>
        </div>
      )}
      <div className="row-between">
        <span className="muted small">{aliveCount(state.seats)} of {state.seats.length} alive</span>
        <button type="button" className="ghost" onClick={() => setIsList(!isList)}>{isList ? 'Circle view' : 'List view'}</button>
      </div>
      {isList ? (
        <div className="stack">
          {state.seats.map((s) => (
            <button key={s.id} type="button" className={`grim-row ${s.isDead ? 'is-dead' : ''}`} onClick={() => onSelect(s.id)}>
              <Token characterId={s.characterId} size="sm" isDead={s.isDead} />
              <div className="grow">
                <div><strong>{s.name}</strong> <span className={teamClass(teamOf(s.characterId) ?? undefined)}>{chName(s.characterId)}</span>{s.shownCharacterId !== s.characterId && <span className="muted"> · thinks {chName(s.shownCharacterId)}</span>}</div>
                <div className="chips small">
                  {s.isDead && <span className="chip">{isExecuted(state, s) ? '⚖' : '☠'} {deathNote(state, s)} · {s.hasGhostVote ? 'ghost vote' : 'no vote'}</span>}
                  {seatMarks(s).map((m) => <span key={m.key} className={`chip ${m.isDanger ? 'is-danger' : ''}`}>{m.icon} {m.label}</span>)}
                </div>
              </div>
            </button>
          ))}
        </div>
      ) : (
        <>
          <TownCircle seats={circle} onSelect={onSelect} centre={<div className="centre-stats"><strong>{aliveCount(state.seats)}</strong><span>alive</span><small>{voteThreshold(state.seats)} to execute</small></div>} />
          {legend.length > 0 && <div className="legend">{legend.map((m) => <span key={m.label}>{m.icon} {m.label}</span>)}</div>}
        </>
      )}
      {state.phase === 'ended' && <GameSummary state={state} />}
      <details className="small">
        <summary>Demon bluffs: {state.bluffs.map(chName).join(', ') || 'none'}</summary>
        <div className="stack">{state.bluffs.map((b) => <p key={b} className="small"><strong>{chName(b)}</strong> {BY_ID[b]?.ability}</p>)}</div>
      </details>
      {state.fabledIds.length > 0 && (
        <details className="small">
          <summary>Fabled: {state.fabledIds.map(chName).join(', ')}</summary>
          {state.fabledIds.map((id) => <p key={id} className="small"><strong className="team-fabled">{chName(id)}</strong> {BY_ID[id].ability}</p>)}
          {state.fabledIds.includes('toymaker') && <p className="note small">Demon has skipped an attack {state.toymakerSkips} time{state.toymakerSkips === 1 ? '' : 's'}{state.toymakerSkips === 0 ? ': they must skip at least once before the game ends.' : '.'}</p>}
        </details>
      )}
      {state.phase !== 'ended' && <SpyGrimoireCard state={state} send={send} />}
      {state.phase !== 'ended' && state.phase !== 'lobby' && <AddTraveller state={state} send={send} />}
      {state.phase !== 'ended' && state.phase !== 'lobby' && (
        <details className="small">
          <summary>End the game</summary>
          <div className="row">
            <button type="button" onClick={() => confirm('End the game with good winning?') && send({ type: 'endGame', winner: 'good' })}>Good wins</button>
            <button type="button" onClick={() => confirm('End the game with evil winning?') && send({ type: 'endGame', winner: 'evil' })}>Evil wins</button>
          </div>
        </details>
      )}
    </div>
  )
}

function PlayAgainCard({ state, send }: { state: GameState; send: Send }) {
  if (state.phase !== 'ended') return null
  const playAgain = () => confirm("Start a new game with these players? This game's summary and notes will be cleared from every phone.") && send({ type: 'playAgain' })
  return (
    <div className="card">
      <h2>Play again?</h2>
      <p className="muted small">Same players, same seats, and nobody who is already in needs to scan again. You can add, remove and reorder players in Setup before you deal.</p>
      <button type="button" className="primary wide" onClick={playAgain}>New game with these players</button>
    </div>
  )
}

function GameOverCard({ state, send }: { state: GameState; send: Send }) {
  const [dismissedKey, setDismissedKey] = useState<string | null>(null)
  const check = gameOverCheck(state)
  const key = check && `${check.winner}:${check.reason}`
  if (!check || key === dismissedKey) return null
  const winnerLabel = check.winner === 'good' ? 'Good wins' : 'Evil wins'
  return (
    <div className="card game-over-card">
      <div className="eyebrow">The game may be over</div>
      <h2>{winnerLabel}?</h2>
      <p>{check.reason}</p>
      {check.caveats.map((c) => <p key={c} className="note small">{c}</p>)}
      <div className="row">
        <button type="button" className="ghost" onClick={() => setDismissedKey(key)}>Not yet</button>
        <button type="button" className="primary grow" onClick={() => send({ type: 'endGame', winner: check.winner })}>End game: {winnerLabel.toLowerCase()}</button>
      </div>
    </div>
  )
}

function SeatSheet({ state, seat, isConnected, send, onClose, onHandOut }: { state: GameState; seat: Seat; isConnected: boolean; send: Send; onClose: () => void; onHandOut: () => void }) {
  const [characterId, setCharacterId] = useState(seat.characterId ?? '')
  const [shownCharacterId, setShownCharacterId] = useState(seat.shownCharacterId ?? '')
  const [alignment, setAlignment] = useState<Alignment>(seat.alignment)
  const [shownAlignment, setShownAlignment] = useState<Alignment>(seat.shownAlignment)
  const [shouldNotify, setShouldNotify] = useState(true)
  const [reminderText, setReminderText] = useState('')
  const [messageText, setMessageText] = useState('')
  const [name, setName] = useState(seat.name)
  const isDirty = characterId !== (seat.characterId ?? '') || shownCharacterId !== (seat.shownCharacterId ?? '') || alignment !== seat.alignment || shownAlignment !== seat.shownAlignment

  const inPlaySources = [...new Set(state.seats.map((s) => s.characterId).concat(state.fabledIds))].filter((id): id is string => !!id && !!BY_ID[id]?.reminders.length)
  const scriptSet = new Set(state.scriptCharacterIds)
  const options = (filter: (id: string) => boolean) => (
    <>
      <option value="">No character</option>
      {(['townsfolk', 'outsider', 'minion', 'demon', 'traveller'] as Team[]).map((team) => (
        <optgroup key={team} label={TEAM_LABEL[team]}>
          {CHARACTERS.filter((c) => c.team === team && filter(c.id)).sort((a, b) => Number(scriptSet.has(b.id)) - Number(scriptSet.has(a.id))).map((c) => (
            <option key={c.id} value={c.id}>{c.name}{scriptSet.has(c.id) ? '' : ' (off script)'}</option>
          ))}
        </optgroup>
      ))}
    </>
  )

  const changeCharacter = (id: string) => {
    setCharacterId(id)
    const a = defaultAlignment(id)
    setAlignment(a)
    setShownAlignment(id === 'lunatic' ? 'evil' : a)
    if (id !== 'drunk' && id !== 'lunatic') setShownCharacterId(id)
  }

  const addReminder = (text: string, sourceId: string) => text.trim() && send({ type: 'addReminder', seatId: seat.id, text: text.trim(), sourceId })

  return (
    <Sheet title={<><Token characterId={seat.characterId} size="sm" isDead={seat.isDead} /> {seat.name}</>} onClose={onClose}>
      {seat.characterId && (
        <div className={`seat-ability ${teamClass(teamOf(seat.characterId) ?? undefined)}`}>
          <strong>{chName(seat.characterId)}</strong>{seat.shownCharacterId !== seat.characterId && <span className="muted"> · thinks they are the {chName(seat.shownCharacterId)}</span>}
          <p className="small">{BY_ID[seat.characterId]?.ability}</p>
          {seat.reminders.length > 0 && <p className="tiny muted">{seat.reminders.map((r) => `${reminderIcon(r.text)} ${r.text}`).join(' · ')}</p>}
        </div>
      )}
      <details className="sheet-section">
        <summary>Character</summary>
        <div className="stack">
        <label>True character<select value={characterId} onChange={(e) => changeCharacter(e.target.value)}>{options(() => true)}</select></label>
        <label>They think they are<select value={shownCharacterId} onChange={(e) => setShownCharacterId(e.target.value)}>{options(() => true)}</select></label>
        <AlignmentChips label="True alignment" value={alignment} onChange={setAlignment} />
        <div className="row">
          <span className="small muted">They think they are</span>
          {(['good', 'evil'] as Alignment[]).map((a) => <button key={a} type="button" className={`chip ${shownAlignment === a ? 'is-on' : ''}`} onClick={() => setShownAlignment(a)}>{a}</button>)}
        </div>
        {state.phase !== 'lobby' && <label className="toggle"><input type="checkbox" checked={shouldNotify} onChange={(e) => setShouldNotify(e.target.checked)} /> Tell them on their phone ("You are now the …")</label>}
        <button type="button" className="primary" disabled={!isDirty || !characterId}
          onClick={() => send({ type: 'setCharacter', seatId: seat.id, characterId, shownCharacterId: shownCharacterId || characterId, alignment, shownAlignment, shouldNotify })}>
          Save character
        </button>
      </div>
      </details>

      <details className="sheet-section">
        <summary>Reminders</summary>
        <div className="stack">
        <div className="chips">
          {seat.reminders.map((r) => (
            <button key={r.id} type="button" className="chip is-on" onClick={() => send({ type: 'removeReminder', seatId: seat.id, reminderId: r.id })}>{r.text} <span className="muted">({chName(r.sourceId)}) ×</span></button>
          ))}
          {!seat.reminders.length && <span className="muted small">None</span>}
        </div>
        <div className="chips">
          {inPlaySources.flatMap((id) => BY_ID[id].reminders.map((text) => (
            <button key={`${id}-${text}`} type="button" className={`chip ${teamClass(BY_ID[id].team)}`} onClick={() => addReminder(text, id)}>+ {text} <span className="muted">{BY_ID[id].name}</span></button>
          )))}
          {EFFECT_REMINDERS.map((text) => <button key={text} type="button" className="chip" onClick={() => addReminder(text, 'storyteller')}>+ {text}</button>)}
        </div>
        <form className="row" onSubmit={(e) => { e.preventDefault(); addReminder(reminderText, 'storyteller'); setReminderText('') }}>
          <input value={reminderText} onChange={(e) => setReminderText(e.target.value)} placeholder="Custom reminder" />
          <button type="submit">Add</button>
        </form>
      </div>
      </details>

      <details className="sheet-section">
        <summary>Life</summary>
        <div className="stack">
        <div className="row wrap">
          {seat.isDead
            ? <button type="button" onClick={() => send({ type: 'setDead', seatId: seat.id, isDead: false })}>Bring back to life</button>
            : <button type="button" className="danger" onClick={() => send({ type: 'setDead', seatId: seat.id, isDead: true })}>Dies now (public)</button>}
          {!seat.isDead && state.phase === 'night' && (
            <button type="button" className={seat.diesAtDawn ? 'is-on' : ''} onClick={() => send({ type: 'setDiesAtDawn', seatId: seat.id, diesAtDawn: !seat.diesAtDawn })}>{seat.diesAtDawn ? 'Cancel death at dawn' : 'Dies at dawn'}</button>
          )}
          {seat.isDead && <button type="button" onClick={() => send({ type: 'setGhostVote', seatId: seat.id, hasGhostVote: !seat.hasGhostVote })}>{seat.hasGhostVote ? 'Use up ghost vote' : 'Restore ghost vote'}</button>}
        </div>
      </div>
      </details>

      <KnownTeamSection state={state} seat={seat} send={send} />

      <LedgerList state={state} seatId={seat.id} title={`${seat.name}'s history`} send={send} isCollapsed />

      <details className="sheet-section">
        <summary>Private message</summary>
        <div className="stack">
        <textarea rows={2} value={messageText} onChange={(e) => setMessageText(e.target.value)} placeholder="Send something to just this player" />
        {state.phase === 'day' && <p className="muted small">Sent by day, this reaches their phone at nightfall.</p>}
        <button type="button" disabled={!messageText.trim()} onClick={() => { send({ type: 'sendMessage', to: [seat.id], title: 'From the Storyteller', body: messageText.trim() }); recordMessages(state, send, [seat.id], messageText.trim()); setMessageText('') }}>Send to {seat.name}</button>
      </div>
      </details>

      <details className="sheet-section">
        <summary>Seat</summary>
        <div className="stack">
        <form className="row" onSubmit={(e) => { e.preventDefault(); send({ type: 'renameSeat', seatId: seat.id, name }) }}>
          <input value={name} onChange={(e) => setName(e.target.value)} />
          <button type="submit">Rename</button>
        </form>
        <p className="small muted">{isConnected ? 'Phone connected.' : seat.hasDevice ? 'Phone joined but not connected right now.' : 'No phone has claimed this seat.'}</p>
        <div className="row wrap">
          {seat.hasDevice
            ? <button type="button" onClick={() => confirm(`Reset ${seat.name}'s phone? Their current phone is signed out and you get a new seat code.`) && send({ type: 'resetDevice', seatId: seat.id })}>Move to another phone</button>
            : <button type="button" onClick={onHandOut}>Show {seat.name}'s seat code</button>}
          {state.phase === 'lobby' && <button type="button" className="danger" onClick={() => { send({ type: 'removeSeat', seatId: seat.id }); onClose() }}>Remove seat</button>}
        </div>
      </div>
      </details>
    </Sheet>
  )
}

function NightTab({ state, send, onShow, onSelect }: { state: GameState; send: Send; onShow: (d: Draft) => void; onSelect: (id: string) => void }) {
  const steps = useMemo(() => nightSteps(state), [state])
  const keys = steps.map((s) => s.key).join(',')
  const place = useRef({ keys, key: steps[state.nightStep]?.key })
  useEffect(() => {
    const previous = place.current
    const moved = keys !== previous.keys && previous.key ? steps.findIndex((s) => s.key === previous.key) : -1
    if (moved >= 0 && moved !== state.nightStep) send({ type: 'setNightStep', nightStep: moved })
    place.current = { keys, key: steps[moved >= 0 ? moved : state.nightStep]?.key }
  }, [keys, state.nightStep])
  if (state.phase !== 'night') {
    return <div className="card"><h2>It is not night</h2><p className="muted">{state.phase === 'lobby' ? 'Deal characters in Setup to begin Night 1.' : 'Start the night from the Day tab.'}</p></div>
  }
  const index = Math.min(state.nightStep, steps.length - 1)
  const step = steps[index]
  const goTo = (i: number) => send({ type: 'setNightStep', nightStep: Math.max(0, Math.min(steps.length - 1, i)) })
  const nextIndex = steps.findIndex((s, i) => i > index && (!s.isSkipped || s.key === 'dawn'))
  const previousIndex = findLastIndex(steps, (s, i) => i < index && !s.isSkipped)
  const pending = state.seats.filter((s) => s.diesAtDawn)

  return (
    <div className="stack-lg">
      <div className="step-strip">
        {steps.map((s, i) => (
          <button key={s.key} type="button" className={`step-chip ${i === index ? 'is-active' : ''} ${i < index ? 'is-done' : ''} ${s.isSkipped ? 'is-skipped' : ''}`} onClick={() => goTo(i)}>{s.title}</button>
        ))}
      </div>
      <StepCard key={`${state.nightNumber}-${step.key}`} state={state} step={step} send={send} onShow={onShow} onSelect={onSelect} />
      {pending.length > 0 && <p className="note small">Dying at dawn: {pending.map((s) => s.name).join(', ')}</p>}
      <div className="row-between sticky-actions">
        <button type="button" onClick={() => goTo(previousIndex)} disabled={previousIndex < 0}>Back</button>
        {step.key === 'dawn'
          ? <button type="button" className="primary" onClick={() => send({ type: 'startDay' })}>Start Day {Math.max(state.dayNumber + 1, state.nightNumber)}</button>
          : <button type="button" className="primary" onClick={() => goTo(nextIndex)}>Next: {steps[nextIndex]?.title}</button>}
      </div>
    </div>
  )
}

function StepCard({ state, step, send, onShow, onSelect }: { state: GameState; step: NightStep; send: Send; onShow: (d: Draft) => void; onSelect: (id: string) => void }) {
  const ch = BY_ID[step.characterId]
  const choose = ch?.choose ?? 0
  const [picks, setPicks] = useState<string[]>([])
  const [chars, setChars] = useState<string[]>([])
  const actor = step.seats[0]
  const [drafts, setDrafts] = useState<Draft[]>(() => suggest(state, step, actor, []))
  const [sentIndexes, setSentIndexes] = useState<number[]>([])
  const isToymakerDemonStep = state.fabledIds.includes('toymaker') && ch?.team === 'demon'
  const promptSpec = actor ? promptSpecFor(state, step, actor) : null
  const prompt = state.prompts?.filter((p) => p.stepKey === step.key && p.night === state.nightNumber && p.seatId === actor?.id && p.status !== 'cancelled').at(-1)
  const hint = choiceHint(state, actor, step.characterId, picks, chars)
  const choiceText = [picks.map((id) => state.seats.find((x) => x.id === id)?.name).join(', '), chars.map(chName).join(', ')].filter(Boolean).join(' · ')
  const answeredIds = prompt?.response?.playerIds ?? []
  const isOverride = answeredIds.length > 0 && !isEqual([...answeredIds].sort(), [...picks].sort())
  const answeredText = answeredIds.map((id) => state.seats.find((x) => x.id === id)?.name).join(', ')
  const autoNote = actor && state.ledger.filter((e) => e.seatId === actor.id && e.night === state.nightNumber && e.kind === 'choice' && /: (your call|no effect|no kill)/.test(e.text)).at(-1)
  const recordChoice = (effect: string) => actor && send({ type: 'record', entry: { seatId: actor.id, characterId: step.characterId, kind: 'choice', text: isOverride ? `Chose ${answeredText}; Storyteller ruled ${choiceText}: ${effect}` : `Chose ${choiceText}: ${effect}`, choice: choiceText, isTrue: null, unreliable: unreliableReason(state, actor) } })

  useEffect(() => {
    if (prompt?.response) {
      setPicks(prompt.response.playerIds)
      setChars(prompt.response.characterIds)
    }
  }, [prompt?.id, prompt?.status])

  useEffect(() => {
    setDrafts(suggest(state, step, actor, picks, chars))
    setSentIndexes([])
  }, [picks.join(','), chars.join(',')])

  const togglePick = (id: string) => setPicks((p) => {
    if (p.includes(id)) return p.filter((x) => x !== id)
    const next = [...p, id]
    return next.slice(Math.max(0, next.length - choose))
  })
  const pickedSeats = picks.map((id) => state.seats.find((s) => s.id === id)).filter((s): s is Seat => !!s)
  const exclusive = ch?.effect === 'reminder'

  return (
    <div className={`card step-card ${ch ? teamClass(ch.team) : ''}`}>
      <div className="row">
        {(ch || step.key === 'newimp') && <Token characterId={ch?.id ?? 'imp'} />}
        <div>
          <h2>{step.title}</h2>
          {step.seats.length > 0 && (
            <div className="small">
              {step.seats.map((s) => (
                <button key={s.id} type="button" className="link" onClick={() => onSelect(s.id)}>
                  {s.name}{s.isDead ? ' (dead)' : ''}{s.characterId === 'drunk' ? ' · actually the Drunk' : ''}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
      <p className="instruction">{step.instruction}</p>
      {step.isSkipped && <p className="note">{step.isSkipped}</p>}
      {step.seats.map((s) => {
        const reason = unreliableReason(state, s)
        return reason ? <p key={s.id} className="warn">{s.name}'s info is unreliable: {reason}. You may give false information.</p> : null
      })}
      {step.key === 'demoninfo' && step.seats.length === 0 && <p className="warn">No Demon in play.</p>}

      {promptSpec && actor && !step.isSkipped && (
        <div className="wake">
          {!prompt && <button type="button" className="primary wide" onClick={() => send({ type: 'createPrompt', prompt: promptSpec })}>Wake {actor.name} on their phone</button>}
          {prompt?.status === 'waiting' && (
            <div className="row-between">
              <span>Waiting for {actor.name} to choose…</span>
              <button type="button" className="ghost" onClick={() => send({ type: 'cancelPrompt', promptId: prompt.id })}>Cancel</button>
            </div>
          )}
          {prompt && prompt.status !== 'waiting' && (
            <div className="row-between">
              <span><strong>{actor.name} chose:</strong> {describeResponse(state, prompt)}</span>
              <button type="button" className="ghost" onClick={() => send({ type: 'createPrompt', prompt: promptSpec })}>Ask again</button>
            </div>
          )}
          <p className="muted small">Or record what they point at below.</p>
        </div>
      )}
      {(ch?.chooseCharacters ?? 0) > 0 && (
        <label>Character they choose
          <select value={chars[0] ?? ''} onChange={(e) => setChars(e.target.value ? [e.target.value] : [])}>
            <option value="">None</option>
            {state.scriptCharacterIds.filter((id) => !ch.characterTeams || ch.characterTeams.includes(BY_ID[id].team)).map((id) => <option key={id} value={id}>{chName(id)}</option>)}
          </select>
        </label>
      )}
      {hint && <p className="note">{hint}</p>}
      {choose > 0 && (
        <>
          <h3>They choose {choose === 1 ? 'a player' : `up to ${choose} players`}</h3>
          <div className="pick-grid">
            {state.seats.map((s) => (
              <button key={s.id} type="button" className={`pick ${picks.includes(s.id) ? 'is-on' : ''} ${s.isDead ? 'is-dead' : ''}`} onClick={() => togglePick(s.id)}>
                <span>{s.name}</span>
                <span className={`small ${teamClass(teamOf(s.characterId) ?? undefined)}`}>{chName(s.characterId)}</span>
                {s.reminders.length > 0 && <span className="tiny muted">{s.reminders.map((r) => r.text).join(', ')}</span>}
              </button>
            ))}
          </div>
          {pickedSeats.length > 0 && (
            <div className="row wrap">
              {exclusive && ch.effectReminder && (pickedSeats.every((s) => s.reminders.some((r) => r.sourceId === ch.id && r.text === ch.effectReminder)) ? (
                <span className="truth is-true">✓ {pickedSeats.map((s) => s.name).join(', ')}: {ch.effectReminder}</span>
              ) : (
                <button type="button" onClick={() => { pickedSeats.forEach((s, i) => send({ type: 'addReminder', seatId: s.id, text: ch.effectReminder!, sourceId: ch.id, isExclusive: i === 0 })); recordChoice(ch.effectReminder!) }}>
                  {isOverride ? 'Instead, mark' : 'Mark'} {pickedSeats.map((s) => s.name).join(', ')}: {ch.effectReminder}
                </button>
              ))}
              {ch.effect === 'kill' && (pickedSeats.every((s) => s.diesAtDawn) ? (
                <span className="truth is-false">✓ {pickedSeats.map((s) => s.name).join(', ')} dies at dawn</span>
              ) : (
                <button type="button" className="danger" onClick={() => {
                  if (isOverride) for (const id of answeredIds) if (!picks.includes(id)) send({ type: 'setDiesAtDawn', seatId: id, diesAtDawn: false })
                  pickedSeats.forEach((s) => send({ type: 'setDiesAtDawn', seatId: s.id, diesAtDawn: true, killerId: ch.id }))
                  recordChoice('dies at dawn')
                }}>
                  {isOverride ? 'Instead, kill' : 'Kill'} {pickedSeats.map((s) => s.name).join(', ')} at dawn
                </button>
              ))}
            </div>
          )}
          {step.characterId === 'imp' && actor && picks.includes(actor.id) && <StarPass state={state} imp={actor} send={send} />}
          {autoNote && !isOverride && <p className="warn small">{autoNote.text}</p>}
          {isOverride && <p className="note small">{actor?.name} chose {answeredText}. You've picked someone else, so your ruling is logged alongside their choice.</p>}
          {ch?.effect === 'kill' && <p className="muted small">Check protection first: Safe, Protected, Soldier, Tea Lady, Fool, Sailor, Mayor bounce, Goon, Fang Gu jump. Deaths are only shown to players at dawn.</p>}
          {step.characterId === 'pukka' && <p className="muted small">The player poisoned last night by the Pukka dies tonight.</p>}
        </>
      )}

      {isToymakerDemonStep && (
        <div className="note">
          <strong>Toymaker:</strong> the Demon may choose not to attack tonight. Skipped so far: {state.toymakerSkips}.
          <button type="button" onClick={() => { send({ type: 'toymakerSkip' }); recordChoice('no attack (Toymaker)') }}>Demon chose not to attack</button>
        </div>
      )}

      {drafts.map((draft, i) => (
        <DraftCard key={`${i}-${draft.body.length === 0}`} state={state} step={step} draft={draft} choice={choiceText}
          isSent={sentIndexes.includes(i)} onShow={onShow}
          onChange={(d) => setDrafts(drafts.map((x, j) => (j === i ? d : x)))}
          onReroll={() => setDrafts(drafts.map((d, j) => (j === i ? suggest(state, step, actor, picks, chars)[i] ?? d : d)))}
          onSend={(d, isTrue, isOnPhone) => {
            if (isOnPhone) send({ type: 'sendMessage', to: d.to, title: d.title, body: d.body })
            const recipient = state.seats.find((x) => x.id === d.to[0])
            if (d.team) send({ type: 'setKnownTeam', seatId: d.to[0], team: d.team })
            if (recipient) send({ type: 'record', entry: { seatId: recipient.id, characterId: step.characterId, kind: 'info', text: isOnPhone ? d.body : `${d.body}\n(shown on the Storyteller's screen)`, choice: recipient.id === actor?.id ? choiceText : '', isTrue, unreliable: unreliableReason(state, recipient) } })
            if (prompt?.status === 'answered') send({ type: 'resolvePrompt', promptId: prompt.id })
            setSentIndexes([...sentIndexes, i])
          }} />
      ))}
      {actor && <LedgerList state={state} seatId={actor.id} title={`${actor.name}'s history`} isCollapsed />}
      {actor && <FreeMessage state={state} defaultTo={step.seats.map((s) => s.id)} send={send} />}
    </div>
  )
}

function RequestCard({ state, prompt, send, onShow }: { state: GameState; prompt: Prompt; send: Send; onShow: (d: Draft) => void }) {
  const [reply, setReply] = useState('')
  const seat = state.seats.find((s) => s.id === prompt.seatId)
  const reason = seat ? unreliableReason(state, seat) : null
  const [isReplyTrue, setIsReplyTrue] = useState(!reason)
  if (!seat) return null
  const response = prompt.response ?? { playerIds: [], characterIds: [], text: '' }
  const hint = choiceHint(state, seat, prompt.characterId, response.playerIds, response.characterIds)
  const targets = response.playerIds.map((id) => state.seats.find((s) => s.id === id)).filter((s): s is Seat => !!s)
  const actual = seat.characterId ? BY_ID[seat.characterId] : undefined
  const canKill = state.phase === 'day' || actual?.effect === 'kill'
  const resolve = () => {
    send({ type: 'resolvePrompt', promptId: prompt.id })
    send({ type: 'record', entry: { seatId: seat.id, characterId: prompt.characterId, kind: 'choice', text: `${prompt.title}: ${describeResponse(state, prompt)}`, choice: describeResponse(state, prompt), isTrue: null, unreliable: reason } })
  }
  const isAbility = prompt.origin === 'player' && prompt.title === 'Ability'
  const believesArtist = seat.shownCharacterId === 'artist'
  const question = response.text.trim()
  const showAndClose = (body: string, ledgerText: string, isTrue: boolean) => {
    onShow({ to: [seat.id], title: 'The Storyteller', body })
    send({ type: 'record', entry: { seatId: seat.id, characterId: seat.shownCharacterId ?? '', kind: 'info', text: `${ledgerText}\n(shown on the Storyteller's screen)`, choice: question, isTrue, unreliable: reason } })
    send({ type: 'resolvePrompt', promptId: prompt.id })
  }
  const answerArtist = (answer: 'Yes' | 'No') => {
    send({ type: 'addReminder', seatId: seat.id, text: 'No ability', sourceId: 'artist' })
    showAndClose(answer, `Artist: ${question ? `"${question}"` : 'question asked aloud'}: ${answer}`, isReplyTrue)
  }
  const sendReply = () => {
    send({ type: 'sendMessage', to: [seat.id], title: 'From the Storyteller', body: reply.trim() })
    send({ type: 'record', entry: { seatId: seat.id, characterId: prompt.characterId, kind: 'info', text: reply.trim(), choice: describeResponse(state, prompt), isTrue: isReplyTrue, unreliable: reason } })
    setReply('')
  }

  return (
    <div className="card request-card">
      <div className="eyebrow">{prompt.at} · {seat.name} · {chName(seat.characterId)}{seat.shownCharacterId !== seat.characterId ? ` (thinks ${chName(seat.shownCharacterId)})` : ''}</div>
      <h3>{prompt.title}</h3>
      <p className="pre">{describeResponse(state, prompt)}</p>
      {reason && <p className="warn small">Unreliable: {reason}.</p>}
      {hint && <p className="note small">{hint}</p>}
      <div className="row wrap">
        {canKill && targets.map((t) => !t.isDead && (
          <button key={t.id} type="button" className="danger" onClick={() => send(state.phase === 'night' ? { type: 'setDiesAtDawn', seatId: t.id, diesAtDawn: true, killerId: actual?.id } : { type: 'setDead', seatId: t.id, isDead: true })}>
            Kill {t.name}{state.phase === 'night' ? ' at dawn' : ''}
          </button>
        ))}
        {actual?.effect === 'reminder' && actual.effectReminder && targets.length > 0 && (
          <button type="button" onClick={() => targets.forEach((t, i) => send({ type: 'addReminder', seatId: t.id, text: actual.effectReminder!, sourceId: actual.id, isExclusive: i === 0 }))}>
            Mark {targets.map((t) => t.name).join(', ')}: {actual.effectReminder}
          </button>
        )}
        {prompt.origin === 'player' && prompt.title !== 'Private message' && !believesArtist && seat.shownCharacterId && BY_ID[seat.shownCharacterId]?.reminders.includes('No ability') && (
          <button type="button" onClick={() => send({ type: 'addReminder', seatId: seat.id, text: 'No ability', sourceId: seat.shownCharacterId! })}>Mark ability used</button>
        )}
      </div>
      {isAbility && believesArtist && (
        <div className="draft">
          <span className="eyebrow">Answer the Artist's question</span>
          {seat.reminders.some((r) => r.text === 'No ability' && r.sourceId === 'artist') && <p className="warn small">{seat.name} has already used the Artist ability.</p>}
          {reason && <p className="muted small">{seat.name} believes they are the Artist, so answer anyway. The answer can be wrong; mark it True or False for the ledger.</p>}
          <div className="row wrap">
            <TruthChips isTrue={isReplyTrue} onChange={setIsReplyTrue} />
            <button type="button" className="primary" onClick={() => answerArtist('Yes')}>Show: Yes</button>
            <button type="button" className="primary" onClick={() => answerArtist('No')}>Show: No</button>
          </div>
        </div>
      )}
      {isAbility && !believesArtist && (
        <button type="button" onClick={() => showAndClose("You don't have this ability.", `Asked to use an ability they don't have${question ? `: "${question}"` : ''}`, true)}>
          Show: you don't have this ability
        </button>
      )}
      <textarea rows={2} value={reply} onChange={(e) => setReply(e.target.value)} placeholder={`Reply privately to ${seat.name}, or announce to everyone`} />
      {state.phase === 'day' && <p className="muted small">Private replies reach {seat.name}'s phone at nightfall, so nobody can show them around by day. To tell them now, use Show on my screen.</p>}
      <div className="row wrap">
        <TruthChips isTrue={isReplyTrue} onChange={setIsReplyTrue} />
        <button type="button" disabled={!reply.trim()} onClick={sendReply}>Reply to {seat.name}</button>
        <button type="button" disabled={!reply.trim()} onClick={() => { onShow({ to: [seat.id], title: 'From the Storyteller', body: reply.trim() }); send({ type: 'record', entry: { seatId: seat.id, characterId: prompt.characterId, kind: 'info', text: `${reply.trim()}\n(shown on the Storyteller's screen)`, choice: describeResponse(state, prompt), isTrue: isReplyTrue, unreliable: reason } }); setReply('') }}>Show on my screen</button>
        <button type="button" disabled={!reply.trim()} onClick={() => { send({ type: 'sendMessage', to: ['all'], title: 'Announcement', body: reply.trim() }); setReply('') }}>Announce</button>
      </div>
      <button type="button" className="primary wide" onClick={resolve}>Done</button>
    </div>
  )
}

const KNOWN_ROLES: KnownPlayer['role'][] = ['minion', 'demon', 'lunatic']
const KNOWN_LABEL: Record<KnownPlayer['role'], string> = { minion: 'Minion', demon: 'Demon', lunatic: 'Lunatic' }

function TeamPicker({ state, seatId, team, onChange }: { state: GameState; seatId: string; team: KnownPlayer[]; onChange: (team: KnownPlayer[]) => void }) {
  const roles = KNOWN_ROLES.filter((r) => r !== 'lunatic' || state.scriptCharacterIds.includes('lunatic'))
  const roleOf = (id: string) => team.find((k) => k.seatId === id)?.role
  const cycle = (id: string) => {
    const current = roleOf(id)
    const next = roles[current ? roles.indexOf(current) + 1 : 0]
    const others = team.filter((k) => k.seatId !== id)
    onChange(next ? [...others, { seatId: id, role: next }] : others)
  }
  return (
    <div className="chips">
      {state.seats.filter((s) => s.id !== seatId).map((s) => {
        const role = roleOf(s.id)
        return <button key={s.id} type="button" className={`chip ${role ? 'is-on' : ''}`} onClick={() => cycle(s.id)}>{s.name}{role && `: ${KNOWN_LABEL[role]}`}</button>
      })}
    </div>
  )
}

function KnownTeamSection({ state, seat, send }: { state: GameState; seat: Seat; send: Send }) {
  if (state.phase !== 'night' && state.phase !== 'day') return null
  return (
    <details className="sheet-section">
      <summary>Evil players they know</summary>
      <div className="stack">
        <p className="muted small">Marked on {seat.name}'s Town tab at night. Filled in when you give them their evil team. Tap a player to change it: this doesn't send a message.</p>
        <TeamPicker state={state} seatId={seat.id} team={state.knownTeams?.[seat.id] ?? []} onChange={(team) => send({ type: 'setKnownTeam', seatId: seat.id, team })} />
      </div>
    </details>
  )
}

function DraftCard({ state, step, draft, choice, isSent, onChange, onReroll, onSend, onShow }: {
  state: GameState; step: NightStep; draft: Draft; choice: string; isSent: boolean
  onChange: (d: Draft) => void; onReroll: () => void; onSend: (d: Draft, isTrue: boolean | null, isOnPhone: boolean) => void; onShow: (d: Draft) => void
}) {
  const [isCustomText, setIsCustomText] = useState(false)
  const recipient = state.seats.find((s) => s.id === draft.to[0])
  const [isManualTrue, setIsManualTrue] = useState(!(recipient && unreliableReason(state, recipient)))
  const checked = draft.info && !isCustomText ? checkInfo(state, step.characterId, recipient, draft.info) : null
  const isTrue = checked ?? isManualTrue
  const { blocker, note } = draft.info && !isCustomText ? infoCheck(state, step.characterId, recipient, draft.info) : { blocker: null, note: null }
  const updateInfo = (info: InfoFields) => {
    setIsCustomText(false)
    onChange({ ...draft, info, body: renderInfo(state, step.characterId, info) })
  }

  return (
    <div className="draft">
      <div className="row-between">
        <span className="eyebrow">To {draft.to.map((id) => state.seats.find((s) => s.id === id)?.name).join(', ')} {isSent && '· sent ✓'}</span>
        {checked !== null ? (
          <span className={`truth ${checked ? 'is-true' : 'is-false'}`}>{checked ? 'Matches the Grimoire' : 'False info'}</span>
        ) : (
          <span className="row">
            <button type="button" className={`chip ${isManualTrue ? 'is-on' : ''}`} onClick={() => setIsManualTrue(true)}>True</button>
            <button type="button" className={`chip ${!isManualTrue ? 'is-on' : ''}`} onClick={() => setIsManualTrue(false)}>False</button>
          </span>
        )}
      </div>
      {draft.info && <InfoEditor state={state} characterId={step.characterId} actorId={recipient?.id} info={draft.info} onChange={updateInfo} />}
      {draft.team && recipient && (
        <>
          <span className="tiny muted">Marked on their Town tab at night. Tap a player to change it.</span>
          <TeamPicker state={state} seatId={recipient.id} team={draft.team} onChange={(team) => onChange({ ...draft, team, body: draft.body.replace(teamText(state, draft.team ?? []), () => teamText(state, team)) })} />
        </>
      )}
      <label className="field">
        <span className="tiny muted">Heading on their phone</span>
        <input value={draft.title} onChange={(e) => onChange({ ...draft, title: e.target.value })} />
      </label>
      <textarea rows={Math.min(8, draft.body.split('\n').length + 1)} value={draft.body} onChange={(e) => { setIsCustomText(true); onChange({ ...draft, body: e.target.value }) }} />
      {isCustomText && draft.info && <p className="muted small">Text edited by hand: mark it True or False for the ledger, or change a control above to go back to the generated text.</p>}
      {blocker && <p className="warn small">{blocker}</p>}
      {note && <p className="note small">{note}</p>}
      <div className="row wrap">
        <button type="button" className="primary" disabled={!!blocker} onClick={() => onSend(draft, isTrue, true)}>Send to their phone</button>
        <button type="button" disabled={!!blocker} onClick={() => { onShow(draft); onSend(draft, isTrue, false) }}>Show on my screen</button>
        <button type="button" className="ghost" onClick={onReroll}>Re-roll</button>
      </div>
      {choice && <p className="muted tiny">Their choice: {choice}</p>}
    </div>
  )
}

function InfoEditor({ state, characterId, actorId, info, onChange }: { state: GameState; characterId: string; actorId?: string; info: InfoFields; onChange: (f: InfoFields) => void }) {
  const shape = infoShape(characterId)
  const isSelfExcluded = shape.kind === 'ping' || shape.kind === 'grandchild' || shape.kind === 'sage'
  const togglePlayer = (id: string) => {
    const next = info.players.includes(id) ? info.players.filter((x) => x !== id) : [...info.players, id].slice(-shape.players)
    onChange({ ...info, players: next })
  }
  const options = state.scriptCharacterIds
    .concat(state.seats.map((s) => s.characterId ?? '').filter((id) => id && !state.scriptCharacterIds.includes(id)))
    .filter((id) => !shape.team || BY_ID[id]?.team === shape.team)
  const setCharacter = (i: number, id: string) => {
    const next = [...info.characterIds]
    next[i] = id
    onChange({ ...info, characterIds: next.filter(Boolean) })
  }
  const isNamedPlayer = shape.kind === 'character'
  return (
    <div className="info-editor">
      {isNamedPlayer && shape.players > 0 && <span className="tiny muted">The player they chose</span>}
      {shape.players > 0 && (
        <div className="chips">
          {state.seats.filter((s) => !(isSelfExcluded && s.id === actorId)).map((s) => (
            <button key={s.id} type="button" className={`chip ${info.players.includes(s.id) ? 'is-on' : ''}`} onClick={() => togglePlayer(s.id)}>
              {s.name}{!isNamedPlayer && <span className={`tiny ${teamClass(teamOf(s.characterId) ?? undefined)}`}> {chName(s.characterId)}</span>}
            </button>
          ))}
          {shape.kind === 'ping' && <button type="button" className={`chip ${!info.players.length && !info.characterIds.length ? 'is-on' : ''}`} onClick={() => onChange({ ...info, players: [], characterIds: [] })}>None in play</button>}
        </div>
      )}
      {isNamedPlayer && <span className="tiny muted">Show them as</span>}
      {Array.from({ length: shape.characters }, (_, i) => (
        <select key={i} value={info.characterIds[i] ?? ''} onChange={(e) => setCharacter(i, e.target.value)}>
          <option value="">Choose a character</option>
          {options.map((id) => <option key={id} value={id}>{chName(id)}</option>)}
        </select>
      ))}
      {shape.kind === 'number' && (
        <div className="row">
          <button type="button" className="icon" onClick={() => onChange({ ...info, number: Math.max(0, info.number - 1) })}>−</button>
          <strong className="big-number">{info.number}</strong>
          <button type="button" className="icon" onClick={() => onChange({ ...info, number: info.number + 1 })}>+</button>
        </div>
      )}
      {shape.kind === 'yesno' && (
        <div className="row">
          <button type="button" className={`chip ${info.isYes ? 'is-on' : ''}`} onClick={() => onChange({ ...info, isYes: true })}>Yes</button>
          <button type="button" className={`chip ${!info.isYes ? 'is-on' : ''}`} onClick={() => onChange({ ...info, isYes: false })}>No</button>
        </div>
      )}
    </div>
  )
}

function LedgerList({ state, seatId, title, isCollapsed, send }: { state: GameState; seatId?: string; title: string; isCollapsed?: boolean; send?: Send }) {
  const entries = (state.ledger ?? []).filter((e) => !seatId || e.seatId === seatId)
  if (!entries.length) return null
  const name = (id: string) => state.seats.find((s) => s.id === id)?.name ?? '?'
  const body = (
    <div className="stack">
      {[...entries].reverse().map((e) => (
        <div key={e.id} className="ledger-line">
          <div className="row-between">
            <span className="eyebrow">{e.at} · {!seatId && `${name(e.seatId)} · `}{chName(e.characterId)} · {e.kind === 'info' ? 'Told' : 'Chose'}</span>
            {e.kind === 'info' && (send ? (
              <button type="button" className={`truth ${e.isTrue === true ? 'is-true' : e.isTrue === false ? 'is-false' : ''}`}
                onClick={() => send({ type: 'setLedgerTruth', entryId: e.id, isTrue: e.isTrue === true ? false : e.isTrue === false ? null : true })}>
                {e.isTrue === true ? 'True' : e.isTrue === false ? 'False' : 'Unmarked'}
              </button>
            ) : <span className={`truth ${e.isTrue === true ? 'is-true' : e.isTrue === false ? 'is-false' : ''}`}>{e.isTrue === true ? 'True' : e.isTrue === false ? 'False' : 'Unmarked'}</span>)}
          </div>
          <div className="pre small">{e.text}</div>
          {e.kind === 'info' && e.choice && <div className="tiny muted">Their choice: {e.choice}</div>}
          {e.unreliable && <div className="tiny warn-text">Unreliable at the time: {e.unreliable}</div>}
        </div>
      ))}
    </div>
  )
  return isCollapsed ? <details><summary>{title} ({entries.length})</summary>{body}</details> : <section><h3>{title}</h3>{body}</section>
}

function LedgerByPlayer({ state, send }: { state: GameState; send: Send }) {
  const ledger = state.ledger ?? []
  if (!ledger.length) return null
  const falseCount = ledger.filter((e) => e.isTrue === false).length
  return (
    <section className="stack">
      <h3>Info ledger</h3>
      <p className="muted small">{ledger.filter((e) => e.kind === 'info').length} pieces of info given, {falseCount} false. Tap a True/False label to correct it.</p>
      {state.seats.filter((s) => ledger.some((e) => e.seatId === s.id)).map((s) => (
        <details key={s.id} className="ledger-player">
          <summary><strong>{s.name}</strong> · {chName(s.characterId)}{s.shownCharacterId !== s.characterId ? ` (thinks ${chName(s.shownCharacterId)})` : ''} · {ledger.filter((e) => e.seatId === s.id).length}</summary>
          <LedgerList state={state} seatId={s.id} title="" send={send} />
        </details>
      ))}
    </section>
  )
}

function recordMessages(state: GameState, send: Send, seatIds: string[], text: string) {
  for (const seat of state.seats.filter((s) => seatIds.includes(s.id))) {
    send({ type: 'record', entry: { seatId: seat.id, characterId: seat.characterId ?? '', kind: 'info', text, choice: '', isTrue: !unreliableReason(state, seat), unreliable: unreliableReason(state, seat) } })
  }
}

function FreeMessage({ state, defaultTo, send }: { state: GameState; defaultTo: string[]; send: Send }) {
  const [isOpen, setIsOpen] = useState(false)
  const [to, setTo] = useState(defaultTo)
  const [body, setBody] = useState('')
  if (!isOpen) return <button type="button" className="ghost" onClick={() => setIsOpen(true)}>Write a different message…</button>
  return (
    <div className="draft">
      <div className="chips">
        {state.seats.map((s) => <button key={s.id} type="button" className={`chip ${to.includes(s.id) ? 'is-on' : ''}`} onClick={() => setTo(to.includes(s.id) ? to.filter((x) => x !== s.id) : [...to, s.id])}>{s.name}</button>)}
      </div>
      <textarea rows={3} value={body} onChange={(e) => setBody(e.target.value)} placeholder="Players, characters, numbers, yes or no…" />
      <button type="button" className="primary" disabled={!to.length || !body.trim()} onClick={() => { send({ type: 'sendMessage', to, title: 'From the Storyteller', body: body.trim() }); recordMessages(state, send, to, body.trim()); setBody('') }}>Send</button>
    </div>
  )
}

function DayTab({ state, send }: { state: GameState; send: Send }) {
  const [announcement, setAnnouncement] = useState('')
  const [executeId, setExecuteId] = useState('')
  const [exileCallerId, setExileCallerId] = useState('')
  const [exileId, setExileId] = useState('')
  if (state.phase !== 'day') {
    return <div className="card"><h2>It is not day</h2><p className="muted">{state.phase === 'night' ? 'Finish the night and tap Start Day at dawn.' : 'Deal characters in Setup to begin.'}</p></div>
  }
  const today = state.nominations.filter((n) => n.day === state.dayNumber)
  const active = today.find((n) => !n.isClosed)
  const block = onTheBlock(state)
  const hasExecuted = state.executions.some((e) => e.day === state.dayNumber)
  const name = (id: string) => state.seats.find((s) => s.id === id)?.name ?? '?'
  const { canBeExiled } = nominationRules(state)
  const exilable = state.seats.filter((s) => canBeExiled(s.id))

  return (
    <div className="stack-lg">
      <DayTimer state={state} />
      <div className="stats">
        <div><strong>{aliveCount(state.seats)}</strong><span>alive</span></div>
        <div><strong>{voteThreshold(state.seats)}</strong><span>votes needed</span></div>
        <div><strong>{block ? name(block.seatId) : '—'}</strong><span>{block ? `on the block (${block.total})` : 'nobody on the block'}</span></div>
      </div>

      {active ? (
        <VoteCard state={state} nominationId={active.id} send={send} />
      ) : (
        <NominationCard state={state} hasExecuted={hasExecuted} send={send} />
      )}

      {!active && exilable.length > 0 && (
        <details className="card">
          <summary>Call for an exile</summary>
          <p className="muted small">Anyone, alive or dead, can call for a Traveller's exile at any time. Everyone may vote, dead players too, without using their ghost vote. It needs {exileThreshold(state.seats)} votes (half of all players) and doesn't count as a nomination.</p>
          <label>Called by<select value={exileCallerId} onChange={(e) => setExileCallerId(e.target.value)}>
            <option value="">Who calls for it?</option>
            {state.seats.map((s) => <option key={s.id} value={s.id}>{s.name}{s.isDead ? ' (dead)' : ''}</option>)}
          </select></label>
          <label>Traveller<select value={exileId} onChange={(e) => setExileId(e.target.value)}>
            <option value="">Who might be exiled?</option>
            {exilable.map((s) => <option key={s.id} value={s.id}>{s.name} ({chName(s.characterId)}){today.some((n) => n.isExile && n.nomineeId === s.id) ? ' (exile already called today)' : ''}</option>)}
          </select></label>
          <button type="button" className="primary wide" disabled={!exileCallerId || !exileId} onClick={() => { send({ type: 'nominate', nominatorId: exileCallerId, nomineeId: exileId, isExile: true }); setExileCallerId(''); setExileId('') }}>Start the exile vote</button>
        </details>
      )}

      {today.filter((n) => n.isClosed).length > 0 && (
        <div className="card">
          <h3>Today's votes</h3>
          {today.filter((n) => n.isClosed).map((n) => (
            <div key={n.id} className="row-between"><span>{name(n.nominatorId)} → {name(n.nomineeId)}{n.isExile ? ' (exile)' : ''}</span><strong>{n.total}</strong></div>
          ))}
        </div>
      )}

      <div className="card">
        <h3>End of day</h3>
        {hasExecuted && <p className="muted">Today's decision is recorded. By the rules there is only one execution a day, but you can record another.</p>}
        <div className="stack">
          {block && <button type="button" className="danger wide" onClick={() => send({ type: 'execute', seatId: block.seatId })}>Execute {name(block.seatId)}</button>}
          <div className="row">
            <select value={executeId} onChange={(e) => setExecuteId(e.target.value)}>
              <option value="">Execute someone else…</option>
              {state.seats.filter((s) => !s.isDead).map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
            </select>
            <button type="button" disabled={!executeId} onClick={() => { send({ type: 'execute', seatId: executeId }); setExecuteId('') }}>Execute</button>
          </div>
          {!hasExecuted && <button type="button" onClick={() => send({ type: 'execute', seatId: null })}>No execution today</button>}
        </div>
        {state.seats.filter((s) => s.reminders.some((r) => r.text === 'Survives execution')).map((s) => <p key={s.id} className="note small">{s.name} survives execution today (Devil's Advocate): executing them records the execution but they don't die.</p>)}
        {!hasExecuted && <p className="muted small">Record today's execution, or No execution today, before night falls.</p>}
        <button type="button" className="primary wide" disabled={!hasExecuted} onClick={() => send({ type: 'startNight' })}>Start Night {state.nightNumber + 1}</button>
      </div>

      <div className="card">
        <h3>Announce to everyone</h3>
        <textarea rows={2} value={announcement} onChange={(e) => setAnnouncement(e.target.value)} placeholder="e.g. The Slayer's shot fails." />
        <button type="button" disabled={!announcement.trim()} onClick={() => { send({ type: 'sendMessage', to: ['all'], title: 'Announcement', body: announcement.trim() }); setAnnouncement('') }}>Announce</button>
      </div>
    </div>
  )
}

function NominationCard({ state, hasExecuted, send }: { state: GameState; hasExecuted: boolean; send: Send }) {
  const [nominatorId, setNominatorId] = useState('')
  const [nomineeId, setNomineeId] = useState('')
  const { canNominate, canBeNominated } = nominationRules(state)
  const notes = nominationNotes(state, nominatorId, nomineeId)
  return (
    <div className="card">
      <h3>New nomination</h3>
      {hasExecuted && !state.seats.some((x) => x.characterId === 'butcher' && canNominate(x.id)) && <p className="note small">Today's execution is recorded, so by the rules nominations are closed. You can still run one.</p>}
      <label>Nominator<select value={nominatorId} onChange={(e) => setNominatorId(e.target.value)}>
        <option value="">Who nominates?</option>
        {state.seats.map((s) => <option key={s.id} value={s.id}>{s.name}{s.isDead ? ' (dead)' : canNominate(s.id) ? '' : ' (has nominated today)'}</option>)}
      </select></label>
      <label>Nominee<select value={nomineeId} onChange={(e) => setNomineeId(e.target.value)}>
        <option value="">Who is nominated?</option>
        {state.seats.map((s) => <option key={s.id} value={s.id}>{s.name}{s.isDead ? ' (dead)' : ''}{canBeNominated(s.id) ? '' : isTraveller(s) ? ' (Traveller)' : ' (nominated today)'}</option>)}
      </select></label>
      {nominatorId && nomineeId && <VirginNote state={state} nominatorId={nominatorId} nomineeId={nomineeId} onExecute={() => { send({ type: 'virginExecution', nominatorId, nomineeId }); setNominatorId(''); setNomineeId('') }} />}
      {nominatorId && state.seats.find((s) => s.id === nominatorId)?.reminders.some((r) => r.text === 'Cursed') && <p className="warn small">The nominator is cursed by the Witch.</p>}
      {notes.map((note) => <p key={note} className="note small">{note}</p>)}
      <button type="button" className="primary wide" disabled={!nominatorId || !nomineeId} onClick={() => { send({ type: 'nominate', nominatorId, nomineeId }); setNominatorId(''); setNomineeId('') }}>Start the vote</button>
    </div>
  )
}

function nominationNotes(state: GameState, nominatorId: string, nomineeId: string) {
  const { canNominate, canBeNominated } = nominationRules(state)
  const nominator = state.seats.find((s) => s.id === nominatorId)
  const nominee = state.seats.find((s) => s.id === nomineeId)
  const notes: string[] = []
  if (nominator?.isDead) notes.push(`${nominator.name} is dead, and by the rules the dead can't nominate. You can still run it.`)
  else if (nominator && !canNominate(nominator.id)) notes.push(`${nominator.name} has already nominated today. You can still run it.`)
  if (nominee && isTraveller(nominee)) notes.push(`${nominee.name} is a Traveller, who would normally be exiled instead. You can still run it.`)
  else if (nominee && !canBeNominated(nominee.id)) notes.push(`${nominee.name} has already been nominated today. You can still run it.`)
  return notes
}

function ButlerNote({ state, butler, votes, isUp }: { state: GameState; butler: Seat; votes: Record<string, boolean>; isUp: boolean }) {
  const master = butler.characterId === 'butler' ? state.seats.find((x) => x.reminders.some((r) => r.text === 'Master' && r.sourceId === 'butler')) : null
  if (!master) return null
  const isFree = !!unreliableReason(state, butler)
  return (
    <>
      {` · Butler (Master: ${master.name}${isFree ? ', but drunk or poisoned so votes freely' : ''})`}
      {!isFree && isUp && !votes[master.id] && <span className="error"> · {master.name} isn't voting</span>}
    </>
  )
}

function VoteLine({ state, nomination, seat, isClock, onVote }: { state: GameState; nomination: GameState['nominations'][number]; seat: Seat; isClock: boolean; onVote: (isRaised: boolean) => void }) {
  const isGhost = seat.isDead && !nomination.isExile
  const hasVote = !isGhost || seat.hasGhostVote
  const isUp = !!nomination.votes[seat.id]
  return (
    <div className={`vote-line ${isClock ? 'is-clock' : ''} ${!hasVote && !isUp ? 'is-dim' : ''}`}>
      <span className="grow">
        {seat.name}{isGhost && (hasVote ? ' · ghost vote' : ' · no vote')}
        <ButlerNote state={state} butler={seat} votes={nomination.votes} isUp={isUp} />
        {!hasVote && isUp && <span className="error"> · counted without a ghost vote</span>}
      </span>
      <button type="button" className={nomination.votes[seat.id] === false ? 'is-on' : ''} onClick={() => onVote(false)}>Down</button>
      <button type="button" className={isUp ? 'is-on primary' : ''} onClick={() => onVote(true)}>Hand up</button>
    </div>
  )
}

function VoteCard({ state, nominationId, send }: { state: GameState; nominationId: string; send: Send }) {
  const n = state.nominations.find((x) => x.id === nominationId)!
  const order = votingOrder(state.seats, n.nomineeId)
  const total = voteTotal(state, n)
  const threshold = n.isExile ? exileThreshold(state.seats) : voteThreshold(state.seats)
  const name = (id: string) => state.seats.find((s) => s.id === id)?.name ?? '?'
  const vote = (seatId: string, i: number, isRaised: boolean) => send({ type: 'setVote', nominationId: n.id, seatId, isRaised, clockIndex: i + 1 })

  return (
    <div className="card vote-card">
      <div className="eyebrow">{n.isExile ? 'Exile vote · everyone may vote, ghost votes are not used' : `Voting · clockwise from ${name(n.nomineeId)}`}</div>
      <h2>{n.isExile ? `${name(n.nominatorId)} called for ${name(n.nomineeId)}'s exile` : `${name(n.nominatorId)} nominated ${name(n.nomineeId)}`}</h2>
      <div className="tally"><strong>{total}</strong> / {threshold} needed</div>
      <div className="stack">
        {order.map((s, i) => <VoteLine key={s.id} state={state} nomination={n} seat={s} isClock={i === n.clockIndex} onVote={(isRaised) => vote(s.id, i, isRaised)} />)}
      </div>
      <div className="row">
        <button type="button" className="ghost" onClick={() => send({ type: 'cancelNomination', nominationId: n.id })}>Cancel</button>
        <button type="button" className="primary grow" onClick={() => send({ type: 'closeVote', nominationId: n.id })}>Close vote: {total} {total >= threshold ? '(enough)' : '(not enough)'}</button>
      </div>
    </div>
  )
}

function VirginNote({ state, nominatorId, nomineeId, onExecute }: { state: GameState; nominatorId: string; nomineeId: string; onExecute: () => void }) {
  const nominator = state.seats.find((s) => s.id === nominatorId)
  const nominee = state.seats.find((s) => s.id === nomineeId)
  if (!nominator || !nominee) return null
  if (nominee.characterId === 'drunk' && nominee.shownCharacterId === 'virgin') return <p className="note small">{nominee.name} thinks they're the Virgin but is the Drunk: nothing happens.</p>
  if (nominee.characterId !== 'virgin') return null
  if (nominee.reminders.some((r) => r.sourceId === 'virgin' && r.text === 'No ability')) return <p className="note small">The Virgin has already been nominated before: nothing happens.</p>
  const poison = nominee.reminders.find((r) => /poison|drunk/i.test(r.text))
  if (poison) return <p className="note small">The Virgin is {poison.text.toLowerCase()}: nothing happens, but this uses up their ability.</p>
  const team = teamOf(nominator.characterId)
  const verdict = team === 'townsfolk' ? `${nominator.name} is a Townsfolk (${chName(nominator.characterId)}), so they are executed immediately.`
    : nominator.characterId === 'spy' ? `${nominator.name} is the Spy, who might register as a Townsfolk: your call.`
    : `${nominator.name} is the ${chName(nominator.characterId)}, not a Townsfolk: nothing happens, and the Virgin's ability is used up.`
  return (
    <div className="note small">
      <span>Nominee is the Virgin, nominated for the first time. {verdict}</span>
      {(team === 'townsfolk' || nominator.characterId === 'spy') && <button type="button" className="danger wide" onClick={onExecute}>Execute {nominator.name} now</button>}
    </div>
  )
}

function LogTab({ state, send }: { state: GameState; send: Send }) {
  const [notes, setNotes] = useState(state.stNotes)
  const name = (id: string) => (id === 'all' ? 'Everyone' : state.seats.find((s) => s.id === id)?.name ?? '?')
  return (
    <div className="stack-lg">
      <section>
        <h3>Storyteller notes</h3>
        <textarea rows={6} value={notes} onChange={(e) => setNotes(e.target.value)} onBlur={() => send({ type: 'setNotes', stNotes: notes })} placeholder="Private to you. Saved when you leave the box." />
      </section>
      <LedgerByPlayer state={state} send={send} />
      <section>
        <h3>Messages sent</h3>
        <div className="stack">
          {[...state.messages].reverse().map((m) => (
            <div key={m.id} className="message small">
              <div className="eyebrow">{m.at} · to {name(m.to)}</div>
              <strong>{m.title}</strong>
              <p className="pre">{m.body}</p>
            </div>
          ))}
        </div>
      </section>
      <section>
        <h3>Game log</h3>
        <ul className="log">{[...state.log].reverse().map((l, i) => <li key={i}><span className="muted">{l.at}</span> {l.text}</li>)}</ul>
      </section>
      <p className="muted small">Evil starting info: {hasEvilStartingInfo(state) ? 'yes' : 'no (under 7 players, no Toymaker)'}.</p>
    </div>
  )
}

function TruthChips({ isTrue, onChange }: { isTrue: boolean; onChange: (isTrue: boolean) => void }) {
  return (
    <>
      <button type="button" className={`chip ${isTrue ? 'is-on' : ''}`} onClick={() => onChange(true)}>True</button>
      <button type="button" className={`chip ${!isTrue ? 'is-on' : ''}`} onClick={() => onChange(false)}>False</button>
    </>
  )
}

function AddTraveller({ state, send }: { state: GameState; send: Send }) {
  const [name, setName] = useState('')
  const [characterId, setCharacterId] = useState('')
  const [alignment, setAlignment] = useState<Alignment>('good')
  const [afterSeatId, setAfterSeatId] = useState('')
  const editions = new Set(state.scriptCharacterIds.map((id) => BY_ID[id]?.edition))
  const free = CHARACTERS.filter((c) => c.team === 'traveller' && !state.seats.some((s) => s.characterId === c.id))
  const group = (label: string, list: typeof free) => list.length > 0 && <optgroup label={label}>{list.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</optgroup>
  const add = () => {
    send({ type: 'addTraveller', name, characterId, alignment, afterSeatId: afterSeatId || null })
    setName('')
    setCharacterId('')
  }
  return (
    <details className="small">
      <summary>Add a Traveller</summary>
      <div className="stack">
        <p className="muted small">Travellers join late or leave early. Everyone sees their character; only you know their alignment. They are exiled rather than executed, and don't count towards the character counts or the end of the game.</p>
        <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Name" />
        <select value={characterId} onChange={(e) => setCharacterId(e.target.value)}>
          <option value="">Choose a Traveller</option>
          {group("This script's Travellers", free.filter((c) => editions.has(c.edition)))}
          {group('Other Travellers', free.filter((c) => !editions.has(c.edition)))}
        </select>
        {characterId && <p className="small muted">{BY_ID[characterId].ability}</p>}
        <AlignmentChips label="Alignment" value={alignment} onChange={setAlignment} />
        {state.seats.length > 0 && (
          <label>Sits after
            <select value={afterSeatId} onChange={(e) => setAfterSeatId(e.target.value)}>
              <option value="">The last seat</option>
              {state.seats.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
            </select>
          </label>
        )}
        <button type="button" className="primary" disabled={!name.trim() || !characterId} onClick={add}>Add {name.trim() || 'Traveller'}</button>
        {alignment === 'evil' && state.phase !== 'lobby' && <p className="note small">An evil Traveller learns who the Demon is: tell them privately.</p>}
      </div>
    </details>
  )
}

function DayTimer({ state }: { state: GameState }) {
  const startedAt = findLast(state.messages, (m) => m.to === 'all' && m.title === 'Dawn breaks')?.createdAt
  const [now, setNow] = useState(Date.now())
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(timer)
  }, [])
  if (!startedAt) return null
  const seconds = Math.max(0, Math.floor((now - startedAt) / 1000))
  const pad = (n: number) => String(n).padStart(2, '0')
  const text = seconds >= 3600 ? `${Math.floor(seconds / 3600)}:${pad(Math.floor(seconds / 60) % 60)}:${pad(seconds % 60)}` : `${pad(Math.floor(seconds / 60))}:${pad(seconds % 60)}`
  return (
    <div className="day-timer">
      <span className="eyebrow">Day {state.dayNumber} has run for</span>
      <strong>{text}</strong>
    </div>
  )
}

function SpyGrimoireCard({ state, send }: { state: GameState; send: Send }) {
  const spy = state.seats.find((s) => s.characterId === 'spy')
  if (!spy) return null
  const reason = unreliableReason(state, spy)
  const overrides = state.spyView ?? {}
  return (
    <details className="small">
      <summary>The Spy's Grimoire ({spy.name}{reason ? `, ${reason}` : ''})</summary>
      <div className="stack">
        {!reason && <p className="muted small">{spy.name} sees the true Grimoire on their phone (Town tab) at night. If they are drunk or poisoned, you can change what they see here.</p>}
        {reason && (
          <>
            <p className="note small">{spy.name} is {reason}, so you can show them a false Grimoire. Changes appear on their phone straight away, at night only.</p>
            {state.seats.map((s) => (
              <label key={s.id} className="spy-row">
                <span><strong>{s.name}</strong><br /><span className="tiny muted">really {chName(s.characterId)}</span></span>
                <select value={overrides[s.id] ?? ''} onChange={(e) => send({ type: 'setSpyView', seatId: s.id, characterId: e.target.value || null })}>
                  <option value="">Show the truth</option>
                  {state.scriptCharacterIds.filter((id) => id !== s.characterId).map((id) => <option key={id} value={id}>{chName(id)}</option>)}
                </select>
              </label>
            ))}
          </>
        )}
        {(reason || Object.keys(overrides).length > 0) && <button type="button" onClick={() => send({ type: 'soberSpy' })}>Make {spy.name} sober and healthy, and show the true Grimoire</button>}
      </div>
    </details>
  )
}

function GameSummary({ state }: { state: GameState }) {
  return (
    <section className="card">
      <h3>What happened</h3>
      {gameSummary(state).map((line) => <p key={line} className="small">{line}</p>)}
    </section>
  )
}

function StarPass({ state, imp, send }: { state: GameState; imp: Seat; send: Send }) {
  const newImp = state.seats.find((s) => s.reminders.some((r) => r.text === 'New Imp'))
  const minions = state.seats.filter((s) => !s.isDead && teamOf(s.characterId) === 'minion')
  const reason = unreliableReason(state, imp)
  if (newImp) return <p className="truth is-false">✓ {imp.name} dies at dawn and {newImp.name} is now the Imp. Wake them at the New Imp step.</p>
  return (
    <div className="note">
      <p className="small">{imp.name} chose themself.{reason ? ` They are ${reason}, so nothing happens.` : minions.length ? ' They die, and a Minion of your choice becomes the Imp:' : ' No Minion is alive, so they just die.'}</p>
      {!reason && (
        <div className="row wrap">
          {minions.map((m) => <button key={m.id} type="button" className="danger" onClick={() => send({ type: 'passDemon', fromId: imp.id, toId: m.id })}>{m.name} ({chName(m.characterId)}) becomes the Imp</button>)}
        </div>
      )}
    </div>
  )
}

function AlignmentChips({ label, value, onChange }: { label: string; value: Alignment; onChange: (a: Alignment) => void }) {
  return (
    <div className="row">
      <span className="small muted">{label}</span>
      {(['good', 'evil'] as Alignment[]).map((a) => <button key={a} type="button" className={`chip ${value === a ? 'is-on' : ''}`} onClick={() => onChange(a)}>{a}</button>)}
    </div>
  )
}
