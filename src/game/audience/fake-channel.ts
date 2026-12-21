import { vi } from 'vitest'

type Status = 'SUBSCRIBED' | 'CHANNEL_ERROR' | 'TIMED_OUT' | 'CLOSED'
type Message = { type: 'broadcast'; event: string; payload: unknown }
type PresenceHandler = { event: string; callback: () => void }

export class FakeChannel {
  name: string
  config: unknown
  removed = false
  broadcastHandlers: { event: string; callback: (message: Message) => void }[] = []
  presenceHandlers: PresenceHandler[] = []
  statusCallback: ((status: Status) => void) | null = null
  presence: Record<string, unknown[]> = {}
  sent: { event: string; payload: unknown }[] = []
  tracked: unknown[] = []

  constructor(name: string, config: unknown) {
    this.name = name
    this.config = config
  }

  on = vi.fn((type: string, filter: { event: string }, callback: (message: Message) => void) => {
    if (type === 'broadcast') this.broadcastHandlers.push({ event: filter.event, callback })
    if (type === 'presence') {
      this.presenceHandlers.push({ event: filter.event, callback: callback as unknown as () => void })
    }
    return this
  })

  subscribe = vi.fn((callback?: (status: Status) => void) => {
    this.statusCallback = callback ?? null
    return this
  })

  send = vi.fn(async (message: { type: string; event: string; payload: unknown }) => {
    this.sent.push({ event: message.event, payload: message.payload })
    return 'ok'
  })

  track = vi.fn(async (payload: unknown) => {
    this.tracked.push(payload)
    return 'ok'
  })

  untrack = vi.fn(async () => 'ok')

  presenceState = () => this.presence

  status(status: Status) {
    this.statusCallback?.(status)
  }

  receive(event: string, payload: unknown) {
    for (const handler of this.broadcastHandlers) {
      if (handler.event === event) handler.callback({ type: 'broadcast', event, payload })
    }
  }

  setPresence(state: Record<string, unknown[]>) {
    this.presence = state
    for (const handler of this.presenceHandlers) {
      if (handler.event === 'sync') handler.callback()
    }
  }
}

export const realtime = {
  channels: [] as FakeChannel[],
  channel: vi.fn((name: string, options?: { config?: unknown }) => {
    const channel = new FakeChannel(name, options?.config)
    realtime.channels.push(channel)
    return channel
  }),
  removeChannel: vi.fn(async (channel: FakeChannel) => {
    channel.removed = true
    return 'ok'
  }),
  reset() {
    realtime.channels = []
    realtime.channel.mockClear()
    realtime.removeChannel.mockClear()
  },
  named(name: string) {
    return realtime.channels.filter((channel) => channel.name === name && !channel.removed).at(-1)
  },
}
