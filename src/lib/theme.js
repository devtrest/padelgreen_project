import { useSyncExternalStore } from 'react'

// the small script in index.html applies the theme before anything is drawn; this keeps it up to date
const KEY = 'padelgreens-theme'
const root = document.documentElement
const device = window.matchMedia('(prefers-color-scheme: dark)')
const deviceTheme = () => (device.matches ? 'dark' : 'light')
const listeners = new Set()

const show = (theme) => {
  root.dataset.theme = theme
  listeners.forEach((listener) => listener())
}

// whenever the device switches mode the site switches with it, even if the button was used before
device.addEventListener('change', () => {
  sessionStorage.removeItem(KEY)
  show(deviceTheme())
})

// the button only overrides this visit, and picking the device's own mode goes back to automatic
export function setTheme(theme) {
  if (theme === deviceTheme()) sessionStorage.removeItem(KEY)
  else sessionStorage.setItem(KEY, theme)
  show(theme)
}

const subscribe = (listener) => {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export const useTheme = () => useSyncExternalStore(subscribe, () => root.dataset.theme)
