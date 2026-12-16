import { shuffle, sample } from 'lodash-es'
import { BY_ID, FIRST_NIGHT_ORDER, OTHER_NIGHT_ORDER, TEAM_LABEL, isGoodTeam, type Character, type Team } from '../shared/characters'
import { DISTRIBUTION, ONCE_PER_GAME_AT_NIGHT, defaultAlignment, fibbinStatus, hasEvilStartingInfo, isTraveller, misregisteringSeats, newId, teamOf, unreliableReason, type Alignment, type GameState, type KnownPlayer, type Prompt, type PromptSpec, type Reminder, type Seat } from '../shared/game'

interface SetupAssignment {
  seatId: string
  characterId: string
  shownCharacterId: string
  alignment: Alignment
  reminders: Reminder[]
}

function outsiderAdjustment(characterIds: string[]) {
  return characterIds.reduce((sum, id) => {
    const m = BY_ID[id]?.outsiderModifier
    if (m === 'plusOrMinusOne') return sum + (Math.random() < 0.5 ? -1 : 1)
    return sum + (m ?? 0)
  }, 0)
}

const UNKNOWING = ['drunk', 'lunatic', 'marionette']

export function generateSetup(state: GameState): { assignments: SetupAssignment[]; bluffs: string[]; problems: string[] } {
  const seats = state.seats.filter((s) => !isTraveller(s))
  const problems: string[] = []
  const n = Math.min(15, Math.max(5, seats.length))
  if (seats.length < 5) problems.push('You need at least 5 players.')
  if (seats.length > 15) problems.push('Grimkeeper supports up to 15 players.')
  if (state.isTeensy && seats.length > 6) problems.push('Teensyville scripts are built for 5 or 6 players.')

  const onScript = (team: Character['team']) => state.scriptCharacterIds.filter((id) => BY_ID[id]?.team === team)
  const [baseTf, baseOs, minionCount, demonCount] = DISTRIBUTION[n]
  const demons = sample(onScript('demon'))
  const minions = shuffle(onScript('minion')).slice(0, minionCount)
  if (!demons) problems.push('The script has no Demon.')
  if (minions.length < minionCount) problems.push(`The script needs ${minionCount} Minions.`)

  const evil = [demons, ...minions].filter((x): x is string => !!x)
  const outsiderPool = onScript('outsider')
  const sentinelShift = state.fabledIds.includes('sentinel') ? sample([-1, 0, 1])! : 0
  const outsiderCount = Math.max(0, Math.min(outsiderPool.length, baseOs + outsiderAdjustment(evil) + sentinelShift))
  const outsiders = shuffle(outsiderPool).slice(0, outsiderCount)
  const townsfolkCount = seats.length - evil.length - outsiders.length
  const townsfolk = shuffle(onScript('townsfolk')).slice(0, Math.max(0, townsfolkCount))
  if (townsfolk.length < townsfolkCount) problems.push('Not enough Townsfolk on the script for this many players.')
  if (demonCount !== 1) problems.push('Unexpected Demon count.')

  const bag = shuffle([...evil, ...outsiders, ...townsfolk])
  const inPlay = new Set(bag)
  const notInPlayTownsfolk = shuffle(onScript('townsfolk').filter((id) => !inPlay.has(id)))
  const drunkAs = inPlay.has('drunk') ? notInPlayTownsfolk.shift() : undefined

  const assignments: SetupAssignment[] = seats.map((seat, i) => {
    const characterId = bag[i] ?? 'washerwoman'
    const shownCharacterId = characterId === 'drunk' ? drunkAs ?? 'washerwoman' : characterId === 'lunatic' ? demons ?? 'imp' : characterId
    return { seatId: seat.id, characterId, shownCharacterId, alignment: defaultAlignment(characterId), reminders: [] }
  })

  const goodAssignments = assignments.filter((a) => a.alignment === 'good')
  const addReminder = (seatId: string | undefined, text: string, sourceId: string) => {
    const a = assignments.find((x) => x.seatId === seatId)
    if (a) a.reminders.push({ id: newId(), text, sourceId })
  }
  if (inPlay.has('fortuneteller')) addReminder(sample(goodAssignments.filter((a) => a.characterId !== 'fortuneteller'))?.seatId, 'Red herring', 'fortuneteller')
  if (inPlay.has('grandmother')) addReminder(sample(goodAssignments.filter((a) => a.characterId !== 'grandmother'))?.seatId, 'Grandchild', 'grandmother')
  if (inPlay.has('eviltwin')) addReminder(sample(goodAssignments)?.seatId, 'Twin', 'eviltwin')
  if (inPlay.has('drunk')) addReminder(assignments.find((a) => a.characterId === 'drunk')?.seatId, 'Is the Drunk', 'drunk')
  if (inPlay.has('nodashii')) {
    const demonIndex = assignments.findIndex((a) => a.characterId === 'nodashii')
    for (const direction of [1, -1]) {
      for (let step = 1; step < assignments.length; step++) {
        const len = assignments.length
        const a = assignments[(((demonIndex + direction * step) % len) + len) % len]
        if (BY_ID[a.characterId]?.team === 'townsfolk') {
          addReminder(a.seatId, 'Poisoned', 'nodashii')
          break
        }
      }
    }
  }

  const spareOutsiders = shuffle(outsiderPool.filter((id) => !inPlay.has(id)))
  const bluffs = [...notInPlayTownsfolk, ...spareOutsiders.filter((id) => !UNKNOWING.includes(id)), ...spareOutsiders.filter((id) => UNKNOWING.includes(id))].slice(0, 3)
  return { assignments, bluffs, problems }
}

const SPECIAL_STEPS: Record<string, { name: string; first: string; other: string }> = {
  dusk: { name: 'Dusk', first: 'Everyone closes their eyes. Check the Grimoire before waking anyone.', other: 'Everyone closes their eyes. Clear reminders that expire at dusk.' },
  minioninfo: { name: 'Minion info', first: 'Wake all Minions. Show them who the Demon is and who each other are.', other: '' },
  demoninfo: { name: 'Demon info', first: 'Wake the Demon. Show them their Minions, then 3 good characters not in play (bluffs).', other: '' },
  dawn: { name: 'Dawn', first: 'Wait a few seconds, then call everyone to open their eyes.', other: 'Wait a few seconds, then announce who died and open the day.' },
}

export interface NightStep {
  key: string
  characterId: string
  title: string
  instruction: string
  seats: Seat[]
  isSkipped?: string
}

const WORKS_WHEN_DEAD = ['ravenkeeper', 'sage', 'moonchild', 'sweetheart', 'barber', 'klutz']

function skipReason(state: GameState, id: string, seats: Seat[]): string | null {
  const today = `Day ${state.dayNumber}`
  const diedToday = (s: Seat) => s.isDead && s.deathAt === today
  const isDyingTonight = seats.some((s) => s.diesAtDawn)
  if (ONCE_PER_GAME_AT_NIGHT.includes(id) && seats.every((s) => s.reminders.some((r) => r.text === 'No ability' && r.sourceId === id))) return 'They have already used their once-per-game ability.'
  switch (id) {
    case 'ravenkeeper': return isDyingTonight ? null : 'Only if they die tonight.'
    case 'sage': return isDyingTonight ? null : 'Only if the Demon killed them tonight.'
    case 'grandmother': return state.seats.some((s) => s.diesAtDawn && s.reminders.some((r) => r.text === 'Grandchild')) ? null : 'Only if the grandchild dies tonight.'
    case 'undertaker': return state.executions.some((e) => e.day === state.dayNumber && e.seatId) ? null : 'Nobody was executed today.'
    case 'godfather': return state.seats.some((s) => teamOf(s.characterId) === 'outsider' && diedToday(s)) ? null : 'No Outsider died today.'
    case 'zombuul': return state.seats.some(diedToday) ? 'Somebody died today, so the Zombuul does not kill.' : null
    case 'moonchild': return seats.some(diedToday) ? null : 'Only if the Moonchild died today.'
    case 'sweetheart':
    case 'barber': return seats.some((s) => diedToday(s) || s.diesAtDawn) ? null : 'Only if they died today or tonight.'
    default: return null
  }
}

export function nightSteps(state: GameState): NightStep[] {
  const isFirst = state.nightNumber <= 1
  const order = isFirst ? FIRST_NIGHT_ORDER : OTHER_NIGHT_ORDER
  const steps: NightStep[] = []
  for (const id of order) {
    const special = SPECIAL_STEPS[id]
    if (special) {
      const text = isFirst ? special.first : special.other
      if (!text) continue
      const isEvilInfo = id === 'minioninfo' || id === 'demoninfo'
      if (isEvilInfo) {
        const team = id === 'minioninfo' ? 'minion' : 'demon'
        const seats = state.seats.filter((s) => teamOf(s.characterId) === team)
        steps.push({ key: id, characterId: id, title: special.name, instruction: text, seats, isSkipped: hasEvilStartingInfo(state) ? undefined : 'Fewer than 7 players and no Toymaker: evil gets no starting info.' })
      } else {
        steps.push({ key: id, characterId: id, title: special.name, instruction: text, seats: [] })
      }
      continue
    }
    const ch = BY_ID[id]
    const text = isFirst ? ch.firstNight : ch.otherNight
    if (!text) continue
    const seats = state.seats
      .filter((s) => s.characterId === id || (s.characterId === 'drunk' && s.shownCharacterId === id))
      .filter((s) => !s.isDead || WORKS_WHEN_DEAD.includes(id) || s.reminders.some((r) => r.text === 'Has ability'))
      .filter((s) => !s.reminders.some((r) => r.text === 'New Imp'))
    if (seats.length) steps.push({ key: id, characterId: id, title: ch.name, instruction: text, seats, isSkipped: isFirst ? undefined : skipReason(state, id, seats) ?? undefined })
    const newImps = id === 'imp' ? state.seats.filter((s) => s.reminders.some((r) => r.text === 'New Imp')) : []
    if (newImps.length) steps.push({ key: 'newimp', characterId: 'newimp', title: 'New Imp', instruction: 'Wake the new Imp and show them the Imp token: they are now the Demon. They do not kill tonight.', seats: newImps })
  }
  return steps
}


export { unreliableReason }

type InfoKind = 'ping' | 'number' | 'yesno' | 'character' | 'grandchild' | 'dreamer' | 'sage'

export interface InfoFields {
  kind: InfoKind
  players: string[]
  characterIds: string[]
  number: number
  isYes: boolean
}

export interface Draft {
  to: string[]
  title: string
  body: string
  info?: InfoFields
  team?: KnownPlayer[]
}

const INFO_KIND: Record<string, InfoKind> = {
  washerwoman: 'ping', librarian: 'ping', investigator: 'ping',
  chef: 'number', empath: 'number', clockmaker: 'number', oracle: 'number', chambermaid: 'number', mathematician: 'number', juggler: 'number',
  fortuneteller: 'yesno', seamstress: 'yesno', flowergirl: 'yesno', towncrier: 'yesno',
  undertaker: 'character', ravenkeeper: 'character', harlot: 'character',
  grandmother: 'grandchild', dreamer: 'dreamer', sage: 'sage',
}

const PING_TEAM: Record<string, Team> = { washerwoman: 'townsfolk', librarian: 'outsider', investigator: 'minion' }

export function infoShape(characterId: string) {
  const kind = INFO_KIND[characterId]
  const players = kind === 'ping' || kind === 'sage' || ['fortuneteller', 'seamstress', 'chambermaid'].includes(characterId) ? 2
    : kind === 'grandchild' || kind === 'dreamer' || ['ravenkeeper', 'harlot'].includes(characterId) ? 1 : 0
  const characters = kind === 'dreamer' ? 2 : kind === 'ping' || kind === 'character' || kind === 'grandchild' ? 1 : 0
  return { kind, players, characters, team: PING_TEAM[characterId] as Team | undefined }
}

const nameOf = (state: GameState, seatId: string | undefined) => state.seats.find((s) => s.id === seatId)?.name ?? '?'
const chName = (id: string | null | undefined) => (id ? BY_ID[id]?.name ?? id : '?')
const seatById = (state: GameState, id: string | undefined) => state.seats.find((s) => s.id === id)
const demonOf = (state: GameState) => state.seats.find((s) => teamOf(s.characterId) === 'demon')
const minionsOf = (state: GameState) => state.seats.filter((s) => teamOf(s.characterId) === 'minion')

function livingNeighbours(seats: Seat[], seat: Seat) {
  const alive = seats.filter((s) => !s.isDead || s.id === seat.id)
  const i = alive.findIndex((s) => s.id === seat.id)
  if (alive.length < 3) return alive.filter((s) => s.id !== seat.id)
  return [alive[(i - 1 + alive.length) % alive.length], alive[(i + 1) % alive.length]]
}

function trueNumber(state: GameState, characterId: string, actor: Seat): number | null {
  switch (characterId) {
    case 'chef':
      return state.seats.filter((s, i) => s.alignment === 'evil' && state.seats[(i + 1) % state.seats.length].alignment === 'evil').length
    case 'empath':
      return livingNeighbours(state.seats, actor).filter((s) => s.alignment === 'evil').length
    case 'oracle':
      return state.seats.filter((s) => s.isDead && s.alignment === 'evil').length
    case 'clockmaker': {
      const demon = demonOf(state)
      const minions = minionsOf(state)
      if (!demon || !minions.length) return 0
      const i = state.seats.indexOf(demon)
      const len = state.seats.length
      return Math.min(...minions.map((m) => {
        const d = Math.abs(state.seats.indexOf(m) - i)
        return Math.min(d, len - d)
      }))
    }
    default:
      return null
  }
}

function trueYes(state: GameState, characterId: string, players: string[]): boolean | null {
  const picked = players.map((id) => seatById(state, id)).filter((s): s is Seat => !!s)
  const demon = demonOf(state)
  switch (characterId) {
    case 'fortuneteller':
      return picked.length ? picked.some((s) => teamOf(s.characterId) === 'demon' || s.reminders.some((r) => r.text === 'Red herring')) : null
    case 'seamstress':
      return picked.length === 2 ? picked[0].alignment === picked[1].alignment : null
    case 'flowergirl':
      return !!demon && state.nominations.some((n) => n.day === state.dayNumber && n.votes[demon.id])
    case 'towncrier':
      return state.nominations.some((n) => n.day === state.dayNumber && minionsOf(state).some((m) => m.id === n.nominatorId))
    default:
      return null
  }
}

function executedToday(state: GameState) {
  const e = state.executions.filter((x) => x.day === state.dayNumber && x.seatId).at(-1)
  return seatById(state, e?.seatId ?? undefined)
}

function trueFields(state: GameState, characterId: string, actor: Seat, picks: string[]): InfoFields {
  const kind = INFO_KIND[characterId]
  const base: InfoFields = { kind, players: [], characterIds: [], number: 0, isYes: false }
  const others = state.seats.filter((s) => s.id !== actor.id)
  switch (kind) {
    case 'ping': {
      const target = sample(others.filter((s) => teamOf(s.characterId) === PING_TEAM[characterId]))
      if (!target) return base
      const decoy = sample(others.filter((s) => s.id !== target.id))
      return { ...base, players: shuffle([target.id, decoy?.id].filter((x): x is string => !!x)), characterIds: target.characterId ? [target.characterId] : [] }
    }
    case 'number':
      return { ...base, players: characterId === 'chambermaid' ? picks.slice(0, 2) : [], number: trueNumber(state, characterId, actor) ?? 0 }
    case 'yesno':
      return { ...base, players: picks.slice(0, 2), isYes: trueYes(state, characterId, picks) ?? false }
    case 'character': {
      const target = characterId === 'undertaker' ? executedToday(state) : seatById(state, picks[0])
      return { ...base, players: target && characterId !== 'undertaker' ? [target.id] : [], characterIds: target?.characterId ? [target.characterId] : [] }
    }
    case 'grandchild': {
      const child = state.seats.find((s) => s.id !== actor.id && s.reminders.some((r) => r.text === 'Grandchild'))
      return { ...base, players: child ? [child.id] : [], characterIds: child?.characterId ? [child.characterId] : [] }
    }
    case 'dreamer': {
      const target = seatById(state, picks[0])
      if (!target?.characterId) return { ...base, players: picks.slice(0, 1) }
      const isTargetGood = target.alignment === 'good'
      const decoy = sample(state.scriptCharacterIds.filter((id) => isGoodTeam(BY_ID[id].team) !== isTargetGood))
      return { ...base, players: [target.id], characterIds: shuffle([target.characterId, decoy].filter((x): x is string => !!x)) }
    }
    case 'sage': {
      const demon = demonOf(state)
      const other = sample(others.filter((s) => s.id !== demon?.id))
      return { ...base, players: shuffle([demon?.id, other?.id].filter((x): x is string => !!x)) }
    }
  }
}

export function renderInfo(state: GameState, characterId: string, f: InfoFields): string {
  const names = f.players.map((id) => nameOf(state, id))
  const n = f.number
  const yes = f.isYes ? 'YES' : 'NO'
  switch (characterId) {
    case 'washerwoman':
    case 'librarian':
    case 'investigator':
      return !f.players.length && !f.characterIds.length ? `There are no ${TEAM_LABEL[PING_TEAM[characterId]]} in play.` : `One of ${names.join(' or ')} is the ${chName(f.characterIds[0])}.`
    case 'chef': return `There ${n === 1 ? 'is 1 pair' : `are ${n} pairs`} of evil players sitting together.`
    case 'empath': return `${n} of your living neighbours ${n === 1 ? 'is' : 'are'} evil.`
    case 'clockmaker': return `The Demon is ${n} ${n === 1 ? 'step' : 'steps'} from its nearest Minion.`
    case 'oracle': return `${n} dead ${n === 1 ? 'player is' : 'players are'} evil.`
    case 'chambermaid': return `${n} of ${names.join(' and ') || 'them'} woke tonight for their ability.`
    case 'mathematician': return `${n} ${n === 1 ? 'ability' : 'abilities'} worked abnormally since dawn.`
    case 'juggler': return `You got ${n} ${n === 1 ? 'guess' : 'guesses'} right.`
    case 'fortuneteller': return `${names.join(' and ')}: ${f.isYes ? 'YES, one of them is the Demon.' : 'NO, neither is the Demon.'}`
    case 'seamstress': return `${names.join(' and ')}: ${f.isYes ? 'YES, same alignment.' : 'NO, different alignments.'}`
    case 'flowergirl': return `${yes}, a Demon ${f.isYes ? 'voted' : 'did not vote'} today.`
    case 'towncrier': return `${yes}, ${f.isYes ? 'a Minion nominated' : 'no Minion nominated'} today.`
    case 'undertaker': return f.characterIds[0] ? `The player executed today was the ${chName(f.characterIds[0])}.` : 'Nobody was executed today.'
    case 'ravenkeeper':
    case 'harlot': return `${names[0] ?? '?'} is the ${chName(f.characterIds[0])}.`
    case 'grandmother': return `Your grandchild is ${names[0] ?? '?'}, the ${chName(f.characterIds[0])}.`
    case 'dreamer': return `${names[0] ?? '?'} is one of: ${f.characterIds.map(chName).join(' or ')}.`
    case 'sage': return `The Demon is ${names.join(' or ')}.`
    default: return ''
  }
}

export function checkInfo(state: GameState, characterId: string, actor: Seat | undefined, f: InfoFields): boolean | null {
  if (!actor) return null
  const picked = f.players.map((id) => seatById(state, id))
  switch (f.kind) {
    case 'ping': {
      const team = PING_TEAM[characterId]
      if (!f.players.length && !f.characterIds.length) return !state.seats.some((s) => s.id !== actor.id && teamOf(s.characterId) === team)
      const char = f.characterIds[0]
      return !!char && BY_ID[char]?.team === team && picked.some((s) => s?.characterId === char)
    }
    case 'number': {
      const truth = trueNumber(state, characterId, actor)
      return truth === null ? null : truth === f.number
    }
    case 'yesno': {
      const truth = trueYes(state, characterId, f.players)
      return truth === null ? null : truth === f.isYes
    }
    case 'character': {
      const target = characterId === 'undertaker' ? executedToday(state) : picked[0]
      return (target?.characterId ?? undefined) === f.characterIds[0]
    }
    case 'grandchild':
      return !!picked[0]?.reminders.some((r) => r.text === 'Grandchild') && picked[0]?.characterId === f.characterIds[0]
    case 'dreamer':
      return !!picked[0]?.characterId && f.characterIds.includes(picked[0].characterId)
    case 'sage': {
      const demon = demonOf(state)
      return !!demon && f.players.includes(demon.id)
    }
  }
}

const SELF_EXCLUDED: InfoKind[] = ['ping', 'grandchild', 'sage']

function falseInfoNote(state: GameState, actor: Seat): string {
  const fibbin = fibbinStatus(state, actor)
  const reasons = misregisteringSeats(state).map((s) => `${s.name} (${chName(s.characterId)}) registers as something else`)
  if (fibbin === 'available') reasons.push("you are using Fibbin's once-per-game false info")
  const usedNote = fibbin === 'used' ? ' Fibbin has already been used.' : ''
  return reasons.length
    ? `This is false, and ${actor.name} is sober and healthy. That is within the rules if ${reasons.join(', or ')}.${usedNote}`
    : `This is false, but ${actor.name} is sober and healthy, so by the rules it should be true.${usedNote} You can still send it.`
}

export function infoCheck(state: GameState, characterId: string, actor: Seat | undefined, f: InfoFields): { blocker: string | null; note: string | null } {
  if (!actor) return { blocker: null, note: null }
  const shape = infoShape(characterId)
  const isNoneInPlay = f.kind === 'ping' && !f.players.length && !f.characterIds.length
  if (!isNoneInPlay && (f.players.length < shape.players || f.characterIds.length < shape.characters)) return { blocker: 'Finish choosing the players and characters first.', note: null }
  if (SELF_EXCLUDED.includes(f.kind) && f.players.includes(actor.id)) return { blocker: null, note: `${actor.name} would not normally be shown themselves. You can still send it.` }
  const isTrue = checkInfo(state, characterId, actor, f)
  const reason = unreliableReason(state, actor)
  if (reason?.startsWith('Vortox') && isTrue === true) return { blocker: null, note: 'This is true, but the Vortox is in play, so by the rules Townsfolk info should be false. You can still send it.' }
  return { blocker: null, note: reason || isTrue !== false ? null : falseInfoNote(state, actor) }
}

export function teamText(state: GameState, team: KnownPlayer[]): string {
  const names = (role: KnownPlayer['role']) => team.filter((k) => k.role === role).map((k) => nameOf(state, k.seatId)).join(', ')
  const [demons, minions, lunatics] = [names('demon'), names('minion'), names('lunatic')]
  return [
    demons && `Your Demon is ${demons}.`,
    minions ? `Your ${demons ? 'fellow ' : ''}Minions: ${minions}.` : !demons && 'Your Minions: none.',
    lunatics && `The Lunatic is ${lunatics}.`,
  ].filter(Boolean).join('\n')
}

const asKnown = (seats: Seat[], role: KnownPlayer['role']): KnownPlayer[] => seats.map((s) => ({ seatId: s.id, role }))

function minionInfo(state: GameState): Draft[] {
  const demons = asKnown(state.seats.filter((s) => teamOf(s.characterId) === 'demon'), 'demon')
  if (!demons.length) return []
  const minions = minionsOf(state)
  const draft = (seat: Seat, team: KnownPlayer[]): Draft => ({ to: [seat.id], title: 'Your evil team', body: teamText(state, team), team })
  return [
    ...minions.map((m) => draft(m, [...demons, ...asKnown(minions.filter((x) => x.id !== m.id), 'minion')])),
    ...state.seats.filter((s) => isTraveller(s) && s.alignment === 'evil').map((s) => draft(s, demons)),
  ]
}

function demonInfo(state: GameState, seat: Seat, team: KnownPlayer[]): Draft[] {
  return [{ to: [seat.id], title: 'Your evil team', body: `${teamText(state, team)}\nNot in play (bluffs): ${state.bluffs.map(chName).join(', ')}.`, team }]
}

export function suggest(state: GameState, step: NightStep, seat: Seat | undefined, picks: string[], chars: string[] = []): Draft[] {
  const to = seat ? [seat.id] : []
  const one = (body: string, title = step.title): Draft[] => [{ to, title, body }]
  const demon = demonOf(state)
  const minions = minionsOf(state)

  if (seat && INFO_KIND[step.characterId]) {
    if (step.characterId === 'undertaker' && !executedToday(state)) return one('Nobody was executed today. Do not wake the Undertaker.')
    const info = trueFields(state, step.characterId, seat, picks)
    if (step.characterId === 'grandmother' && !info.players.length) return one('No grandchild is marked in the Grimoire. Add the Grandchild reminder to a good player first.')
    return [{ to, title: step.title, body: renderInfo(state, step.characterId, info), info }]
  }

  switch (step.characterId) {
    case 'minioninfo':
      return minionInfo(state)
    case 'demoninfo':
      return demon ? demonInfo(state, demon, [...asKnown(minions, 'minion'), ...asKnown(state.seats.filter((s) => s.characterId === 'lunatic'), 'lunatic')]) : []
    case 'lunatic':
      return seat && state.nightNumber <= 1 ? demonInfo(state, seat, asKnown(shuffle(state.seats.filter((s) => s.id !== seat.id)).slice(0, minions.length), 'minion')) : []
    case 'newimp':
      return one(`You are evil.\n${BY_ID.imp.ability}\nYou do not kill tonight.`, 'You are now the Imp')
    case 'godfather': {
      const outsiders = state.seats.filter((s) => teamOf(s.characterId) === 'outsider')
      return state.nightNumber <= 1 ? one(outsiders.length ? `Outsiders in play: ${outsiders.map((s) => chName(s.characterId)).join(', ')}.` : 'There are no Outsiders in play.') : []
    }
    case 'eviltwin': {
      const twin = state.seats.find((s) => s.reminders.some((r) => r.text === 'Twin'))
      if (!seat || !twin) return one('Mark the good twin first.')
      return [
        { to: [seat.id], title: 'Your twin', body: `Your twin is ${twin.name}, the ${chName(twin.characterId)}.` },
        { to: [twin.id], title: 'Your twin', body: `Your twin is ${seat.name}, the ${chName(seat.characterId)}.` },
      ]
    }
    case 'cerenovus': {
      const target = seatById(state, picks[0])
      return target && chars[0] ? [{ to: [target.id], title: 'You are mad', body: `Tomorrow, you must be "mad" that you are the ${chName(chars[0])}, or you might be executed.` }] : []
    }
    default:
      return []
  }
}


export function promptSpecFor(state: GameState, step: NightStep, seat: Seat): PromptSpec | null {
  const acting = BY_ID[step.characterId]
  const shown = seat.shownCharacterId ? BY_ID[seat.shownCharacterId] : null
  if (!acting || !shown) return null
  const choosePlayers = acting.choose ?? 0
  const chooseCharacters = acting.chooseCharacters ?? 0
  if (!choosePlayers && !chooseCharacters) return null
  const teams = acting.characterTeams
  return {
    seatId: seat.id, characterId: shown.id, stepKey: step.key, title: `${shown.name}: wake up`, ability: shown.ability,
    choosePlayers, chooseCharacters, canChooseSelf: !acting.cannotChooseSelf, isOptional: !!acting.isOptional, textLabel: null,
    characterIds: chooseCharacters ? state.scriptCharacterIds.filter((id) => !teams || teams.includes(BY_ID[id].team)) : [],
  }
}

export function choiceHint(state: GameState, actor: Seat | undefined, characterId: string, picks: string[], chars: string[]): string | null {
  const target = state.seats.find((s) => s.id === picks[0])
  const chosen = chars[0] ? BY_ID[chars[0]]?.name : null
  const isDemon = (s: Seat | undefined) => teamOf(s?.characterId ?? null) === 'demon'
  switch (characterId) {
    case 'gambler':
      return target && chosen ? `${target.name} is the ${chName(target.characterId)}: the guess (${chosen}) is ${target.characterId === chars[0] ? 'RIGHT, the Gambler lives' : 'WRONG, the Gambler dies'}.` : null
    case 'courtier':
      return chosen ? `${chosen} is drunk for 3 nights and 3 days${state.seats.some((s) => s.characterId === chars[0]) ? '' : ' (not in play: no effect)'}. Add Drunk 1 to that player.` : null
    case 'philosopher':
      return chosen ? `They gain the ${chosen} ability. ${state.seats.some((s) => s.characterId === chars[0]) ? `The real ${chosen} is now drunk.` : `${chosen} is not in play.`} Set their character in the Grimoire, keeping "they think they are" as ${chosen}.` : null
    case 'pithag':
      return target && chosen ? `${target.name} becomes the ${chosen}${state.seats.some((s) => s.characterId === chars[0]) ? ' (already in play: nothing happens)' : ''}. Update them in the Grimoire and tell them.` : null
    case 'cerenovus':
      return target && chosen ? `${target.name} must be mad they are the ${chosen} tomorrow.` : null
    case 'slayer':
    case 'gunslinger':
    case 'moonchild':
    case 'klutz': {
      if (!target) return null
      const reason = actor ? unreliableReason(state, actor) : null
      const isRealCharacter = actor?.characterId === characterId
      if (characterId === 'slayer') return !isRealCharacter || reason ? `${actor?.name} is not really a working Slayer (${reason ?? 'not the Slayer'}): nothing happens.` : isDemon(target) ? `${target.name} IS the Demon: they die.` : target.characterId === 'recluse' ? `${target.name} is the Recluse: may register as the Demon, your call.` : `${target.name} is not the Demon: nothing happens.`
      if (characterId === 'klutz') return target.alignment === 'evil' ? `${target.name} is evil: good loses${reason ? ` (unless the Klutz is ${reason})` : ''}.` : `${target.name} is good: nothing happens.`
      if (characterId === 'moonchild') return target.alignment === 'good' ? `${target.name} is good: they die tonight${reason ? ` (unless the Moonchild is ${reason})` : ''}.` : `${target.name} is evil: nothing happens.`
      return `${target.name} dies if they voted on the first vote today.`
    }
    default:
      return null
  }
}

export const describeResponse = (state: GameState, p: Prompt) => {
  const r = p.response
  if (!r) return ''
  return [r.playerIds.map((id) => state.seats.find((s) => s.id === id)?.name).join(', '), r.characterIds.map(chName).join(', '), r.text].filter(Boolean).join(' · ') || 'nobody'
}

interface GameOver {
  winner: Alignment
  reason: string
  caveats: string[]
}

const isWorking = (seat: Seat) => !seat.reminders.some((r) => /poison|drunk/i.test(r.text) && r.text !== 'Is the Drunk')
const opposite = (a: Alignment): Alignment => (a === 'good' ? 'evil' : 'good')

export function gameOverCheck(state: GameState): GameOver | null {
  if (state.phase !== 'day' && state.phase !== 'night') return null
  const players = state.seats.filter((s) => !isTraveller(s))
  const living = players.filter((s) => !s.isDead)
  const working = (id: string) => players.find((s) => s.characterId === id && !s.isDead && isWorking(s))
  const todays = state.phase === 'day' ? state.executions.filter((e) => e.day === state.dayNumber) : []
  const today = todays.at(-1)
  const executed = today?.seatId ? players.find((s) => s.id === today.seatId && s.isDead && s.deathCause === 'executed') : undefined

  if (executed?.characterId === 'saint' && isWorking(executed)) {
    return { winner: opposite(executed.alignment), reason: `${executed.name}, the Saint, died by execution.`, caveats: [] }
  }
  const evilTwin = working('eviltwin')
  if (executed && evilTwin && executed.alignment === 'good' && executed.reminders.some((r) => r.sourceId === 'eviltwin')) {
    return { winner: 'evil', reason: `${executed.name}, the good twin, was executed.`, caveats: [] }
  }

  const demons = players.filter((s) => teamOf(s.characterId) === 'demon')
  const livingDemons = demons.filter((s) => !s.isDead)
  if (!livingDemons.length && players.some((s) => s.characterId)) {
    const caveats: string[] = []
    const scarletWoman = working('scarletwoman')
    if (scarletWoman && living.length >= 4) caveats.push(`If 5 or more were alive when the Demon died, ${scarletWoman.name} (Scarlet Woman) becomes the Demon: change their character instead.`)
    if (demons.some((s) => s.characterId === 'imp' && s.deathCause === 'killed')) caveats.push('If the Imp killed themself, a living Minion becomes the Imp: change their character instead.')
    if (demons.some((s) => s.characterId === 'zombuul')) caveats.push("The Zombuul's first death doesn't count: they live on, registering as dead.")
    const mastermind = working('mastermind')
    if (mastermind && demons.some((s) => s.deathCause === 'executed' && s.deathAt === `Day ${state.dayNumber}`)) caveats.push(`${mastermind.name} (Mastermind) is alive: play one more day. If someone is executed then, their team loses.`)
    const goodTwin = evilTwin && living.find((s) => s.alignment === 'good' && s.reminders.some((r) => r.sourceId === 'eviltwin'))
    if (evilTwin && goodTwin) caveats.push(`Good can't win while both twins (${evilTwin.name} and ${goodTwin.name}) are alive.`)
    return { winner: 'good', reason: demons.length ? 'No Demon is alive.' : 'No Demon is in play.', caveats }
  }

  const mayor = working('mayor')
  if (today && !today.seatId && mayor && living.length === 3) {
    return { winner: mayor.alignment, reason: `Only 3 players are alive, nobody was executed, and ${mayor.name} is the Mayor.`, caveats: [] }
  }
  if (today && !today.seatId && working('vortox')) {
    return { winner: 'evil', reason: 'Nobody was executed today and the Vortox is alive.', caveats: [] }
  }
  if (livingDemons.length && living.length <= 2) {
    return { winner: 'evil', reason: `Only ${living.length} player${living.length === 1 ? ' is' : 's are'} alive (Travellers don't count).`, caveats: [] }
  }
  return null
}
