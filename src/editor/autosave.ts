import {
  createContext,
  createElement,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from 'react'

export type SaveState = 'saved' | 'saving' | 'failed'

export const TYPING_SAVE_DELAY_MS = 2000

type Equals<T> = (a: T, b: T) => boolean

type Entry = {
  key: string
  latest: unknown
  saved: unknown
  inFlight: unknown
  status: 'waiting' | 'saving' | 'failed'
  save: (value: never) => Promise<void>
  equals: Equals<never>
  delayMs: number
  timer: ReturnType<typeof setTimeout> | undefined
  running: Promise<void> | null
  discarded: boolean
}

export type Write<T> = {
  baseline: T
  save: (value: T) => Promise<void>
  equals: Equals<T>
  delayMs: number
}

export function sameValue<T>(a: T, b: T): boolean {
  if (Object.is(a, b)) return true
  if (typeof a !== 'object' || typeof b !== 'object' || a === null || b === null) return false
  const left = a as Record<string, unknown>
  const right = b as Record<string, unknown>
  const keys = Object.keys(left)
  return (
    keys.length === Object.keys(right).length &&
    keys.every((key) => Object.is(left[key], right[key]))
  )
}

function same(entry: Entry): boolean {
  return (entry.equals as Equals<unknown>)(entry.latest, entry.saved)
}

function createStore() {
  const entries = new Map<string, Entry>()
  const listeners = new Set<() => void>()
  const discardListeners = new Map<string, Set<() => void>>()
  let state: SaveState = 'saved'
  let sending = false

  function compute(): SaveState {
    let result: SaveState = 'saved'
    for (const entry of entries.values()) {
      if (entry.status === 'failed') return 'failed'
      result = 'saving'
    }
    return result
  }

  function computeSending(): boolean {
    for (const entry of entries.values()) {
      if (entry.status === 'saving') return true
    }
    return false
  }

  function update() {
    const next = compute()
    const nextSending = computeSending()
    if (next === state && nextSending === sending) return
    state = next
    sending = nextSending
    for (const listener of [...listeners]) listener()
  }

  function clearTimer(entry: Entry) {
    if (entry.timer === undefined) return
    clearTimeout(entry.timer)
    entry.timer = undefined
  }

  function remove(entry: Entry) {
    clearTimer(entry)
    if (entries.get(entry.key) === entry) entries.delete(entry.key)
    update()
  }

  async function run(entry: Entry) {
    try {
      while (!entry.discarded && !same(entry)) {
        const value = entry.latest
        entry.inFlight = value
        entry.status = 'saving'
        update()
        try {
          await (entry.save as (value: unknown) => Promise<void>)(value)
        } catch {
          if (!entry.discarded) {
            entry.status = 'failed'
            update()
          }
          return
        }
        entry.saved = value
      }
      if (!entry.discarded) remove(entry)
    } finally {
      entry.running = null
    }
  }

  function drain(entry: Entry): Promise<void> {
    clearTimer(entry)
    if (entry.running) return entry.running
    if (entry.discarded) return Promise.resolve()
    if (same(entry)) {
      remove(entry)
      return Promise.resolve()
    }
    entry.running = run(entry)
    return entry.running
  }

  return {
    subscribe(listener: () => void) {
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
      }
    },
    getState: () => state,
    getSending: () => sending,
    hasUnsaved: () => compute() !== 'saved',
    read<T>(key: string): { value: T } | null {
      const entry = entries.get(key)
      return entry ? { value: entry.latest as T } : null
    },
    write<T>(key: string, value: T, options: Write<T>) {
      let entry = entries.get(key)
      if (!entry) {
        if (options.equals(value, options.baseline)) return
        entry = {
          key,
          latest: value,
          saved: options.baseline,
          inFlight: options.baseline,
          status: 'waiting',
          save: options.save as Entry['save'],
          equals: options.equals as Entry['equals'],
          delayMs: options.delayMs,
          timer: undefined,
          running: null,
          discarded: false,
        }
        entries.set(key, entry)
      }
      const current = entry
      current.latest = value
      current.save = options.save as Entry['save']
      current.equals = options.equals as Entry['equals']
      current.delayMs = options.delayMs
      clearTimer(current)
      if (same(current)) {
        if (!current.running) remove(current)
        return
      }
      if (current.status === 'failed') current.status = 'waiting'
      if (Number.isFinite(current.delayMs)) {
        current.timer = setTimeout(() => {
          current.timer = undefined
          void drain(current)
        }, current.delayMs)
      }
      update()
    },
    revert<T>(key: string): { value: T } | null {
      const entry = entries.get(key)
      if (!entry) return null
      entry.latest = entry.running ? entry.inFlight : entry.saved
      clearTimer(entry)
      if (!entry.running) remove(entry)
      return { value: entry.latest as T }
    },
    flush(key: string): Promise<void> {
      const entry = entries.get(key)
      return entry ? drain(entry) : Promise.resolve()
    },
    release(key: string) {
      const entry = entries.get(key)
      if (entry && entry.status === 'waiting') void drain(entry)
    },
    async discard(prefix: string) {
      const running: Promise<void>[] = []
      const keys: string[] = []
      for (const entry of [...entries.values()]) {
        if (!entry.key.startsWith(prefix)) continue
        entry.discarded = true
        clearTimer(entry)
        entries.delete(entry.key)
        keys.push(entry.key)
        if (entry.running) running.push(entry.running)
      }
      update()
      for (const key of keys) {
        for (const listener of [...(discardListeners.get(key) ?? [])]) listener()
      }
      await Promise.all(running)
    },
    onDiscard(key: string, listener: () => void) {
      const set = discardListeners.get(key) ?? new Set()
      set.add(listener)
      discardListeners.set(key, set)
      return () => {
        set.delete(listener)
      }
    },
    retry() {
      for (const entry of [...entries.values()]) {
        if (entry.status === 'failed') void drain(entry)
      }
    },
    async flushAll() {
      await Promise.all([...entries.values()].map(drain))
    },
  }
}

type Store = ReturnType<typeof createStore>

const StoreContext = createContext<Store | null>(null)

function useStore(): Store {
  const provided = useContext(StoreContext)
  const [own] = useState(() => (provided ? null : createStore()))
  return provided ?? own ?? createStore()
}

export function SaveTrackerProvider({ children }: { children: ReactNode }) {
  const [store] = useState(createStore)

  useEffect(() => {
    function onBeforeUnload(event: BeforeUnloadEvent) {
      if (!store.hasUnsaved()) return
      event.preventDefault()
      event.returnValue = ''
    }
    window.addEventListener('beforeunload', onBeforeUnload)
    return () => window.removeEventListener('beforeunload', onBeforeUnload)
  }, [store])

  return createElement(StoreContext.Provider, { value: store }, children)
}

export function useSaveTracker(): {
  state: SaveState
  sending: boolean
  retry: () => void
  flushAll: () => Promise<void>
  discard: (prefix: string) => Promise<void>
  getState: () => SaveState
  track: <T>(key: string, value: T, options: Write<T>) => void
} {
  const store = useStore()
  const state = useSyncExternalStore(store.subscribe, store.getState, store.getState)
  const sending = useSyncExternalStore(store.subscribe, store.getSending, store.getSending)
  return useMemo(
    () => ({
      state,
      sending,
      retry: () => store.retry(),
      flushAll: () => store.flushAll(),
      discard: (prefix: string) => store.discard(prefix),
      getState: () => store.getState(),
      track: <T>(key: string, value: T, options: Write<T>) => store.write(key, value, options),
    }),
    [state, sending, store],
  )
}

export function useAutosavedValue<T>(
  key: string,
  cached: T,
  save: (value: T) => Promise<void>,
  options?: { delayMs?: number; equals?: Equals<T> },
): {
  value: T
  setValue: (value: T) => void
  flush: () => Promise<void>
  revert: () => T
} {
  const store = useStore()
  const delayMs = options?.delayMs ?? TYPING_SAVE_DELAY_MS
  const equals = options?.equals ?? sameValue
  const [value, setValueState] = useState<T>(() => store.read<T>(key)?.value ?? cached)
  const [known, setKnown] = useState(cached)
  const cachedRef = useRef(cached)

  if (!equals(known, cached)) {
    setKnown(cached)
    if (!store.read(key)) setValueState(cached)
  }

  useEffect(() => {
    cachedRef.current = cached
  })

  useEffect(
    () => store.onDiscard(key, () => setValueState(cachedRef.current)),
    [store, key],
  )

  useEffect(() => () => store.release(key), [store, key])

  return {
    value,
    setValue: (next: T) => {
      setValueState(next)
      store.write(key, next, { baseline: cached, save, equals, delayMs })
    },
    flush: () => store.flush(key),
    revert: () => {
      const back = store.revert<T>(key)?.value ?? cached
      setValueState(back)
      return back
    },
  }
}
