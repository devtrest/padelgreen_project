// Live settings and availability from the booking server. The staff panel provides its own, fuller copy.
import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react'
import { api } from './api.js'
import { emptyDb } from './engine.js'

export const StoreContext = createContext(null)
export const useStore = () => useContext(StoreContext)

export function StoreProvider({ children }) {
  const [db, setDb] = useState(emptyDb)
  const [status, setStatus] = useState('loading') // loading, ready or offline
  const hold = useRef('')
  const request = useRef(0)

  const refresh = useCallback(async () => {
    const mine = ++request.current
    try {
      const data = await api(hold.current ? `state?hold=${hold.current}` : 'state')
      if (mine !== request.current) return // a newer answer is on its way
      setDb({ ...emptyDb(), ...data })
      setStatus('ready')
    } catch {
      if (mine === request.current) setStatus((s) => (s === 'ready' ? s : 'offline'))
    }
  }, [])

  // the visitor's own hold must not show up as taken to them
  const setHoldId = useCallback((id) => {
    hold.current = id || ''
    refresh()
  }, [refresh])

  useEffect(() => {
    if (window.location.pathname.startsWith('/admin')) return undefined
    refresh()
    const tick = setInterval(refresh, 30000)
    window.addEventListener('focus', refresh)
    return () => {
      clearInterval(tick)
      window.removeEventListener('focus', refresh)
    }
  }, [refresh])

  return <StoreContext.Provider value={{ db, status, refresh, setHoldId }}>{children}</StoreContext.Provider>
}
