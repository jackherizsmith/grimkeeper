import { DurableObject } from 'cloudflare:workers'
import { handleAuth, readSession, type AuthEnv } from './auth'
import { newGame, newToken, playerView, reduce, reducePlayer, rejectionReason, type Action, type PlayerAction, type GameState, type View } from '../shared/game'

interface Env extends AuthEnv {
  GAME: DurableObjectNamespace<Game>
  ACCOUNT: DurableObjectNamespace<Account>
  ASSETS: Fetcher
}

interface OwnedGame {
  code: string
  stToken: string
  createdAt: number
}

export class Account extends DurableObject<Env> {
  async list() {
    return (await this.ctx.storage.get<OwnedGame[]>('games')) ?? []
  }

  async add(game: OwnedGame) {
    const games = await this.list()
    if (!games.some((g) => g.code === game.code)) await this.ctx.storage.put('games', [game, ...games])
  }

  async reserveCreation() {
    const hourAgo = Date.now() - 3600000
    const recent = ((await this.ctx.storage.get<number[]>('createdTimes')) ?? []).filter((t) => t > hourAgo)
    if (recent.length >= GAMES_PER_HOUR) return Math.ceil((recent[0] + 3600000 - Date.now()) / 60000)
    await this.ctx.storage.put('createdTimes', [...recent, Date.now()])
    return 0
  }

  async remove(code: string) {
    await this.ctx.storage.put('games', (await this.list()).filter((g) => g.code !== code))
  }
}

type Attachment = { role: 'st' } | { role: 'player'; seatId: string; token: string }

const GAMES_PER_HOUR = 10
const CODE_LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ'
const json = (data: unknown, status = 200) => new Response(JSON.stringify(data), { status, headers: { 'content-type': 'application/json' } })

export class Game extends DurableObject<Env> {
  private state: GameState | null = null

  private async load() {
    this.state ??= (await this.ctx.storage.get<GameState>('state')) ?? null
    return this.state
  }

  private async save(state: GameState) {
    this.state = state
    await this.ctx.storage.put('state', state)
  }

  async fetch(request: Request) {
    const url = new URL(request.url)
    const action = url.pathname.split('/').pop()

    if (action === 'summary') {
      const state = await this.load()
      return state ? json({ phase: state.phase, scriptName: state.scriptName, seats: state.seats.length, dayNumber: state.dayNumber, nightNumber: state.nightNumber }) : json({ error: 'gone' }, 404)
    }

    if (action === 'verify') {
      const state = await this.load()
      const { stToken } = (await request.json()) as { stToken?: string }
      return state && stToken === state.stToken ? json({ ok: true, createdAt: state.createdAt }) : json({ error: 'forbidden' }, 403)
    }

    if (action === 'init') {
      const code = url.searchParams.get('code') ?? ''
      if (await this.load()) return json({ error: 'exists' }, 409)
      const state = newGame(code)
      await this.save(state)
      return json({ code, stToken: state.stToken })
    }

    const state = await this.load()
    if (!state) return json({ error: 'No game with that code' }, 404)

    if (action === 'join') {
      const { claimToken } = (await request.json()) as { claimToken?: string }
      const seat = claimToken ? state.seats.find((s) => s.claimToken && s.claimToken === claimToken) : null
      if (!seat) return json({ error: 'This seat code has already been used or replaced. Ask the Storyteller to show you a new one.' }, 403)
      seat.token = newToken()
      seat.claimToken = null
      seat.hasDevice = true
      await this.save(state)
      this.broadcast()
      return json({ token: seat.token, seatId: seat.id })
    }

    if (action === 'ws') {
      if (request.headers.get('Upgrade') !== 'websocket') return json({ error: 'Expected websocket' }, 426)
      const token = url.searchParams.get('token')
      let attachment: Attachment
      if (token === state.stToken) attachment = { role: 'st' }
      else {
        const seat = state.seats.find((s) => s.token === token)
        if (!seat) return json({ error: 'Seat not found' }, 403)
        attachment = { role: 'player', seatId: seat.id, token: seat.token }
      }
      const pair = new WebSocketPair()
      this.ctx.acceptWebSocket(pair[1], [attachment.role === 'st' ? 'st' : `p:${attachment.seatId}`])
      pair[1].serializeAttachment(attachment)
      pair[1].send(JSON.stringify({ type: 'view', view: this.viewFor(state, attachment) }))
      this.broadcast()
      return new Response(null, { status: 101, webSocket: pair[0] })
    }

    return json({ error: 'Not found' }, 404)
  }

  async webSocketMessage(ws: WebSocket, raw: string | ArrayBuffer) {
    const attachment = ws.deserializeAttachment() as Attachment
    const message = JSON.parse(typeof raw === 'string' ? raw : new TextDecoder().decode(raw)) as { type: string; action?: Action; playerAction?: PlayerAction }
    if (message.type === 'ping') return ws.send(JSON.stringify({ type: 'pong' }))
    const state = await this.load()
    if (!state) return
    if (message.type === 'action' && attachment.role === 'st' && message.action) {
      await this.save(reduce(state, message.action))
      return this.broadcast()
    }
    if (message.type === 'playerAction' && attachment.role === 'player' && message.playerAction) {
      const seat = state.seats.find((s) => s.id === attachment.seatId)
      if (!seat || seat.token !== attachment.token) return
      const next = reducePlayer(state, attachment.seatId, message.playerAction)
      if (!next) return ws.send(JSON.stringify({ type: 'rejected', message: rejectionReason(state, attachment.seatId, message.playerAction) }))
      await this.save(next)
      this.broadcast()
    }
  }

  async webSocketClose() {
    this.broadcast()
  }

  private connectedSeatIds() {
    return this.ctx
      .getWebSockets()
      .map((ws) => ws.deserializeAttachment() as Attachment)
      .flatMap((a) => (a.role === 'player' ? [a.seatId] : []))
  }

  private viewFor(state: GameState, attachment: Attachment): View {
    return attachment.role === 'st' ? { role: 'st', state, connectedSeatIds: this.connectedSeatIds() } : playerView(state, attachment.seatId)
  }

  private broadcast() {
    const state = this.state
    if (!state) return
    for (const ws of this.ctx.getWebSockets()) {
      const attachment = ws.deserializeAttachment() as Attachment
      try {
        if (attachment.role === 'player' && !state.seats.some((s) => s.id === attachment.seatId && s.token === attachment.token)) {
          ws.send(JSON.stringify({ type: 'kicked' }))
          ws.close(4001, 'Seat reset')
          continue
        }
        ws.send(JSON.stringify({ type: 'view', view: this.viewFor(state, attachment) }))
      } catch {
        ws.close()
      }
    }
  }
}

export default {
  async fetch(request: Request, env: Env) {
    const url = new URL(request.url)
    const parts = url.pathname.split('/').filter(Boolean)

    if (parts[0] === 'auth' && parts[1]) return handleAuth(request, env, parts[1])
    if (parts[0] !== 'api') return env.ASSETS.fetch(request)

    const gameStub = (code: string) => env.GAME.get(env.GAME.idFromName(code))
    const session = await readSession(request, env)
    const account = session && env.ACCOUNT.get(env.ACCOUNT.idFromName(session.sub))

    if (parts[1] === 'me') {
      if (!session || !account) return json({ user: null, games: [] })
      const owned = await account.list()
      const games = await Promise.all(owned.map(async (g) => {
        const response = await gameStub(g.code).fetch('https://game/summary')
        return response.ok ? { code: g.code, createdAt: g.createdAt, ...((await response.json()) as object) } : null
      }))
      return json({ user: { email: session.email, name: session.name }, games: games.filter(Boolean) })
    }

    if (parts[1] === 'games' && parts.length === 2 && request.method === 'POST') {
      if (!account) return json({ error: 'Sign in to start a game.' }, 401)
      const waitMinutes = await account.reserveCreation()
      if (waitMinutes) return json({ error: `You've started ${GAMES_PER_HOUR} games in the last hour. You can start another in ${waitMinutes} minute${waitMinutes === 1 ? '' : 's'}.` }, 429)
      for (let attempt = 0; attempt < 5; attempt++) {
        const code = Array.from(crypto.getRandomValues(new Uint8Array(4)), (b) => CODE_LETTERS[b % CODE_LETTERS.length]).join('')
        const response = await gameStub(code).fetch(`https://game/init?code=${code}`)
        if (response.status === 409) continue
        const created = (await response.json()) as { code: string; stToken: string }
        await account.add({ code: created.code, stToken: created.stToken, createdAt: Date.now() })
        return json(created)
      }
      return json({ error: 'Could not allocate a game code' }, 500)
    }

    if (parts[1] === 'games' && parts[2] && ['st-token', 'claim', 'forget'].includes(parts[3] ?? '')) {
      const code = parts[2].toUpperCase()
      if (!account) return json({ error: 'Sign in first.' }, 401)
      if (parts[3] === 'st-token') {
        const game = (await account.list()).find((g) => g.code === code)
        return game ? json({ stToken: game.stToken }) : json({ error: 'This game belongs to another Storyteller.' }, 403)
      }
      if (request.method !== 'POST') return json({ error: 'Not found' }, 404)
      if (parts[3] === 'forget') {
        await account.remove(code)
        return json({ ok: true })
      }
      const { stToken } = (await request.json()) as { stToken?: string }
      const response = await gameStub(code).fetch('https://game/verify', { method: 'POST', body: JSON.stringify({ stToken }) })
      if (!response.ok || !stToken) return json({ error: 'forbidden' }, 403)
      const { createdAt } = (await response.json()) as { createdAt: number }
      await account.add({ code, stToken, createdAt })
      return json({ ok: true })
    }

    if (parts[1] === 'games' && parts[2] && ['join', 'ws'].includes(parts[3] ?? '')) {
      const code = parts[2].toUpperCase()
      const stub = gameStub(code)
      return stub.fetch(new Request(`https://game/${parts[3]}${url.search}`, request))
    }

    return json({ error: 'Not found' }, 404)
  },
}
