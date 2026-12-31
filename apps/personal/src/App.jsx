import { BrowserRouter, HashRouter, Routes, Route, NavLink, Navigate, useLocation } from 'react-router-dom'
import Home from './pages/Home'
import Snapshot from './pages/Snapshot'
import LearnedContextMirror from './pages/LearnedContextMirror'
import About from './pages/About'
import Indicators from './pages/Indicators'
import More from './pages/More'
import Submit from './pages/Submit'
import Results from './pages/Results'
import History from './pages/History'
import Docs from './pages/Docs'
import Auth from './pages/Auth'
import Waitlist from './pages/Waitlist'
import { getWaitlistContext } from './lib/waitlist-context.js'
import Rights from './pages/Rights'
import Services from './pages/Services'

function Layout({ children }) {
  const location = useLocation()
  const focused = location.pathname === "/waitlist" && getWaitlistContext(location.search).contextual
  const links = [
    { to: '/', label: 'Accueil' },
    { to: '/services', label: 'KYS Services' },
    { to: '/rights', label: 'Accès aux droits' },
    { to: '/snapshot', label: 'Que savent mes IA de moi ?' },
    { to: '/mirror', label: 'Coller' },
    { to: '/indicators', label: 'Cogentigram' },
    { to: '/about', label: 'Comprendre' },
    { to: '/more', label: 'Aller plus loin' },
    { to: '/waitlist?source=menu', label: 'Liste d’attente' },
  ]

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100">
      <header className="border-b border-slate-800 bg-slate-900/90">
        <div className="max-w-6xl mx-auto px-4 py-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <NavLink to="/" className="font-display font-semibold text-bright">{focused ? "Cogentia" : "KYS — miroir agentique"}</NavLink>
          {!focused && <nav aria-label="Navigation principale" className="flex flex-wrap gap-4 text-sm">
            {links.map((link) => (
              <NavLink
                key={link.to}
                to={link.to}
                className={({ isActive }) => isActive ? 'text-bright' : 'text-dim hover:text-bright'}
              >
                {link.label}
              </NavLink>
            ))}
          </nav>}
        </div>
      </header>
      <main className="max-w-6xl mx-auto p-4">{children}</main>
    </div>
  )
}

export function AppRoutes() {
  return (
    <Routes>
      <Route path="/" element={<Layout><Home /></Layout>} />
      <Route path="/services" element={<Layout><Services /></Layout>} />
      <Route path="/rights" element={<Layout><Rights /></Layout>} />
      <Route path="/snapshot" element={<Layout><Snapshot /></Layout>} />
      <Route path="/mirror" element={<Layout><LearnedContextMirror /></Layout>} />
      <Route path="/about" element={<Layout><About /></Layout>} />
      <Route path="/indicators" element={<Layout><Indicators /></Layout>} />
      <Route path="/more" element={<Layout><More /></Layout>} />
      <Route path="/waitlist" element={<Layout><Waitlist /></Layout>} />

      {/* Parcours avancé historique, conservé mais non exposé pendant la transition. */}
      <Route path="/submit" element={<Layout><Submit /></Layout>} />
      <Route path="/results/:id" element={<Layout><Results /></Layout>} />
      <Route path="/history" element={<Layout><History /></Layout>} />
      <Route path="/docs" element={<Layout><Docs /></Layout>} />
      <Route path="/auth" element={<Layout><Auth /></Layout>} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  )
}

export default function App() {
  const Router = import.meta.env.BASE_URL === '/' ? BrowserRouter : HashRouter

  return (
    <Router>
      <AppRoutes />
    </Router>
  )
}
