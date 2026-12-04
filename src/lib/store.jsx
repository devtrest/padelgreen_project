// Preview storage: everything lives in this browser. Replace with API calls when the server is built.
import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react'
import { emptyDb } from './engine.js'

const KEY = 'padelgreens-db-v3'
const Context = createContext(null)
export const useStore = () => useContext(Context)

function read(fallback) {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY))
    return saved ? { ...emptyDb(), ...saved } : fallback
  } catch {
    return fallback
  }
}

export function StoreProvider({ children }) {
  const [db, setDb] = useState(() => read(emptyDb()))
  const latest = useRef(db)
  latest.current = db

  // keep several tabs (for example website and admin panel) in step
  useEffect(() => {
    const sync = () => setDb(read(emptyDb()))
    window.addEventListener('storage', sync)
    const tick = setInterval(sync, 30000)
    return () => {
      window.removeEventListener('storage', sync)
      clearInterval(tick)
    }
  }, [])

  const run = useCallback((action) => {
    const draft = structuredClone(read(latest.current))
    const result = action(draft)
    if (!result?.error) {
      latest.current = draft
      setDb(draft)
      try {
        localStorage.setItem(KEY, JSON.stringify(draft))
      } catch {
        // storage can be blocked in private mode; data then lasts for this visit only
      }
    }
    return result || {}
  }, [])

  return <Context.Provider value={{ db, run }}>{children}</Context.Provider>
}
