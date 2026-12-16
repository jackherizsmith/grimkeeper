import { BY_ID, isGoodTeam, type Team } from './characters'

export type Alignment = 'good' | 'evil'
type Phase = 'lobby' | 'night' | 'day' | 'ended'

export interface Reminder {
  id: string
  text: string
  sourceId: string
}

export interface Seat {
  id: string
  name: string
  token: string
  claimToken?: string | null
  hasDevice: boolean
  characterId: string | null
  shownCharacterId: string | null
  alignment: Alignment
  shownAlignment: Alignment
  isDead: boolean
  deathCause?: 'executed' | 'killed' | 'exiled' | null
  deathAt?: string | null
  hasGhostVote: boolean
  diesAtDawn: boolean
  reminders: Reminder[]
}

interface Message {
  id: string
  to: string
  at: string
  createdAt: number
  title: string
  body: string
}

export interface PromptResponse {
  playerIds: string[]
  characterIds: string[]
  text: string
}

export interface Prompt {
  id: string
  seatId: string
  origin: 'storyteller' | 'player'
  characterId: string
  stepKey: string | null
  at: string
  night: number
  title: string
  ability: string
  choosePlayers: number
  chooseCharacters: number
  characterIds: string[]
  canChooseSelf: boolean
  isOptional: boolean
  textLabel: string | null
  status: 'waiting' | 'answered' | 'resolved' | 'cancelled'
  response: PromptResponse | null
  createdAt: number
}

export type PromptSpec = Omit<Prompt, 'id' | 'origin' | 'at' | 'night' | 'status' | 'response' | 'createdAt'>

interface LedgerEntry {
  id: string
  at: string
  night: number
  seatId: string
  characterId: string
  kind: 'info' | 'choice'
  text: string
  choice: string
  isTrue: boolean | null
  unreliable: string | null
  createdAt: number
}

type LedgerInput = Pick<LedgerEntry, 'seatId' | 'characterId' | 'kind' | 'text' | 'choice' | 'isTrue' | 'unreliable'>

interface Nomination {
  id: string
  day: number
  nominatorId: string
  nomineeId: string
  votes: Record<string, boolean>
  clockIndex: number
  isClosed: boolean
  total: number | null
  isExile?: boolean
}

export interface GameState {
  code: string
  stToken: string
  createdAt: number
  scriptName: string
  scriptCharacterIds: string[]
  isTeensy: boolean
  phase: Phase
  dayNumber: number
  nightNumber: number
  seats: Seat[]
  bluffs: string[]
  fabledIds: string[]
  messages: Message[]
  nominations: Nomination[]
  executions: { day: number; seatId: string | null }[]
  nightStep: number
  stNotes: string
  winner: Alignment | null
  log: { at: string; text: string }[]
  toymakerSkips: number
  prompts: Prompt[]
  ledger: LedgerEntry[]
  spyView?: Record<string, string>
  knownTeams?: Record<string, KnownPlayer[]>
}

export interface KnownPlayer {
  seatId: string
  role: 'demon' | 'minion' | 'lunatic'
}

export type Action =
  | { type: 'setScript'; scriptName: string; characterIds: string[]; isTeensy: boolean }
  | { type: 'addSeat'; name: string }
  | { type: 'removeSeat'; seatId: string }
  | { type: 'moveSeat'; seatId: string; by: number }
  | { type: 'renameSeat'; seatId: string; name: string }
  | { type: 'resetDevice'; seatId: string }
  | { type: 'newClaim'; seatId: string }
  | { type: 'applySetup'; assignments: { seatId: string; characterId: string; shownCharacterId: string; alignment: Alignment; reminders: Reminder[] }[]; bluffs: string[] }
  | { type: 'setCharacter'; seatId: string; characterId: string; shownCharacterId: string; alignment: Alignment; shownAlignment: Alignment; shouldNotify: boolean }
  | { type: 'setBluffs'; bluffs: string[] }
  | { type: 'setFabled'; fabledIds: string[] }
  | { type: 'deal' }
  | { type: 'addReminder'; seatId: string; text: string; sourceId: string; isExclusive?: boolean }
  | { type: 'removeReminder'; seatId: string; reminderId: string }
  | { type: 'setDead'; seatId: string; isDead: boolean }
  | { type: 'setDiesAtDawn'; seatId: string; diesAtDawn: boolean; killerId?: string }
  | { type: 'setGhostVote'; seatId: string; hasGhostVote: boolean }
  | { type: 'setNightStep'; nightStep: number }
  | { type: 'sendMessage'; to: string[]; title: string; body: string }
  | { type: 'startDay' }
  | { type: 'startNight' }
  | { type: 'nominate'; nominatorId: string; nomineeId: string; isExile?: boolean }
  | { type: 'addTraveller'; name: string; characterId: string; alignment: Alignment; afterSeatId: string | null }
  | { type: 'passDemon'; fromId: string; toId: string }
  | { type: 'setSpyView'; seatId: string; characterId: string | null }
  | { type: 'soberSpy' }
  | { type: 'setKnownTeam'; seatId: string; team: KnownPlayer[] }
  | { type: 'virginExecution'; nominatorId: string; nomineeId: string }
  | { type: 'setVote'; nominationId: string; seatId: string; isRaised: boolean; clockIndex: number }
  | { type: 'closeVote'; nominationId: string }
  | { type: 'cancelNomination'; nominationId: string }
  | { type: 'execute'; seatId: string | null }
  | { type: 'setNotes'; stNotes: string }
  | { type: 'toymakerSkip' }
  | { type: 'endGame'; winner: Alignment | null }
  | { type: 'playAgain' }
  | { type: 'createPrompt'; prompt: PromptSpec }
  | { type: 'record'; entry: LedgerInput }
  | { type: 'setLedgerTruth'; entryId: string; isTrue: boolean | null }
  | { type: 'resolvePrompt'; promptId: string }
  | { type: 'cancelPrompt'; promptId: string }

export type PlayerAction =
  | { type: 'answerPrompt'; promptId: string; response: PromptResponse }
  | { type: 'request'; kind: 'ability' | 'message'; response: PromptResponse }

export const DISTRIBUTION: Record<number, [number, number, number, number]> = {
  5: [3, 0, 1, 1], 6: [3, 1, 1, 1], 7: [5, 0, 1, 1], 8: [5, 1, 1, 1], 9: [5, 2, 1, 1], 10: [7, 0, 2, 1],
  11: [7, 1, 2, 1], 12: [7, 2, 2, 1], 13: [9, 0, 3, 1], 14: [9, 1, 3, 1], 15: [9, 2, 3, 1],
}

const randomHex = (bytes: number) => Array.from(crypto.getRandomValues(new Uint8Array(bytes)), (b) => b.toString(16).padStart(2, '0')).join('')
export const newId = () => randomHex(4)
export const newToken = () => randomHex(16)

export const teamOf = (characterId: string | null): Team | null => (characterId ? BY_ID[characterId]?.team ?? null : null)
export const isTraveller = (seat: Seat) => teamOf(seat.characterId) === 'traveller'
const nonTravellerCount = (seats: Seat[]) => seats.filter((s) => !isTraveller(s)).length

export const hasEvilStartingInfo = (state: Pick<GameState, 'seats' | 'fabledIds'>) =>
  nonTravellerCount(state.seats) >= 7 || state.fabledIds.includes('toymaker')

export function newGame(code: string): GameState {
  return {
    code, stToken: newToken(), createdAt: Date.now(), scriptName: 'Trouble Brewing', scriptCharacterIds: [], isTeensy: false,
    phase: 'lobby', dayNumber: 0, nightNumber: 0, seats: [], bluffs: [], fabledIds: [], messages: [], nominations: [],
    executions: [], nightStep: 0, stNotes: '', winner: null, log: [], toymakerSkips: 0, prompts: [], ledger: [],
  }
}

function newSeat(name: string): Seat {
  return {
    id: newId(), name: name.trim().slice(0, 24) || 'Player', token: newToken(), claimToken: newToken(), hasDevice: false, characterId: null, shownCharacterId: null,
    alignment: 'good', shownAlignment: 'good', isDead: false, hasGhostVote: true, diesAtDawn: false, reminders: [],
  }
}

const nextGame = (s: GameState): GameState => ({
  ...newGame(s.code), stToken: s.stToken, createdAt: s.createdAt,
  scriptName: s.scriptName, scriptCharacterIds: s.scriptCharacterIds, isTeensy: s.isTeensy,
  seats: s.seats.map((x) => ({ ...newSeat(x.name), id: x.id, token: x.token, claimToken: x.claimToken, hasDevice: x.hasDevice })),
})

const timeLabel = (state: GameState) =>
  state.phase === 'night' ? `Night ${state.nightNumber}` : state.phase === 'day' ? `Day ${state.dayNumber}` : state.phase === 'ended' ? 'Game over' : 'Setup'

export const defaultAlignment = (characterId: string): Alignment => (isGoodTeam(BY_ID[characterId]?.team ?? 'townsfolk') ? 'good' : 'evil')

function voteWeight(seat: Seat) {
  if (seat.reminders.some((r) => r.text === 'Negative vote')) return -1
  if (seat.reminders.some((r) => r.text === '3 votes')) return 3
  return 1
}

export function voteTotal(state: GameState, nomination: Nomination) {
  if (nomination.isExile) return state.seats.filter((seat) => nomination.votes[seat.id]).length
  return state.seats.reduce((sum, seat) => {
    if (!nomination.votes[seat.id]) return sum
    return sum + voteWeight(seat)
  }, 0)
}

export const aliveCount = (seats: Seat[]) => seats.filter((s) => !s.isDead).length
export const voteThreshold = (seats: Seat[]) => Math.ceil(aliveCount(seats) / 2)
export const exileThreshold = (seats: Seat[]) => Math.ceil(seats.length / 2)

export function onTheBlock(state: GameState): { seatId: string; total: number } | null {
  const isExecutedToday = (seatId: string) => state.executions.some((e) => e.day === state.dayNumber && e.seatId === seatId)
  const today = state.nominations.filter((n) => n.day === state.dayNumber && n.isClosed && n.total !== null && !n.isExile && !isExecutedToday(n.nomineeId))
  const threshold = voteThreshold(state.seats)
  let best: { seatId: string; total: number } | null = null
  let isTied = false
  for (const n of today) {
    const total = n.total ?? 0
    if (total < threshold) continue
    if (!best || total > best.total) {
      best = { seatId: n.nomineeId, total }
      isTied = false
    } else if (total === best.total) {
      isTied = true
    }
  }
  return isTied ? null : best
}

export function unreliableReason(state: GameState, seat: Seat): string | null {
  if (seat.characterId === 'drunk') return 'They are the Drunk'
  const bad = seat.reminders.find((r) => /poison|drunk/i.test(r.text) && r.text !== 'Is the Drunk')
  if (bad) return `${bad.text} (${BY_ID[bad.sourceId]?.name ?? bad.sourceId})`
  if (state.seats.some((s) => s.characterId === 'vortox' && !s.isDead) && teamOf(seat.shownCharacterId) === 'townsfolk') return 'Vortox in play: Townsfolk info must be false'
  return null
}

const FIBBIN_REASON = 'Fibbin'

export const misregisteringSeats = (state: GameState) => state.seats.filter((s) => s.characterId === 'recluse' || s.characterId === 'spy')

const fibbinUse = (state: GameState) => state.ledger.find((e) => e.unreliable === FIBBIN_REASON && e.isTrue === false)

export function fibbinStatus(state: GameState, seat: Seat): 'available' | 'used' | null {
  if (!state.fabledIds.includes('fibbin') || seat.alignment !== 'good' || seat.characterId === 'lunatic') return null
  const use = fibbinUse(state)
  return !use || (use.seatId === seat.id && use.at === timeLabel(state)) ? 'available' : 'used'
}

function attributeToFibbin(state: GameState, entry: LedgerEntry) {
  if (entry.unreliable === FIBBIN_REASON && entry.isTrue !== false) entry.unreliable = null
  const seat = state.seats.find((s) => s.id === entry.seatId)
  if (entry.kind !== 'info' || entry.isTrue !== false || entry.unreliable || !seat || misregisteringSeats(state).length) return
  if (fibbinStatus(state, seat) === 'available') entry.unreliable = FIBBIN_REASON
}

const REMINDER_EXPIRY: Record<string, 'dawn' | 'dusk'> = {
  'monk:Safe': 'dawn', 'innkeeper:Protected': 'dawn',
  'poisoner:Poisoned': 'dusk', 'innkeeper:Drunk': 'dusk', 'sailor:Drunk': 'dusk', 'exorcist:Chosen': 'dusk', 'minstrel:Everyone drunk': 'dusk',
  'devilsadvocate:Survives execution': 'dusk', 'witch:Cursed': 'dusk', 'cerenovus:Mad': 'dusk', 'butler:Master': 'dusk', 'imp:New Imp': 'dawn', 'bureaucrat:3 votes': 'dusk', 'thief:Negative vote': 'dusk',
}
const STATUS_REMINDER = /poison|drunk|^safe$|protected|^mad$|cursed|chosen|survives execution|cannot die/i

function clearStatusFromDead(s: GameState) {
  for (const x of s.seats) {
    if (!x.isDead || x.reminders.some((r) => r.text === 'Has ability')) continue
    const cleared = x.reminders.filter((r) => STATUS_REMINDER.test(r.text) && r.text !== 'Is the Drunk')
    if (!cleared.length) continue
    x.reminders = x.reminders.filter((r) => !cleared.includes(r))
    log(s, `${x.name}: ${cleared.map((r) => r.text).join(', ')} removed (dead)`)
  }
}

const OUTLIVES_SOURCE = ['Is the Drunk', 'Red herring', 'Grandchild', 'Twin', 'No ability', 'Dead', 'Died today']
const ST_DECIDES_TARGET = ['sailor']

function expireReminders(s: GameState, when: 'dawn' | 'dusk') {
  for (const x of s.seats) {
    const expired = x.reminders.filter((r) => REMINDER_EXPIRY[`${r.sourceId}:${r.text}`] === when)
    if (!expired.length) continue
    x.reminders = x.reminders.filter((r) => !expired.includes(r))
    log(s, `${x.name}: ${expired.map((r) => r.text).join(', ')} wore off`)
  }
}

function clearAbilityEffects(s: GameState, dead: Seat) {
  if (!dead.characterId) return
  for (const x of s.seats) {
    if (x.id === dead.id) continue
    const ended = x.reminders.filter((r) => r.sourceId === dead.characterId && !OUTLIVES_SOURCE.includes(r.text))
    if (!ended.length) continue
    x.reminders = x.reminders.filter((r) => !ended.includes(r))
    log(s, `${x.name}: ${ended.map((r) => r.text).join(', ')} ended (${BY_ID[dead.characterId]?.name ?? dead.characterId} died)`)
  }
}

export const ONCE_PER_GAME_AT_NIGHT = ['courtier', 'professor', 'seamstress', 'assassin']

const PROTECTED_CHARACTERS = ['soldier', 'mayor', 'fool', 'sailor']
const DEMONS_NEEDING_JUDGEMENT = ['zombuul', 'po', 'shabaloth']

function markKill(target: Seat, killerId: string) {
  target.diesAtDawn = true
  const hasDeadToken = BY_ID[killerId]?.reminders.includes('Dead')
  if (hasDeadToken && !target.reminders.some((r) => r.text === 'Dead' && r.sourceId === killerId)) target.reminders.push({ id: newId(), text: 'Dead', sourceId: killerId })
}

function killBlocker(s: GameState, actor: Seat, target: Seat): string | null {
  if (target.isDead) return `${target.name} is already dead`
  if (target.id === actor.id) return `${actor.name} chose themselves: pass the Demon on?`
  const shield = target.reminders.find((r) => /safe|protected|cannot die/i.test(r.text))
  if (shield) return `${target.name} is ${shield.text}`
  const isTargetImpaired = target.reminders.some((r) => /poison|drunk/i.test(r.text) && r.text !== 'Is the Drunk')
  if (target.characterId && PROTECTED_CHARACTERS.includes(target.characterId) && !isTargetImpaired) return `${target.name} is the ${BY_ID[target.characterId]?.name}`
  if (actor.characterId === 'fanggu' && teamOf(target.characterId) === 'outsider') return `${target.name} is an Outsider: the Fang Gu may jump`
  if (s.seats.some((x) => x.characterId === 'tealady' && !x.isDead)) return 'the Tea Lady may be protecting them'
  return null
}

const MAX_WAITING_REQUESTS = 5
const waitingRequests = (s: GameState, seatId: string) => (s.prompts ?? []).filter((x) => x.seatId === seatId && x.origin === 'player' && x.status === 'answered').length

export function rejectionReason(s: GameState, seatId: string, action: PlayerAction) {
  if (action.type === 'request' && waitingRequests(s, seatId) >= MAX_WAITING_REQUESTS) return `You have ${MAX_WAITING_REQUESTS} requests waiting. The Storyteller needs to get to those before you send another.`
  if (action.type === 'request' && action.kind === 'ability' && s.phase !== 'day') return "You can only use an ability from your phone by day. At night, wait for the Storyteller to wake you."
  if (action.type === 'answerPrompt') return 'That question has closed, so your answer was not sent.'
  return "That didn't reach the Storyteller. Try again, or tell them in person."
}

function applyChoiceEffect(s: GameState, actor: Seat, prompt: Prompt) {
  const ch = actor.characterId ? BY_ID[actor.characterId] : undefined
  const targets = (prompt.response?.playerIds ?? []).map((id) => s.seats.find((x) => x.id === id)).filter((x): x is Seat => !!x)
  const names = targets.map((x) => x.name).join(', ')
  const keepsAbility = actor.reminders.some((r) => r.text === 'Has ability')
  const actorGone = keepsAbility ? null : actor.isDead ? `${actor.name} is dead` : actor.diesAtDawn ? `${actor.name} was killed tonight` : null
  const reason = actorGone ?? unreliableReason(s, actor)
  const isOwnStep = !!ch && prompt.stepKey === ch.id
  const deadTargets = targets.filter((x) => x.isDead)
  let effect = !isOwnStep && reason ? `no effect (${reason})` : ''
  if (isOwnStep && ch.effect === 'reminder' && ch.effectReminder && targets.length && !ST_DECIDES_TARGET.includes(ch.id)) {
    if (reason) effect = `no effect (${reason})`
    else if (deadTargets.length) effect = `your call: ${deadTargets.map((x) => x.name).join(', ')} ${deadTargets.length === 1 ? 'is' : 'are'} dead`
    else {
      for (const x of s.seats) x.reminders = x.reminders.filter((r) => !(r.sourceId === ch.id && r.text === ch.effectReminder))
      for (const x of targets) x.reminders.push({ id: newId(), text: ch.effectReminder, sourceId: ch.id })
      effect = ch.effectReminder
      log(s, `${names}: ${ch.effectReminder} (${ch.name})`)
    }
  }
  if (isOwnStep && ch.effect === 'kill' && ch.team === 'demon' && targets.length && !DEMONS_NEEDING_JUDGEMENT.includes(ch.id)) {
    const blockers = targets.map((x) => killBlocker(s, actor, x)).filter((x): x is string => !!x)
    if (reason) effect = `no kill (${reason})`
    else if (blockers.length) effect = `your call: ${blockers.join('; ')}`
    else {
      for (const x of targets) markKill(x, ch.id)
      effect = 'dies at dawn'
      log(s, `${names} will die at dawn (${ch.name})`)
    }
  }
  const hasChosen = !!(prompt.response?.playerIds.length || prompt.response?.characterIds.length)
  if (hasChosen && prompt.stepKey && ONCE_PER_GAME_AT_NIGHT.includes(prompt.stepKey) && !actor.reminders.some((r) => r.text === 'No ability' && r.sourceId === prompt.stepKey)) {
    actor.reminders.push({ id: newId(), text: 'No ability', sourceId: prompt.stepKey })
  }
  const stepEffect = prompt.stepKey ? BY_ID[prompt.stepKey]?.effect : undefined
  if ((stepEffect === 'reminder' || stepEffect === 'kill') && effect && !effect.startsWith('your call')) prompt.status = 'resolved'
  const choice = [names, ...(prompt.response?.characterIds ?? []).map((id) => BY_ID[id]?.name ?? id)].filter(Boolean).join(' · ')
  if (!choice) return
  s.ledger.push({
    id: newId(), at: timeLabel(s), night: s.nightNumber, createdAt: Date.now(), seatId: actor.id, characterId: actor.characterId ?? '', kind: 'choice',
    text: effect ? `Chose ${choice}: ${effect}` : `Chose ${choice}`, choice, isTrue: null, unreliable: reason,
  })
}

export function nominationRules(state: GameState) {
  const today = state.nominations.filter((n) => n.day === state.dayNumber && !n.isExile)
  const hasExecutedToday = state.executions.some((e) => e.day === state.dayNumber && e.seatId)
  const canNominate = (seatId: string) => {
    const seat = state.seats.find((s) => s.id === seatId)
    if (!seat || seat.isDead) return false
    const count = today.filter((n) => n.nominatorId === seatId).length
    return count === 0 || (seat.characterId === 'butcher' && hasExecutedToday && count === 1)
  }
  const canBeNominated = (seatId: string) => state.seats.some((s) => s.id === seatId && !isTraveller(s)) && !today.some((n) => n.nomineeId === seatId)
  const canBeExiled = (seatId: string) => state.seats.some((s) => s.id === seatId && isTraveller(s) && !s.isDead)
  return { canNominate, canBeNominated, canBeExiled }
}

export function votingOrder<T extends { id: string }>(seats: T[], nomineeId: string) {
  const start = seats.findIndex((s) => s.id === nomineeId)
  return seats.map((_, i) => seats[(start + 1 + i) % seats.length])
}

function message(state: GameState, to: string, title: string, body: string): Message {
  return { id: newId(), to, at: timeLabel(state), createdAt: Date.now(), title, body }
}

function log(state: GameState, text: string) {
  state.log.push({ at: timeLabel(state), text })
}

const youAreMessage = (state: GameState, seat: Seat, isChange: boolean) => {
  const ch = seat.shownCharacterId ? BY_ID[seat.shownCharacterId] : null
  if (!ch) return null
  const team = seat.shownAlignment === 'evil' ? 'You are evil.' : 'You are good.'
  return message(state, seat.id, isChange ? `You are now the ${ch.name}` : `You are the ${ch.name}`, `${team}\n${ch.ability}`)
}

const SETUP_ONLY: Action['type'][] = ['setScript', 'addSeat', 'removeSeat', 'moveSeat', 'applySetup', 'setBluffs', 'deal']

export function reduce(state: GameState, action: Action): GameState {
  const s: GameState = structuredClone(state)
  s.prompts ??= []
  s.ledger ??= []
  const seat = (id: string) => s.seats.find((x) => x.id === id)
  if (s.phase !== 'lobby' && SETUP_ONLY.includes(action.type)) return state

  switch (action.type) {
    case 'setScript':
      s.scriptName = action.scriptName
      s.scriptCharacterIds = action.characterIds
      s.isTeensy = action.isTeensy
      break
    case 'addSeat':
      for (const name of action.name.split(',').map((n) => n.trim()).filter(Boolean)) s.seats.push(newSeat(name))
      break
    case 'removeSeat':
      s.seats = s.seats.filter((x) => x.id !== action.seatId)
      break
    case 'moveSeat': {
      const i = s.seats.findIndex((x) => x.id === action.seatId)
      const j = (i + action.by + s.seats.length) % s.seats.length
      if (i < 0) break
      const [moved] = s.seats.splice(i, 1)
      s.seats.splice(j, 0, moved)
      break
    }
    case 'renameSeat': {
      const x = seat(action.seatId)
      if (x) x.name = action.name.trim().slice(0, 24) || x.name
      break
    }
    case 'resetDevice': {
      const x = seat(action.seatId)
      if (x) {
        x.token = newToken()
        x.claimToken = newToken()
        x.hasDevice = false
      }
      break
    }
    case 'newClaim': {
      const x = seat(action.seatId)
      if (x && !x.hasDevice) x.claimToken = newToken()
      break
    }
    case 'applySetup':
      for (const a of action.assignments) {
        const x = seat(a.seatId)
        if (!x) continue
        x.characterId = a.characterId
        x.shownCharacterId = a.shownCharacterId
        x.alignment = a.alignment
        x.shownAlignment = a.characterId === 'lunatic' ? 'evil' : a.alignment
        x.reminders = a.reminders
        x.isDead = false
        x.hasGhostVote = true
        x.diesAtDawn = false
      }
      s.bluffs = action.bluffs
      break
    case 'setCharacter': {
      const x = seat(action.seatId)
      if (!x) break
      if (s.phase !== 'lobby' && x.characterId !== action.characterId) clearAbilityEffects(s, x)
      x.characterId = action.characterId
      x.shownCharacterId = action.shownCharacterId
      x.alignment = action.alignment
      x.shownAlignment = action.shownAlignment
      if (action.shouldNotify && s.phase !== 'lobby') {
        const m = youAreMessage(s, x, true)
        if (m) s.messages.push(m)
      }
      log(s, `${x.name} set to ${BY_ID[action.characterId]?.name} (${action.alignment})`)
      break
    }
    case 'setBluffs':
      s.bluffs = action.bluffs
      break
    case 'setFabled':
      s.fabledIds = action.fabledIds
      break
    case 'deal':
      s.phase = 'night'
      s.nightNumber = 1
      s.nightStep = 0
      s.messages = []
      for (const x of s.seats) {
        const m = youAreMessage(s, x, false)
        if (m) s.messages.push(m)
      }
      log(s, 'Characters dealt')
      break
    case 'addReminder': {
      const x = seat(action.seatId)
      if (!x) break
      if (action.isExclusive) {
        for (const other of s.seats) other.reminders = other.reminders.filter((r) => !(r.sourceId === action.sourceId && r.text === action.text))
      }
      if (!x.reminders.some((r) => r.sourceId === action.sourceId && r.text === action.text)) x.reminders.push({ id: newId(), text: action.text, sourceId: action.sourceId })
      break
    }
    case 'removeReminder': {
      const x = seat(action.seatId)
      if (x) x.reminders = x.reminders.filter((r) => r.id !== action.reminderId)
      break
    }
    case 'setDead': {
      const x = seat(action.seatId)
      if (!x) break
      if (action.isDead && !x.isDead) clearAbilityEffects(s, x)
      x.isDead = action.isDead
      x.deathCause = action.isDead ? 'killed' : null
      x.deathAt = action.isDead ? timeLabel(s) : null
      x.diesAtDawn = false
      if (!action.isDead) x.hasGhostVote = true
      log(s, `${x.name} ${action.isDead ? 'died' : 'revived'}`)
      break
    }
    case 'setDiesAtDawn': {
      const x = seat(action.seatId)
      if (x && action.diesAtDawn && action.killerId) markKill(x, action.killerId)
      else if (x) x.diesAtDawn = action.diesAtDawn
      if (x && !action.diesAtDawn && !x.isDead) x.reminders = x.reminders.filter((r) => r.text !== 'Dead')
      break
    }
    case 'setGhostVote': {
      const x = seat(action.seatId)
      if (x) x.hasGhostVote = action.hasGhostVote
      break
    }
    case 'setNightStep':
      s.nightStep = action.nightStep
      break
    case 'sendMessage':
      for (const to of action.to) s.messages.push(message(s, to, action.title, action.body))
      break
    case 'startDay': {
      const died = s.seats.filter((x) => x.diesAtDawn)
      for (const x of died) {
        x.isDead = true
        x.deathCause = 'killed'
        x.deathAt = `Night ${s.nightNumber}`
        x.diesAtDawn = false
        clearAbilityEffects(s, x)
      }
      expireReminders(s, 'dawn')
      clearStatusFromDead(s)
      for (const p of s.prompts) if (p.status === 'waiting') p.status = 'cancelled'
      s.phase = 'day'
      s.dayNumber = Math.max(s.dayNumber + 1, s.nightNumber)
      const body = died.length ? `${died.map((x) => x.name).join(', ')} died in the night.` : 'Nobody died in the night.'
      s.messages.push(message(s, 'all', 'Dawn breaks', body))
      log(s, body)
      break
    }
    case 'startNight':
      if (s.phase === 'day' && !s.executions.some((e) => e.day === s.dayNumber)) break
      expireReminders(s, 'dusk')
      for (const p of s.prompts) if (p.status === 'waiting') p.status = 'cancelled'
      s.phase = 'night'
      s.nightNumber += 1
      s.nightStep = 0
      s.messages.push(message(s, 'all', 'Night falls', 'Close your eyes.'))
      break
    case 'nominate': {
      if (s.phase !== 'day') break
      if (s.nominations.some((n) => n.day === s.dayNumber && !n.isClosed)) break
      if (action.isExile) {
        if (!seat(action.nominatorId) || !nominationRules(s).canBeExiled(action.nomineeId)) break
        s.nominations.push({ id: newId(), day: s.dayNumber, nominatorId: action.nominatorId, nomineeId: action.nomineeId, votes: {}, clockIndex: 0, isClosed: false, total: null, isExile: true })
        log(s, `${seat(action.nominatorId)?.name} called for ${seat(action.nomineeId)?.name}'s exile`)
        break
      }
      if (!seat(action.nominatorId) || !seat(action.nomineeId)) break
      s.nominations.push({ id: newId(), day: s.dayNumber, nominatorId: action.nominatorId, nomineeId: action.nomineeId, votes: {}, clockIndex: 0, isClosed: false, total: null })
      log(s, `${seat(action.nominatorId)?.name} nominated ${seat(action.nomineeId)?.name}`)
      const nominee = seat(action.nomineeId)
      if (nominee?.characterId === 'virgin' && !nominee.reminders.some((r) => r.sourceId === 'virgin' && r.text === 'No ability')) {
        nominee.reminders.push({ id: newId(), text: 'No ability', sourceId: 'virgin' })
      }
      break
    }
    case 'virginExecution': {
      if (s.phase !== 'day') break
      const nominated = reduce(s, { type: 'nominate', nominatorId: action.nominatorId, nomineeId: action.nomineeId })
      const n = nominated.nominations.at(-1)
      if (nominated.nominations.length === s.nominations.length || !n) break
      n.isClosed = true
      n.total = 0
      log(nominated, `${seat(action.nominatorId)?.name} nominated the Virgin and was executed immediately`)
      return reduce(nominated, { type: 'execute', seatId: action.nominatorId })
    }
    case 'setVote': {
      const n = s.nominations.find((x) => x.id === action.nominationId)
      if (!n || n.isClosed) break
      n.votes[action.seatId] = action.isRaised
      n.clockIndex = action.clockIndex
      break
    }
    case 'closeVote': {
      const n = s.nominations.find((x) => x.id === action.nominationId)
      if (!n || n.isClosed) break
      n.total = voteTotal(s, n)
      n.isClosed = true
      if (n.isExile) {
        const x = seat(n.nomineeId)
        const isExiled = !!x && !x.isDead && n.total >= exileThreshold(s.seats)
        if (x && isExiled) {
          x.isDead = true
          x.deathCause = 'exiled'
          x.deathAt = timeLabel(s)
          clearAbilityEffects(s, x)
        }
        const body = `${x?.name} ${isExiled ? 'has been exiled' : 'is not exiled'} (${n.total} of ${exileThreshold(s.seats)} needed).`
        s.messages.push(message(s, 'all', 'Exile', body))
        log(s, body)
        break
      }
      for (const x of s.seats) if (x.isDead && n.votes[x.id] && x.hasGhostVote) x.hasGhostVote = false
      log(s, `Vote on ${seat(n.nomineeId)?.name}: ${n.total}`)
      break
    }
    case 'cancelNomination':
      s.nominations = s.nominations.filter((x) => x.id !== action.nominationId)
      break
    case 'execute': {
      s.executions.push({ day: s.dayNumber, seatId: action.seatId })
      const x = action.seatId ? seat(action.seatId) : null
      const survives = x?.reminders.find((r) => r.text === 'Survives execution')
      if (x && !x.isDead && !survives) {
        x.isDead = true
        x.deathCause = 'executed'
        x.deathAt = timeLabel(s)
        clearAbilityEffects(s, x)
      }
      const body = !x ? 'Nobody was executed today.' : survives ? `${x.name} has been executed, but does not die.` : `${x.name} has been executed.`
      s.messages.push(message(s, 'all', 'Execution', body))
      log(s, body)
      break
    }
    case 'setNotes':
      s.stNotes = action.stNotes
      break
    case 'addTraveller': {
      if (s.phase === 'ended' || teamOf(action.characterId) !== 'traveller') break
      const x = newSeat(action.name)
      x.characterId = action.characterId
      x.shownCharacterId = action.characterId
      x.alignment = action.alignment
      x.shownAlignment = action.alignment
      const after = s.seats.findIndex((y) => y.id === action.afterSeatId)
      s.seats.splice(after < 0 ? s.seats.length : after + 1, 0, x)
      if (s.phase !== 'lobby') {
        const m = youAreMessage(s, x, false)
        if (m) s.messages.push(m)
      }
      log(s, `${x.name} joined as the ${BY_ID[action.characterId]?.name} (${action.alignment})`)
      break
    }
    case 'passDemon': {
      const from = seat(action.fromId)
      const to = seat(action.toId)
      if (s.phase !== 'night' || !from || !to || from.id === to.id || to.isDead) break
      markKill(from, 'imp')
      clearAbilityEffects(s, to)
      to.characterId = 'imp'
      to.shownCharacterId = 'imp'
      to.alignment = 'evil'
      to.shownAlignment = 'evil'
      to.reminders.push({ id: newId(), text: 'New Imp', sourceId: 'imp' })
      log(s, `${from.name} killed themself: ${to.name} is now the Imp`)
      break
    }
    case 'setSpyView':
      s.spyView ??= {}
      if (action.characterId) s.spyView[action.seatId] = action.characterId
      else delete s.spyView[action.seatId]
      break
    case 'setKnownTeam':
      if (s.phase === 'lobby' || !seat(action.seatId)) break
      s.knownTeams = { ...s.knownTeams, [action.seatId]: action.team.filter((k) => k.seatId !== action.seatId && seat(k.seatId)) }
      break
    case 'soberSpy':
      for (const x of s.seats.filter((y) => y.characterId === 'spy')) {
        const cleared = x.reminders.filter((r) => /poison|drunk/i.test(r.text))
        x.reminders = x.reminders.filter((r) => !cleared.includes(r))
        if (cleared.length) log(s, `${x.name}: ${cleared.map((r) => r.text).join(', ')} removed`)
      }
      s.spyView = {}
      break
    case 'toymakerSkip':
      s.toymakerSkips += 1
      log(s, 'Demon chose not to attack (Toymaker)')
      break
    case 'createPrompt':
      for (const p of s.prompts) if (p.seatId === action.prompt.seatId && p.status === 'waiting' && p.origin === 'storyteller') p.status = 'cancelled'
      s.prompts.push({ ...action.prompt, id: newId(), origin: 'storyteller', at: timeLabel(s), night: s.nightNumber, status: 'waiting', response: null, createdAt: Date.now() })
      break
    case 'record': {
      const at = timeLabel(s)
      const isRepeat = s.ledger.some((e) => e.at === at && e.seatId === action.entry.seatId && e.kind === action.entry.kind && e.text === action.entry.text)
      if (!isRepeat) {
        const entry = { ...action.entry, id: newId(), at, night: s.nightNumber, createdAt: Date.now() }
        attributeToFibbin(s, entry)
        s.ledger.push(entry)
      }
      break
    }
    case 'setLedgerTruth': {
      const e = s.ledger.find((x) => x.id === action.entryId)
      if (e) {
        e.isTrue = action.isTrue
        attributeToFibbin(s, e)
      }
      break
    }
    case 'resolvePrompt': {
      const p = s.prompts.find((x) => x.id === action.promptId)
      if (p && p.status !== 'cancelled') p.status = 'resolved'
      break
    }
    case 'cancelPrompt': {
      const p = s.prompts.find((x) => x.id === action.promptId)
      if (p && p.status === 'waiting') p.status = 'cancelled'
      break
    }
    case 'playAgain':
      return s.phase === 'ended' ? nextGame(s) : state
    case 'endGame':
      s.phase = 'ended'
      s.winner = action.winner
      s.messages.push(message(s, 'all', action.winner ? `${action.winner === 'good' ? 'Good' : 'Evil'} wins` : 'Game over', 'The Grimoire is revealed.'))
      break
  }
  return s
}

function cleanResponse(state: GameState, prompt: Pick<Prompt, 'choosePlayers' | 'chooseCharacters' | 'characterIds' | 'textLabel'>, response: PromptResponse): PromptResponse {
  const seatIds = new Set(state.seats.map((x) => x.id))
  return {
    playerIds: (response.playerIds ?? []).filter((id) => seatIds.has(id)).slice(0, prompt.choosePlayers),
    characterIds: (response.characterIds ?? []).filter((id) => prompt.characterIds.includes(id)).slice(0, prompt.chooseCharacters),
    text: prompt.textLabel ? String(response.text ?? '').slice(0, 500) : '',
  }
}

export function reducePlayer(state: GameState, seatId: string, action: PlayerAction): GameState | null {
  const s: GameState = structuredClone(state)
  s.prompts ??= []
  const seat = s.seats.find((x) => x.id === seatId)
  if (!seat || s.phase === 'lobby' || s.phase === 'ended') return null

  if (action.type === 'answerPrompt') {
    const p = s.prompts.find((x) => x.id === action.promptId)
    if (!p || p.seatId !== seatId || p.status !== 'waiting') return null
    p.response = cleanResponse(s, p, action.response)
    p.status = 'answered'
    if (p.origin === 'storyteller' && s.phase === 'night') applyChoiceEffect(s, seat, p)
    return s
  }

  const isMessage = action.kind === 'message'
  if (!isMessage && s.phase !== 'day') return null
  const spec = { choosePlayers: isMessage ? 0 : 2, chooseCharacters: 0, characterIds: [], textLabel: isMessage ? 'Message' : 'Details' }
  const response = cleanResponse(s, spec, action.response)
  if (!response.text.trim() && !response.playerIds.length) return null
  if (waitingRequests(s, seatId) >= MAX_WAITING_REQUESTS) return null
  s.prompts.push({
    ...spec, id: newId(), seatId, origin: 'player', characterId: seat.shownCharacterId ?? '', stepKey: null, at: timeLabel(s), night: s.nightNumber,
    title: isMessage ? 'Private message' : 'Ability', ability: '', canChooseSelf: true, isOptional: false,
    status: 'answered', response, createdAt: Date.now(),
  })
  return s
}

export interface PublicSeat {
  id: string
  name: string
  isDead: boolean
  hasGhostVote: boolean
  hasDevice: boolean
  travellerId: string | null
  revealedCharacterId: string | null
  revealedAlignment: Alignment | null
}

export interface PlayerView {
  role: 'player'
  code: string
  seatId: string
  scriptName: string
  scriptCharacterIds: string[]
  fabledIds: string[]
  phase: Phase
  dayNumber: number
  nightNumber: number
  isTeensy: boolean
  seats: PublicSeat[]
  me: { characterId: string | null; alignment: Alignment | null; isDealt: boolean; isHidden: boolean }
  messages: Message[]
  nominations: Nomination[]
  executions: GameState['executions']
  winner: Alignment | null
  prompts: Prompt[]
  grimoire: SpySeat[] | null
  knownTeam: KnownPlayer[]
  endReveal: { summary: string[]; demonBluffs: string[]; infoGiven: Pick<LedgerEntry, 'id' | 'night' | 'seatId' | 'characterId' | 'text' | 'isTrue' | 'unreliable'>[] } | null
}

interface SpySeat {
  id: string
  characterId: string | null
  side: Alignment
  isDead: boolean
  marks: string[]
}

const canSeeGrimoire = (state: GameState, seat: Seat | undefined): seat is Seat =>
  !!seat && state.phase === 'night' && seat.characterId === 'spy' && (!seat.isDead || seat.reminders.some((r) => r.text === 'Has ability'))

function spyGrimoire(state: GameState, spy: Seat): SpySeat[] {
  const isUnreliable = !!unreliableReason(state, spy)
  const overrides = isUnreliable ? state.spyView ?? {} : {}
  const isVisible = (x: Seat, text: string) => !(isUnreliable && x.id === spy.id && /poison|drunk/i.test(text))
  return state.seats.map((x) => {
    const characterId = overrides[x.id] ?? x.characterId
    return { id: x.id, characterId, side: overrides[x.id] ? defaultAlignment(characterId ?? '') : x.alignment, isDead: x.isDead, marks: overrides[x.id] ? [] : x.reminders.map((r) => r.text).filter((text) => isVisible(x, text)) }
  })
}

const summaryName = (state: GameState, id: string | null | undefined) => {
  const x = state.seats.find((y) => y.id === id)
  return x ? `${x.name} (${BY_ID[x.characterId ?? '']?.name ?? 'no character'})` : 'A player who left'
}

const summaryChanges = (state: GameState, at: string) => state.log.filter((l) => l.at === at && /set to|is now the|joined as/.test(l.text)).map((l) => l.text)

const killedAt = (state: GameState, at: string) => state.seats.filter((x) => x.deathAt === at && x.deathCause === 'killed').map((x) => summaryName(state, x.id))

function nightSummary(state: GameState, i: number) {
  const killed = killedAt(state, `Night ${i}`)
  const deaths = killed.length ? `${killed.join(', ')} died.` : i > 1 ? 'Nobody died.' : ''
  const events = [...summaryChanges(state, `Night ${i}`), deaths].filter(Boolean)
  return events.length ? `Night ${i}: ${events.join(' ')}` : null
}

function voteSummary(state: GameState, n: Nomination) {
  const isExiled = state.seats.some((x) => x.id === n.nomineeId && x.deathCause === 'exiled')
  const outcome = !n.isExile ? '' : isExiled ? ', exiled' : ', not exiled'
  return `${summaryName(state, n.nominatorId)} ${n.isExile ? 'called for the exile of' : 'nominated'} ${summaryName(state, n.nomineeId)}: ${n.total ?? 0} votes${outcome}.`
}

function daySummary(state: GameState, i: number) {
  const votes = state.nominations.filter((n) => n.day === i && n.isClosed).map((n) => voteSummary(state, n))
  const deaths = killedAt(state, `Day ${i}`).map((x) => `${x} died.`)
  const decisions = state.executions.filter((e) => e.day === i)
  const executed = decisions.flatMap((e) => (e.seatId ? [`${summaryName(state, e.seatId)} was executed.`] : []))
  const verdict = executed.join(' ') || (decisions.length ? 'Nobody was executed.' : '')
  const events = [...votes, ...deaths, ...summaryChanges(state, `Day ${i}`), verdict].filter(Boolean)
  return `Day ${i}: ${events.join(' ') || 'No nominations.'}`
}

export function gameSummary(state: GameState): string[] {
  const lines: (string | null)[] = []
  for (let i = 1; i <= Math.max(state.nightNumber, state.dayNumber); i++) lines.push(nightSummary(state, i), i <= state.dayNumber ? daySummary(state, i) : null)
  const demons = state.seats.filter((x) => teamOf(x.characterId) === 'demon').map((x) => summaryName(state, x.id))
  if (demons.length) lines.push(`The Demon: ${demons.join(', ')}.`)
  if (state.winner) lines.push(`${state.winner === 'good' ? 'Good' : 'Evil'} wins.`)
  return lines.filter((l): l is string => !!l)
}

export interface StView {
  role: 'st'
  state: GameState
  connectedSeatIds: string[]
}

export type View = PlayerView | StView

const visibleTeam = (state: GameState, seatId: string) => (state.phase === 'night' ? state.knownTeams?.[seatId] ?? [] : [])

export function playerView(state: GameState, seatId: string): PlayerView {
  const me = state.seats.find((x) => x.id === seatId)
  const isEnded = state.phase === 'ended'
  const isHidden = state.phase === 'day'
  return {
    role: 'player', code: state.code, seatId, scriptName: state.scriptName, scriptCharacterIds: state.scriptCharacterIds,
    fabledIds: state.fabledIds, phase: state.phase, dayNumber: state.dayNumber, nightNumber: state.nightNumber, isTeensy: state.isTeensy,
    seats: state.seats.map((x) => ({
      id: x.id, name: x.name, isDead: x.isDead, hasGhostVote: x.hasGhostVote, hasDevice: x.hasDevice,
      travellerId: isTraveller(x) ? x.characterId : null,
      revealedCharacterId: isEnded ? x.characterId : null,
      revealedAlignment: isEnded ? x.alignment : null,
    })),
    me: {
      characterId: state.phase === 'lobby' || isHidden ? null : me?.shownCharacterId ?? null,
      alignment: isHidden ? null : me?.shownAlignment ?? 'good',
      isDealt: state.phase !== 'lobby',
      isHidden,
    },
    messages: state.messages.filter((m) => m.to === 'all' || (m.to === seatId && !isHidden)),
    nominations: state.nominations.filter((n) => n.day === state.dayNumber),
    executions: state.executions,
    winner: state.winner,
    prompts: (state.prompts ?? [])
      .filter((p) => p.seatId === seatId && p.status !== 'cancelled' && (!isHidden || p.origin === 'player'))
      .map((p) => (p.origin === 'player' ? { ...p, characterId: '' } : p))
      .slice(-10),
    knownTeam: visibleTeam(state, seatId),
    grimoire: canSeeGrimoire(state, me) ? spyGrimoire(state, me) : null,
    endReveal: isEnded
      ? {
          summary: gameSummary(state),
          demonBluffs: state.bluffs,
          infoGiven: state.ledger.filter((e) => e.kind === 'info').map(({ id, night, seatId, characterId, text, isTrue, unreliable }) => ({ id, night, seatId, characterId, text, isTrue, unreliable })),
        }
      : null,
  }
}
