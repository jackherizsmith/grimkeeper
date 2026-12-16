let rng = Math.random
Math.random = () => rng()
const seeded = (seed: number) => () => {
  seed |= 0
  seed = (seed + 0x6d2b79f5) | 0
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296
}

const { sample, shuffle } = await import('lodash-es')
const { BY_ID, CHARACTERS, SCRIPTS } = await import('../src/shared/characters')
const game = await import('../src/shared/game')
const rules = await import('../src/app/rules')
type GameState = import('../src/shared/game').GameState
type Seat = import('../src/shared/game').Seat
type Action = import('../src/shared/game').Action
type PlayerAction = import('../src/shared/game').PlayerAction
type PromptResponse = import('../src/shared/game').PromptResponse
type Draft = import('../src/app/rules').Draft
type InfoFields = import('../src/app/rules').InfoFields

const { newGame, reduce, reducePlayer, playerView, nominationRules, onTheBlock, voteThreshold, exileThreshold, teamOf, unreliableReason, DISTRIBUTION } = game
const { generateSetup, nightSteps, promptSpecFor, suggest, checkInfo, infoCheck, gameOverCheck } = rules

const NAMES = ['Ana', 'Ben', 'Cat', 'Dan', 'Eve', 'Fay', 'Gus', 'Hal', 'Ivy', 'Jo', 'Kit', 'Lu', 'Max', 'Ned', 'Oli', 'Pip', 'Quin', 'Ray', 'Sam', 'Tom']
const WORKS_WHEN_DEAD = ['ravenkeeper', 'sage', 'moonchild', 'sweetheart', 'barber', 'klutz']
const STATUS = /poison|drunk|^safe$|protected|^mad$|cursed|chosen|survives execution|cannot die/i
const TRAVELLERS = CHARACTERS.filter((c) => c.team === 'traveller').map((c) => c.id)
const FABLED = CHARACTERS.filter((c) => c.team === 'fabled').map((c) => c.id)

interface Failure { key: string; message: string; config: string; seed: number; at: string }
const failures = new Map<string, Failure & { count: number }>()
let current = { config: '', seed: 0, at: '' }
const fail = (key: string, message: string) => {
  const existing = failures.get(key)
  if (existing) existing.count++
  else failures.set(key, { key, message, ...current, count: 1 })
}

let state: GameState
const stats = { nights: 0, days: 0, prompts: 0, infoChecked: 0, falseForUnreliable: 0, nominations: 0, executions: 0, deaths: 0, autoResolved: 0, requests: 0, over: 0, suggestedOver: 0, travellers: 0, exiles: 0, exiled: 0, starPasses: 0, spyViews: 0, spyLies: 0, fibbinChecks: 0, ruleBreakingNominations: 0, lateExecutions: 0, playAgains: 0, teamsShown: 0 }
const act = (action: Action) => {
  try {
    state = reduce(state, action)
  } catch (e) {
    fail(`throw:${action.type}`, `reduce(${action.type}) threw: ${(e as Error).message}`)
  }
  checkState(action.type)
}
const play = (seatId: string, action: PlayerAction) => {
  try {
    const next = reducePlayer(state, seatId, action)
    if (next) state = next
    checkState(`player:${action.type}`)
    return !!next
  } catch (e) {
    fail(`throw:player:${action.type}`, `reducePlayer(${action.type}) threw: ${(e as Error).message}`)
    return false
  }
}
const seat = (id: string) => state.seats.find((s) => s.id === id)
const alive = () => state.seats.filter((s) => !s.isDead)

function checkState(context: string) {
  const secrets = [state.stToken, ...state.seats.flatMap((s) => [s.token, s.claimToken ?? ''])].filter(Boolean)
  for (const s of state.seats) {
    const seen = new Set<string>()
    for (const r of s.reminders) {
      const k = `${r.sourceId}:${r.text}`
      if (seen.has(k)) fail(`dup-reminder:${k}`, `${context}: duplicate reminder ${r.text} (${r.sourceId}) on one seat`)
      seen.add(k)
    }
    if (state.phase === 'day' && s.diesAtDawn) fail('day-dies-at-dawn', `${context}: a seat is still marked dies-at-dawn during the day`)
    if (state.phase === 'day' && s.isDead && !s.reminders.some((r) => r.text === 'Has ability')) {
      const status = s.reminders.filter((r) => STATUS.test(r.text) && r.text !== 'Is the Drunk' && r.text !== 'Survives execution')
      if (status.length && context === 'startDay') fail(`dead-status:${status[0].text}`, `${context}: dead player keeps ${status.map((r) => r.text).join(', ')} at dawn`)
    }
  }
  for (const [source, text] of [['poisoner', 'Poisoned'], ['monk', 'Safe'], ['butler', 'Master'], ['witch', 'Cursed'], ['exorcist', 'Chosen']]) {
    const holders = state.seats.filter((s) => s.reminders.some((r) => r.sourceId === source && r.text === text)).length
    const sources = state.seats.filter((s) => s.characterId === source).length
    if (holders > Math.max(1, sources)) fail(`multi:${source}`, `${context}: ${holders} seats hold ${text} from the ${source}`)
  }
  for (const e of state.ledger) if (!seat(e.seatId)) fail('ledger-orphan', `${context}: ledger entry for a missing seat`)
  for (const m of state.messages) if (m.to !== 'all' && !seat(m.to)) fail('message-orphan', `${context}: message to a missing seat`)

  for (const me of state.seats) {
    const view = playerView(state, me.id)
    const json = JSON.stringify(view)
    for (const secret of secrets) if (json.includes(secret)) fail('leak-token', `${context}: a token reached a player's view`)
    for (const word of ['"ledger"', '"reminders"', '"stNotes"', '"log"', '"bluffs"', '"alignment":"evil"']) {
      if (json.includes(word) && !(word === '"alignment":"evil"' && view.me.alignment === 'evil')) fail(`leak-field:${word}`, `${context}: ${word} reached a player's view`)
    }
    if (state.phase !== 'ended' && view.endReveal) fail('leak-end-reveal', `${context}: end-of-game reveal sent before the end`)
    for (const s of view.seats) {
      const real = seat(s.id)
      if (state.phase !== 'ended' && s.revealedCharacterId) fail('leak-character', `${context}: another seat's character revealed before the end`)
      if (s.travellerId && real && teamOf(real.characterId) !== 'traveller') fail('leak-traveller', `${context}: travellerId on a non-Traveller`)
    }
    for (const m of view.messages) if (m.to !== 'all' && m.to !== me.id) fail('leak-message', `${context}: someone else's message reached a player`)
    for (const p of view.prompts) if (p.seatId !== me.id) fail('leak-prompt', `${context}: someone else's prompt reached a player`)
    if (state.phase !== 'night' && view.knownTeam.length) fail('team-hidden', `${context}: the evil team is on a phone outside the night`)
    if (state.phase === 'night' && JSON.stringify(view.knownTeam) !== JSON.stringify(state.knownTeams?.[me.id] ?? [])) fail('team-view', `${context}: a phone shows a different team from the one given`)
    if (state.phase === 'day') {
      if (view.me.characterId || view.me.alignment) fail('day-identity', `${context}: character or alignment shown by day`)
      if (view.messages.some((m) => m.to !== 'all')) fail('day-private', `${context}: private message shown by day`)
      if (view.prompts.some((p) => p.origin !== 'player' || p.characterId)) fail('day-prompt', `${context}: night prompt or character id shown by day`)
    }
    if (state.phase === 'night' && view.me.characterId !== me.shownCharacterId) fail('night-identity', `${context}: player sees a character other than their shown one`)
    const canSpy = state.phase === 'night' && me.characterId === 'spy' && (!me.isDead || me.reminders.some((r) => r.text === 'Has ability'))
    if (view.grimoire && !canSpy) fail('leak-grimoire', `${context}: the Grimoire reached a player who is not a working Spy at night (${me.characterId}, ${state.phase})`)
    if (canSpy && !view.grimoire) fail('spy-no-grimoire', `${context}: the Spy cannot see the Grimoire at night`)
    if (view.grimoire) {
      stats.spyViews++
      const lies = view.grimoire.filter((g) => g.characterId !== seat(g.id)?.characterId)
      if (lies.length && !unreliableReason(state, me)) fail('spy-false-grimoire', `${context}: a sober, healthy Spy sees a false Grimoire`)
      if (view.grimoire.find((g) => g.id === me.id)?.marks.some((m) => /poison|drunk/i.test(m))) fail('spy-sees-own-poison', `${context}: the Spy can see they are drunk or poisoned`)
      if (view.grimoire.length !== state.seats.length) fail('spy-grimoire-seats', `${context}: the Spy's Grimoire is missing seats`)
    }
    for (const p of state.prompts) if (p.seatId === me.id && p.status === 'waiting' && p.origin === 'storyteller' && state.phase === 'night' && !view.prompts.some((x) => x.id === p.id)) fail('prompt-hidden', `${context}: a waiting wake prompt is not on the player's phone`)
    for (const s of state.seats) if (teamOf(s.characterId) === 'traveller' && view.seats.find((x) => x.id === s.id)?.travellerId !== s.characterId) fail('traveller-hidden', `${context}: a Traveller's character is not public`)
    if (view.endReveal && (!view.endReveal.summary.length || view.endReveal.summary.some((l) => /undefined|NaN|someone/.test(l)))) fail('end-summary', `${context}: bad game summary: ${view.endReveal.summary.join(' | ')}`)
  }
}

function checkTeam(stepId: string, recipient: Seat, draft: Draft) {
  stats.teamsShown++
  const team = draft.team ?? []
  const idsOf = (role: string) => team.filter((k) => k.role === role).map((k) => k.seatId).sort().join()
  const real = (name: string) => state.seats.filter((s) => s.id !== recipient.id && teamOf(s.characterId) === name).map((s) => s.id).sort().join()
  if (team.some((k) => !draft.body.includes(seat(k.seatId)!.name))) fail('team-text', `team: the message and the marked players differ: "${draft.body}"`)
  if (stepId === 'lunatic') {
    if (team.length !== state.seats.filter((s) => teamOf(s.characterId) === 'minion').length) fail('team-lunatic', 'team: the Lunatic is shown the wrong number of Minions')
    return
  }
  if (recipient.alignment !== 'evil') fail('team-good', `team: a good ${recipient.characterId} is shown the evil team`)
  const isTraveller = teamOf(recipient.characterId) === 'traveller'
  if (idsOf('demon') !== real('demon')) fail('team-demon', `team: the ${recipient.characterId} is shown the wrong Demon`)
  if (idsOf('minion') !== (isTraveller ? '' : real('minion'))) fail('team-minions', `team: the ${recipient.characterId} is shown the wrong Minions`)
}

function checkFibbin(characterId: string, actorId: string, info: InfoFields) {
  const lie = { ...info, isYes: !info.isYes }
  const check = (s: GameState) => infoCheck(s, characterId, s.seats.find((x) => x.id === actorId), lie)
  const unused = { ...state, fabledIds: ['fibbin'], ledger: [] }
  const used = reduce(unused, { type: 'record', entry: { seatId: actorId, characterId, kind: 'info', text: 'lie', choice: '', isTrue: false, unreliable: null } })
  const corrected = reduce(used, { type: 'setLedgerTruth', entryId: used.ledger[0].id, isTrue: true })
  const nextNight = (s: GameState) => ({ ...s, nightNumber: s.nightNumber + 1 })
  const expectNote = (key: string, s: GameState, pattern: RegExp) => {
    const { blocker, note } = check(s)
    if (blocker) fail(`${key}-blocked`, `false info: the Storyteller is blocked (${key}): ${blocker}`)
    if (!pattern.test(note ?? '')) fail(key, `false info: wrong guidance (${key}): ${note}`)
  }
  expectNote('fibbin-absent', { ...unused, fabledIds: [] }, /should be true\. You can/)
  expectNote('fibbin-unused', unused, /using Fibbin/)
  expectNote('fibbin-resend', used, /using Fibbin/)
  expectNote('fibbin-used', nextNight(used), /already been used/)
  expectNote('fibbin-corrected', nextNight(corrected), /using Fibbin/)
  stats.fibbinChecks++
}

function checkSetup(n: number, isTeensy: boolean) {
  const players = state.seats.filter((s) => teamOf(s.characterId) !== 'traveller')
  const count = (team: string) => players.filter((s) => teamOf(s.characterId) === team).length
  const [tf, os, mn, dm] = DISTRIBUTION[n]
  if (count('demon') !== dm) fail('setup-demons', `setup: ${count('demon')} Demons for ${n} players`)
  if (count('minion') !== mn) fail('setup-minions', `setup: ${count('minion')} Minions, expected ${mn}`)
  const evilIds = players.filter((s) => ['minion', 'demon'].includes(teamOf(s.characterId) ?? '')).map((s) => s.characterId ?? '')
  const pool = state.scriptCharacterIds.filter((id) => BY_ID[id]?.team === 'outsider').length
  const hasRange = evilIds.some((id) => BY_ID[id]?.outsiderModifier === 'plusOrMinusOne')
  const fixed = evilIds.reduce((sum, id) => sum + (typeof BY_ID[id]?.outsiderModifier === 'number' ? Number(BY_ID[id]?.outsiderModifier) : 0), 0)
  const spread = (hasRange ? 1 : 0) + (state.fabledIds.includes('sentinel') ? 1 : 0)
  const expected = [os + fixed - spread, os + fixed + spread].map((x) => Math.max(0, Math.min(pool, x)))
  if (count('outsider') < expected[0] || count('outsider') > expected[1]) fail(`setup-outsiders:${isTeensy}`, `setup: ${count('outsider')} Outsiders, expected ${expected.join('-')} (${evilIds.join(', ')}, ${n} players)`)
  if (count('townsfolk') !== n - count('outsider') - mn - dm || tf + os !== n - mn - dm) fail('setup-townsfolk', 'setup: Townsfolk count does not fill the seats')
  const ids = players.map((s) => s.characterId)
  if (new Set(ids).size !== ids.length) fail('setup-duplicate', `setup: a character appears twice (${ids.join(', ')})`)
  for (const s of players) {
    if (s.characterId === 'drunk') {
      if (BY_ID[s.shownCharacterId ?? '']?.team !== 'townsfolk') fail('setup-drunk-shown', 'setup: the Drunk is not shown a Townsfolk')
      if (ids.includes(s.shownCharacterId)) fail('setup-drunk-in-play', 'setup: the Drunk is shown a character that is in play')
      if (state.bluffs.includes(s.shownCharacterId ?? '')) fail('setup-drunk-bluff', "setup: the Drunk's shown character is also a bluff")
    } else if (s.characterId === 'lunatic') {
      if (teamOf(s.shownCharacterId) !== 'demon') fail('setup-lunatic', 'setup: the Lunatic is not shown a Demon')
    } else if (s.shownCharacterId !== s.characterId) fail('setup-shown', `setup: ${s.characterId} shown as ${s.shownCharacterId}`)
  }
  for (const b of state.bluffs) {
    if (ids.includes(b)) fail('setup-bluff-in-play', 'setup: a bluff is in play')
    if (!['townsfolk', 'outsider'].includes(BY_ID[b]?.team ?? '')) fail('setup-bluff-evil', 'setup: a bluff is not a good character')
    if (['drunk', 'lunatic', 'marionette'].includes(b) && state.scriptCharacterIds.filter((id) => ['townsfolk', 'outsider'].includes(BY_ID[id]?.team ?? '') && !['drunk', 'lunatic', 'marionette'].includes(id) && !ids.includes(id) && id !== players.find((x) => x.characterId === 'drunk')?.shownCharacterId).length >= 3) fail('setup-bluff-unknowing', `setup: ${b} offered as a bluff, but nobody can claim it`)
  }
  if (state.bluffs.length < 3) fail(`setup-few-bluffs:${state.scriptName}`, `setup: only ${state.bluffs.length} bluffs on ${state.scriptName} with ${n} players`)
  if (ids.includes('fortuneteller') && !state.seats.some((s) => s.reminders.some((r) => r.text === 'Red herring'))) fail('setup-red-herring', 'setup: no red herring')
  const herring = state.seats.find((s) => s.reminders.some((r) => r.text === 'Red herring'))
  if (herring && herring.alignment !== 'good') fail('setup-red-herring-evil', 'setup: the red herring is evil')
  for (const s of state.seats) if (!state.messages.some((m) => m.to === s.id) && s.shownCharacterId) fail('deal-no-message', 'deal: a player got no "You are" message')
}

function answer(spec: { choosePlayers: number; chooseCharacters: number; characterIds: string[]; canChooseSelf: boolean; isOptional: boolean }, actorId: string): PromptResponse {
  const pool = state.seats.filter((s) => (spec.canChooseSelf || s.id !== actorId) && (Math.random() < 0.85 ? !s.isDead : true))
  const playerIds = shuffle(pool).slice(0, spec.choosePlayers).map((s) => s.id)
  const characterIds = shuffle(spec.characterIds).slice(0, spec.chooseCharacters)
  return { playerIds: spec.isOptional && Math.random() < 0.15 ? [] : playerIds, characterIds, text: '' }
}

function runNight() {
  stats.nights++
  const sleeper = sample(alive())
  if (sleeper) {
    if (play(sleeper.id, { type: 'request', kind: 'ability', response: { playerIds: [sleeper.id], characterIds: [], text: 'sim' } })) fail('night-ability-request', 'night: a day-ability request was accepted at night')
    const nightNomination = state.nominations.length
    act({ type: 'nominate', nominatorId: sleeper.id, nomineeId: sleeper.id })
    if (state.nominations.length !== nightNomination) fail('night-nomination', 'night: a nomination was accepted at night')
  }
  let steps = nightSteps(state)
  for (const step of steps) {
    for (const s of step.seats) {
      const isSpecial = !BY_ID[step.characterId]
      if (s.isDead && !isSpecial && !WORKS_WHEN_DEAD.includes(step.characterId) && !s.reminders.some((r) => r.text === 'Has ability')) fail(`dead-step:${step.characterId}`, `night: dead ${step.characterId} still has a step`)
    }
    if (step.isSkipped) continue
  }
  for (let i = 0; i < steps.length; i++) {
    act({ type: 'setNightStep', nightStep: i })
    const step = nightSteps(state)[i]
    if (!step || step.isSkipped) continue
    if (step.key !== steps[i].key) fail('steps-shift', `night: step list changed mid-night (${steps[i].key} became ${step.key})`)
    for (const stepSeat of step.seats) {
      const actor = seat(stepSeat.id)
      if (!actor) continue
      let picks: string[] = []
      let chars: string[] = []
      const spec = promptSpecFor(state, step, actor)
      if (spec) {
        if (spec.chooseCharacters > 0 && !spec.characterIds.length) fail(`spec-no-characters:${step.characterId}`, `prompt: ${step.characterId} must choose a character but has none to pick`)
        act({ type: 'createPrompt', prompt: spec })
        stats.prompts++
        const prompt = state.prompts.filter((p) => p.seatId === actor.id && p.status === 'waiting').at(-1)
        if (!prompt) {
          fail('prompt-missing', 'prompt: createPrompt made no waiting prompt')
          continue
        }
        const response = answer(spec, actor.id)
        if (!play(actor.id, { type: 'answerPrompt', promptId: prompt.id, response })) fail('answer-rejected', `prompt: a valid answer to ${step.characterId} was rejected`)
        const answered = state.prompts.find((p) => p.id === prompt.id)
        picks = answered?.response?.playerIds ?? []
        if (answered?.status === 'resolved') stats.autoResolved++
        chars = answered?.response?.characterIds ?? []
        if (!spec.canChooseSelf && picks.includes(actor.id)) fail(`self-pick:${step.characterId}`, `prompt: ${step.characterId} chose themselves though they cannot`)
        if (['courtier', 'professor', 'seamstress', 'assassin'].includes(step.key) && (picks.length || chars.length) && !seat(actor.id)?.reminders.some((r) => r.text === 'No ability')) fail(`once-not-used:${step.key}`, `prompt: ${step.key} used their ability but was not marked No ability`)
        const ch = BY_ID[step.characterId]
        const minion = sample(alive().filter((s) => teamOf(s.characterId) === 'minion'))
        if (step.characterId === 'imp' && picks.includes(actor.id) && minion && !unreliableReason(state, actor) && !actor.isDead) {
          act({ type: 'passDemon', fromId: actor.id, toId: minion.id })
          stats.starPasses++
          steps = nightSteps(state)
          i = steps.findIndex((s) => s.key === 'imp')
          if (steps[i + 1]?.key !== 'newimp' || steps[i + 1].seats[0]?.id !== minion.id) fail('star-pass-step', 'star pass: no New Imp step straight after the Imp')
          if (!seat(actor.id)?.diesAtDawn) fail('star-pass-death', 'star pass: the old Imp is not dying at dawn')
          if (playerView(state, minion.id).me.characterId !== 'imp') fail('star-pass-view', 'star pass: the new Imp does not see the Imp on their phone')
          if (!suggest(state, steps[i + 1], seat(minion.id), []).some((d) => d.to.includes(minion.id))) fail('star-pass-message', 'star pass: no message drafted for the new Imp')
          continue
        }
        if (ch?.effect === 'kill' && answered?.status === 'answered' && picks.length && Math.random() < 0.7) {
          for (const id of picks) if (!seat(id)?.isDead) act({ type: 'setDiesAtDawn', seatId: id, diesAtDawn: true, killerId: step.characterId })
        }
      } else if (BY_ID[step.characterId]?.choose) {
        fail(`no-spec:${step.characterId}`, `prompt: ${step.characterId} chooses but has no wake prompt`)
      }
      if (step.characterId === 'spy' && !unreliableReason(state, actor) && Math.random() < 0.3) act({ type: 'addReminder', seatId: actor.id, text: 'Poisoned', sourceId: 'storyteller' })
      if (step.characterId === 'spy' && unreliableReason(state, seat(actor.id)!) && Math.random() < 0.7) {
        const victim = sample(state.seats)!
        const lie = sample(state.scriptCharacterIds.filter((id) => id !== victim.characterId))!
        act({ type: 'setSpyView', seatId: victim.id, characterId: lie })
        stats.spyLies++
        if (playerView(state, actor.id).grimoire?.find((g) => g.id === victim.id)?.characterId !== lie) fail('spy-lie', 'spy: an edit to the drunk or poisoned Spy\'s Grimoire did not reach them')
        if (Math.random() < 0.5) {
          act({ type: 'soberSpy' })
          if (unreliableReason(state, seat(actor.id)!)?.match(/poison|drunk/i)) fail('spy-sober', 'spy: Sober up left the Spy drunk or poisoned')
        }
      }
      const drafts = suggest(state, step, actor, picks, chars)
      for (const d of drafts) {
        if (d.info) {
          const isReliable = !unreliableReason(state, actor)
          stats.infoChecked++
          const truth = checkInfo(state, step.characterId, actor, d.info)
          const { blocker } = infoCheck(state, step.characterId, actor, d.info)
          if (isReliable && truth === false) fail(`false-suggestion:${step.characterId}`, `info: suggested ${step.characterId} info is false for a reliable player: "${d.body}"`)
          if (isReliable && blocker && !/Finish choosing/.test(blocker)) fail(`blocked-suggestion:${step.characterId}`, `info: suggested ${step.characterId} info is blocked: ${blocker} ("${d.body}")`)
          if (isReliable && truth && d.info.kind === 'yesno' && actor.alignment === 'good' && !state.seats.some((s) => ['recluse', 'spy'].includes(s.characterId ?? ''))) checkFibbin(step.characterId, actor.id, d.info)
          if (/undefined|NaN|\?\?/.test(d.body)) fail(`bad-text:${step.characterId}`, `info: broken text "${d.body}"`)
        }
        if (/undefined|NaN/.test(d.body)) fail(`bad-text:${step.characterId}`, `draft: broken text "${d.body}"`)
        if (d.to.length) {
          act({ type: 'sendMessage', to: d.to, title: d.title, body: d.body })
          if (d.team) {
            checkTeam(step.characterId, seat(d.to[0])!, d)
            act({ type: 'setKnownTeam', seatId: d.to[0], team: d.team })
          }
          for (const to of d.to) {
            const reason = unreliableReason(state, seat(to)!)
            if (reason) stats.falseForUnreliable++
            act({ type: 'record', entry: { seatId: to, characterId: step.characterId, kind: 'info', text: d.body, choice: '', isTrue: !reason, unreliable: reason } })
          }
        }
      }
    }
  }
}

function runDay() {
  stats.days++
  for (const s of shuffle(alive()).slice(0, 2)) {
    const isAccepted = play(s.id, { type: 'request', kind: Math.random() < 0.5 ? 'ability' : 'message', response: { playerIds: shuffle(state.seats).slice(0, 1).map((x) => x.id), characterIds: [], text: 'sim' } })
    if (isAccepted) stats.requests++
    else fail('request-refused', 'day: a living player\'s day request was refused')
  }
  for (const p of state.prompts.filter((x) => x.origin === 'player' && x.status === 'answered')) {
    if (Math.random() < 0.8) act({ type: 'resolvePrompt', promptId: p.id })
  }
  const attempts = 2 + Math.floor(Math.random() * 3)
  for (let i = 0; i < attempts; i++) {
    const { canNominate, canBeNominated } = nominationRules(state)
    const nominator = sample(state.seats)
    const nominee = sample(state.seats)
    if (!nominator || !nominee) continue
    const isWithinRules = canNominate(nominator.id) && canBeNominated(nominee.id)
    if (!isWithinRules && Math.random() < 0.7) continue
    const before = state.nominations.length
    act({ type: 'nominate', nominatorId: nominator.id, nomineeId: nominee.id })
    if (state.nominations.length !== before + 1) {
      fail('nomination-refused', `day: a nomination was refused (within the rules: ${isWithinRules})`)
      continue
    }
    act({ type: 'nominate', nominatorId: nominator.id, nomineeId: nominee.id })
    if (state.nominations.length !== before + 1) fail('nomination-overlap', 'day: a nomination started while another vote was open')
    stats.nominations++
    if (!isWithinRules) stats.ruleBreakingNominations++
    const n = state.nominations.at(-1)!
    for (const voter of state.seats) {
      if (Math.random() < 0.55) act({ type: 'setVote', nominationId: n.id, seatId: voter.id, isRaised: true, clockIndex: 0 })
    }
    const ghostBefore = state.seats.filter((s) => s.isDead && s.hasGhostVote).map((s) => s.id)
    act({ type: 'closeVote', nominationId: n.id })
    const closed = state.nominations.find((x) => x.id === n.id)!
    const weight = (s: Seat) => (s.reminders.some((r) => r.text === 'Negative vote') ? -1 : s.reminders.some((r) => r.text === '3 votes') ? 3 : 1)
    const expected = state.seats.filter((s) => closed.votes[s.id]).reduce((sum, s) => sum + weight(s), 0)
    if (closed.total !== expected) fail('vote-total', `day: vote total ${closed.total} is not the ${expected} raised`)
    for (const id of ghostBefore) if (closed.votes[id] && seat(id)?.hasGhostVote) fail('ghost-vote', 'day: ghost vote not spent after voting')
  }
  const notTraveller = sample(alive().filter((s) => teamOf(s.characterId) !== 'traveller'))
  if (notTraveller) {
    const before = state.nominations.length
    act({ type: 'nominate', nominatorId: notTraveller.id, nomineeId: notTraveller.id, isExile: true })
    if (state.nominations.length !== before) fail('exile-non-traveller', 'day: an exile was called on a non-Traveller')
  }
  const traveller = sample(alive().filter((s) => teamOf(s.characterId) === 'traveller'))
  if (traveller && Math.random() < 0.5) {
    const caller = sample(state.seats)!
    const nominatedBefore = nominationRules(state).canNominate(caller.id)
    act({ type: 'nominate', nominatorId: caller.id, nomineeId: traveller.id, isExile: true })
    const n = state.nominations.at(-1)
    if (!n?.isExile || n.nomineeId !== traveller.id) fail('exile-refused', 'day: an exile call on a living Traveller was refused')
    else {
      stats.exiles++
      if (nominationRules(state).canNominate(caller.id) !== nominatedBefore) fail('exile-uses-nomination', 'day: calling for an exile used up a nomination')
      for (const voter of state.seats) if (Math.random() < 0.6) act({ type: 'setVote', nominationId: n.id, seatId: voter.id, isRaised: true, clockIndex: 0 })
      const ghosts = state.seats.filter((s) => s.isDead && s.hasGhostVote).map((s) => s.id)
      act({ type: 'closeVote', nominationId: n.id })
      const closed = state.nominations.find((x) => x.id === n.id)!
      const raised = Object.values(closed.votes).filter(Boolean).length
      if (closed.total !== raised) fail('exile-total', `day: exile total ${closed.total} is not the ${raised} raised hands`)
      for (const id of ghosts) if (!seat(id)?.hasGhostVote) fail('exile-ghost', 'day: an exile vote used up a ghost vote')
      const after = seat(traveller.id)!
      const shouldGo = raised >= exileThreshold(state.seats)
      if (shouldGo !== (after.isDead && after.deathCause === 'exiled')) fail('exile-result', `day: exile with ${raised} of ${exileThreshold(state.seats)} votes ${after.isDead ? 'killed' : 'spared'} the Traveller`)
      if (shouldGo) stats.exiled++
    }
  }
  const block = onTheBlock(state)
  if (block && block.total < voteThreshold(state.seats)) fail('block-threshold', 'day: on the block below threshold')
  const before = alive().length
  act({ type: 'startNight' })
  if (state.phase !== 'day') fail('night-without-execution', 'day: night started with no execution decision')
  const target = block ? seat(block.seatId) : null
  act({ type: 'execute', seatId: target?.id ?? null })
  if (target && !target.isDead && !target.reminders.some((r) => r.text === 'Survives execution') && alive().length !== before - 1) fail('execute', 'day: execution did not kill')
  if (target) {
    const after = seat(target.id)
    if (after?.isDead && after.deathCause !== 'executed' && !target.isDead) fail('death-cause', 'day: executed player not marked executed')
    if (onTheBlock(state)?.seatId === target.id) fail('executed-on-block', 'day: an executed player is still on the block')
  }
  const late = sample(alive())
  if (late && Math.random() < 0.05) {
    const count = state.nominations.length
    act({ type: 'nominate', nominatorId: late.id, nomineeId: late.id })
    if (state.nominations.length !== count + 1) fail('late-nomination', 'day: a nomination after the execution was refused')
    act({ type: 'closeVote', nominationId: state.nominations.at(-1)!.id })
    act({ type: 'execute', seatId: late.id })
    if (!playerView({ ...state, phase: 'ended' }, late.id).endReveal?.summary.some((l) => l.startsWith(`Day ${state.dayNumber}:`) && l.split('was executed.').length - 1 === state.executions.filter((e) => e.day === state.dayNumber && e.seatId).length)) fail('late-execution-summary', 'day: the summary does not list every execution')
    stats.lateExecutions++
  }
  act({ type: 'startNight' })
}

function changeCharacters() {
  const demon = state.seats.find((s) => teamOf(s.characterId) === 'demon')
  const scarlet = state.seats.find((s) => s.characterId === 'scarletwoman' && !s.isDead)
  if (demon?.isDead && scarlet && alive().length >= 5) {
    act({ type: 'setCharacter', seatId: scarlet.id, characterId: demon.characterId!, shownCharacterId: demon.characterId!, alignment: 'evil', shownAlignment: 'evil', shouldNotify: true })
    const after = seat(scarlet.id)
    if (after?.characterId !== demon.characterId) fail('scarlet-woman', 'change: Scarlet Woman did not become the Demon')
    const view = playerView(state, scarlet.id)
    if (state.phase === 'night' && view.me.characterId !== demon.characterId) fail('scarlet-view', 'change: new Demon does not see their new character at night')
  }
  const freeTraveller = sample(TRAVELLERS.filter((id) => !state.seats.some((s) => s.characterId === id)))
  if (Math.random() < 0.08 && freeTraveller) {
    const count = state.seats.length
    act({ type: 'addTraveller', name: `Late ${count}`, characterId: freeTraveller, alignment: Math.random() < 0.5 ? 'good' : 'evil', afterSeatId: sample(state.seats)?.id ?? null })
    stats.travellers++
    const added = state.seats.find((s) => s.name === `Late ${count}`)
    if (state.seats.length !== count + 1 || !added || added.characterId !== freeTraveller) fail('add-traveller', 'change: a Traveller could not join mid-game')
    else if (!state.messages.some((m) => m.to === added.id)) fail('traveller-no-message', 'change: a late Traveller was not told their character')
  }
  if (Math.random() < 0.1) {
    const target = sample(alive().filter((s) => teamOf(s.characterId) !== 'traveller'))
    const pool = state.scriptCharacterIds.filter((id) => ['townsfolk', 'outsider'].includes(BY_ID[id]?.team ?? ''))
    const id = sample(pool)
    if (target && id) {
      act({ type: 'setCharacter', seatId: target.id, characterId: id, shownCharacterId: id === 'drunk' ? sample(pool.filter((x) => BY_ID[x].team === 'townsfolk')) ?? id : id, alignment: target.alignment, shownAlignment: target.shownAlignment, shouldNotify: true })
      const steps = nightSteps(state)
      for (const step of steps) for (const s of step.seats) if (!seat(s.id)) fail('steps-stale-seat', 'change: a night step points at a missing seat')
    }
  }
}

function isOver() {
  const demon = state.seats.find((s) => teamOf(s.characterId) === 'demon' && !s.isDead)
  return !demon || alive().filter((s) => teamOf(s.characterId) !== 'traveller').length <= 2
}

function checkGameOver() {
  let check: ReturnType<typeof gameOverCheck> = null
  try {
    check = gameOverCheck(state)
  } catch (e) {
    fail('throw:gameOverCheck', `gameOverCheck threw: ${(e as Error).message}`)
    return null
  }
  if (state.phase !== 'day' && state.phase !== 'night') return check
  const hasDemon = state.seats.some((s) => teamOf(s.characterId) === 'demon' && !s.isDead)
  if (isOver() && !check) fail('game-over-missed', `game over: not detected (living Demon: ${hasDemon}, alive: ${alive().length})`)
  if (check && /No Demon is alive/.test(check.reason) && hasDemon) fail('game-over-false-demon', 'game over: says no Demon is alive, but one is')
  if (check && !hasDemon && check.winner !== 'good' && !/Saint|twin/.test(check.reason)) fail('game-over-winner', `game over: no Demon alive but suggests ${check.winner} (${check.reason})`)
  if (check && /Only \d player/.test(check.reason) && (!hasDemon || check.winner !== 'evil')) fail('game-over-two', 'game over: two-alive rule misapplied')
  return check
}

function runGame(script: (typeof SCRIPTS)[number], n: number, seed: number) {
  rng = seeded(seed)
  current = { config: `${script.id} ${n}p`, seed, at: 'setup' }
  state = newGame('SIMX')
  act({ type: 'setScript', scriptName: script.name, characterIds: script.characterIds, isTeensy: !!script.isTeensy })
  const travellers = Math.random() < 0.5 ? 0 : 1 + Math.floor(Math.random() * 2)
  stats.travellers += travellers
  act({ type: 'addSeat', name: NAMES.slice(0, n + travellers).join(', ') })
  if (state.seats.length !== n + travellers) fail('add-seats', `setup: added ${state.seats.length} seats, expected ${n + travellers}`)
  const travellerPool = shuffle(TRAVELLERS)
  for (const s of state.seats.slice(n)) {
    const id = travellerPool.pop()!
    act({ type: 'setCharacter', seatId: s.id, characterId: id, shownCharacterId: id, alignment: Math.random() < 0.5 ? 'good' : 'evil', shownAlignment: 'good', shouldNotify: false })
  }
  if (Math.random() < 0.3) act({ type: 'setFabled', fabledIds: shuffle(FABLED).slice(0, 1) })
  const setup = generateSetup(state)
  if (setup.problems.length) fail(`setup-problems:${script.id}:${n}`, `setup: ${setup.problems.join(' ')}`)
  act({ type: 'applySetup', assignments: setup.assignments, bluffs: setup.bluffs })
  act({ type: 'deal' })
  checkSetup(n, !!script.isTeensy)
  for (let round = 1; round <= 8 && !isOver(); round++) {
    current.at = `night ${state.nightNumber}`
    runNight()
    act({ type: 'startDay' })
    if (state.phase !== 'day') fail('start-day', 'startDay did not start the day')
    changeCharacters()
    checkGameOver()
    if (isOver()) break
    current.at = `day ${state.dayNumber}`
    runDay()
    checkGameOver()
    if (state.phase !== 'night' && !isOver()) fail('start-night', `night did not start after an execution decision (phase ${state.phase})`)
  }
  stats.deaths += state.seats.filter((x) => x.isDead).length
  stats.executions += state.executions.filter((e) => e.seatId).length
  const check = checkGameOver()
  if (isOver()) stats.over++
  if (check) stats.suggestedOver++
  act({ type: 'endGame', winner: check?.winner ?? (Math.random() < 0.5 ? 'good' : 'evil') })
  if (gameOverCheck(state)) fail('game-over-after-end', 'game over: still suggested after the game ended')
  for (const s of state.seats) if (!playerView(state, s.id).seats.every((x) => x.revealedCharacterId === seat(x.id)?.characterId)) fail('end-reveal', 'end: Grimoire not revealed to players')
  checkPlayAgain()
}

function checkPlayAgain() {
  const before = state
  const next = reduce(before, { type: 'playAgain' })
  const identity = (s: GameState) => JSON.stringify([s.code, s.stToken, s.scriptName, s.scriptCharacterIds, s.seats.map((x) => [x.id, x.name, x.token, x.claimToken, x.hasDevice])])
  if (identity(next) !== identity(before)) fail('play-again-identity', 'play again: a seat, phone session or script was not kept')
  const fresh = newGame(before.code)
  const played = { seats: next.seats, stToken: next.stToken, createdAt: next.createdAt, scriptName: next.scriptName, scriptCharacterIds: next.scriptCharacterIds, isTeensy: next.isTeensy }
  if (JSON.stringify({ ...next, ...played }) !== JSON.stringify({ ...fresh, ...played })) fail('play-again-leftovers', 'play again: something from the last game was kept')
  if (next.seats.some((x) => x.characterId || x.shownCharacterId || x.isDead || x.deathCause || !x.hasGhostVote || x.reminders.length || x.alignment !== 'good')) fail('play-again-seats', 'play again: a seat kept its character, status or alignment')
  if (reduce(next, { type: 'playAgain' }) !== next) fail('play-again-live', 'play again: accepted before the game ended')
  const changed = reduce(reduce(next, { type: 'removeSeat', seatId: next.seats[0].id }), { type: 'addSeat', name: 'Newcomer' })
  if (changed.seats.length !== next.seats.length || changed.seats.at(-1)?.hasDevice) fail('play-again-setup', 'play again: players cannot be added and removed')
  stats.playAgains++
}

const runs = Number(process.argv[2] ?? 30)
const only = process.argv[3]
let games = 0
for (const script of SCRIPTS.filter((s) => !only || s.id === only)) {
  const sizes = script.isTeensy ? [5, 6] : [5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15]
  for (const n of sizes) {
    for (let r = 0; r < runs; r++) {
      runGame(script, n, n * 1000 + r + script.id.length * 100000)
      games++
    }
  }
}
console.log(`${games} games simulated, ${failures.size} distinct problems`)
console.log(JSON.stringify(stats))
for (const f of [...failures.values()].sort((a, b) => b.count - a.count)) {
  console.log(`\n[${f.count}x] ${f.message}\n   first: ${f.config}, seed ${f.seed}, ${f.at}`)
}
process.exit(failures.size ? 1 : 0)
