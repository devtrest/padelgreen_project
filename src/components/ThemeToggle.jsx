import { Moon, Sun } from 'lucide-react'
import { setTheme, useTheme } from '../lib/theme.js'

export default function ThemeToggle() {
  const dark = useTheme() === 'dark'
  const label = dark ? 'Switch to light mode' : 'Switch to dark mode'
  return (
    <button type="button" className="theme-toggle" onClick={() => setTheme(dark ? 'light' : 'dark')} aria-label={label} title={label}>
      {dark ? <Sun size={18} /> : <Moon size={18} />}
    </button>
  )
}
