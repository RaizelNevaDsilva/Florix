import { useEffect, useState } from 'react'
import { useFlorix } from './store.jsx'
import Dashboard from './pages/Dashboard.jsx'
import Plants from './pages/Plants.jsx'
import QRCodes from './pages/QRCodes.jsx'
import Monitoring from './pages/Monitoring.jsx'
import History from './pages/History.jsx'
import Robot from './pages/Robot.jsx'
import { LayoutDashboard, Sprout, QrCode, Activity, Droplets, Bot, Leaf, LogOut } from 'lucide-react'
import { useAuth } from './auth.jsx'

const pages = [
  ['dashboard', 'Dashboard', LayoutDashboard, Dashboard],
  ['plants', 'My Plants', Sprout, Plants],
  ['qr', 'QR Codes', QrCode, QRCodes],
  ['monitoring', 'Live Monitoring', Activity, Monitoring],
  ['history', 'Watering History', Droplets, History],
  ['robot', 'Robot Control', Bot, Robot],
]
const current = () => (pages.find(p => p[0] === location.hash.slice(1)) || pages[0])

export default function App() {
  const [page, setPage] = useState(current)
  const { demo } = useFlorix()
  const { user, logout } = useAuth()
  useEffect(() => { const h = () => setPage(current()); addEventListener('hashchange', h); return () => removeEventListener('hashchange', h) }, [])
  useEffect(() => { document.querySelector('main').scrollTo?.(0, 0); scrollTo(0, 0) }, [page])
  const Page = page[3]
  return (
    <div className="shell">
      <nav className="side" aria-label="Main">
        <a className="brand" href="#dashboard"><Leaf size={22} /><span>Florix</span></a>
        {pages.map(([key, label, Icon]) => (
          <a key={key} href={`#${key}`} className={page[0] === key ? 'active' : ''} aria-current={page[0] === key ? 'page' : undefined}>
            <Icon size={19} /><span>{label}</span>
          </a>
        ))}
        <p className="tagline">{user?.displayName || user?.email || 'IoT-based autonomous plant care'}</p>
{user && <button className="logout" onClick={logout}><LogOut size={19} /><span>Log out</span></button>}
      </nav>
      <main>
        {demo && <div className="demo">Demo mode: all readings are <b>simulated</b> sample data. Add Firebase keys in <code>.env</code> to connect real data.</div>}
        <Page />
      </main>
    </div>
  )
}
