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

type Status = 'saved' | 'dirty' | 'saving' | 'failed'
export type SaveState = 'saved' | 'saving' | 'failed'

type Entry = {
  status: Status
  drain: () => Promise<void>
}

function createStore() {
  const entries = new Set<Entry>()
  const listeners = new Set<() => void>()
  let state: SaveState = 'saved'

  function compute(): SaveState {
    let result: SaveState = 'saved'
    for (const entry of entries) {
      if (entry.status === 'failed') return 'failed'
      if (entry.status !== 'saved') result = 'saving'
    }
    return result
  }

  return {
    subscribe(listener: () => void) {
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
      }
    },
    getState: () => state,
    hasUnsaved: () => compute() !== 'saved',
    add(entry: Entry) {
      entries.add(entry)
    },
    remove(entry: Entry) {
      entries.delete(entry)
      this.update()
    },
    update() {
      const next = compute()
      if (next === state) return
      state = next
      for (const listener of [...listeners]) listener()
    },
    retry() {
      for (const entry of [...entries]) {
        if (entry.status === 'failed') void entry.drain()
      }
    },
    async flushAll() {
      await Promise.all([...entries].map((entry) => entry.drain()))
    },
  }
}

type Store = ReturnType<typeof createStore>

const fallbackStore = createStore()
const StoreContext = createContext<Store>(fallbackStore)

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
  retry: () => void
  flushAll: () => Promise<void>
  getState: () => SaveState
} {
  const store = useContext(StoreContext)
  const state = useSyncExternalStore(store.subscribe, store.getState, store.getState)
  return useMemo(
    () => ({
      state,
      retry: () => store.retry(),
      flushAll: () => store.flushAll(),
      getState: () => store.getState(),
    }),
    [state, store],
  )
}

type Config<T> = { save: (value: T) => Promise<void>; delayMs: number }

class Controller<T> implements Entry {
  status: Status = 'saved'
  latest: T
  saved: T
  private store: Store
  private config: { current: Config<T> }
  private timer: ReturnType<typeof setTimeout> | undefined
  private running: Promise<void> | null = null
  private attached = false

  constructor(store: Store, value: T, config: { current: Config<T> }) {
    this.store = store
    this.latest = value
    this.saved = value
    this.config = config
  }

  private setStatus(status: Status) {
    this.status = status
    this.store.update()
  }

  private clearTimer() {
    if (this.timer === undefined) return
    clearTimeout(this.timer)
    this.timer = undefined
  }

  attach() {
    this.attached = true
    this.store.add(this)
    this.store.update()
  }

  detach() {
    this.attached = false
    void this.drain().then(() => {
      if (!this.attached && this.status === 'saved') this.store.remove(this)
    })
  }

  setValue(value: T) {
    this.latest = value
    this.clearTimer()
    if (Object.is(value, this.saved)) {
      if (!this.running) this.setStatus('saved')
      return
    }
    if (this.status === 'saved' || this.status === 'failed') this.setStatus('dirty')
    this.timer = setTimeout(() => {
      this.timer = undefined
      void this.drain()
    }, this.config.current.delayMs)
  }

  drain = (): Promise<void> => {
    this.clearTimer()
    if (this.running) return this.running
    if (Object.is(this.latest, this.saved)) {
      this.setStatus('saved')
      return Promise.resolve()
    }
    this.running = this.run()
    return this.running
  }

  private async run() {
    try {
      while (!Object.is(this.latest, this.saved)) {
        const value = this.latest
        this.setStatus('saving')
        try {
          await this.config.current.save(value)
        } catch {
          this.setStatus('failed')
          return
        }
        this.saved = value
      }
      this.setStatus('saved')
    } finally {
      this.running = null
    }
  }
}

export function useAutosave<T>(
  value: T,
  save: (value: T) => Promise<void>,
  options?: { delayMs?: number },
): { flush: () => Promise<void> } {
  const store = useContext(StoreContext)
  const delayMs = options?.delayMs ?? 800
  const config = useRef<Config<T>>({ save, delayMs })
  const [controller] = useState(() => new Controller(store, value, config))

  useEffect(() => {
    config.current = { save, delayMs }
  })

  useEffect(() => {
    controller.attach()
    return () => controller.detach()
  }, [controller])

  useEffect(() => {
    controller.setValue(value)
  }, [controller, value])

  return useMemo(() => ({ flush: () => controller.drain() }), [controller])
}
