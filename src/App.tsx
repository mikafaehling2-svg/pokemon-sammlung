import { useEffect } from 'react'
import { HashRouter, NavLink, Route, Routes, useLocation } from 'react-router-dom'
import { Catalog } from './pages/Catalog'
import { SetPage } from './pages/SetPage'
import { CardPage } from './pages/CardPage'
import { Search } from './pages/Search'
import { ComingSoon } from './pages/ComingSoon'
import { IconBooks, IconCards, IconHeart, IconSearch } from './components/Icons'

const NAV = [
  { to: '/', label: 'Katalog', icon: <IconBooks />, end: true },
  { to: '/suche', label: 'Suche', icon: <IconSearch /> },
  { to: '/sammlung', label: 'Sammlung', icon: <IconCards /> },
  { to: '/wunschliste', label: 'Wunschliste', icon: <IconHeart /> },
]

function ScrollTop() {
  const { pathname } = useLocation()
  useEffect(() => window.scrollTo(0, 0), [pathname])
  return null
}

export default function App() {
  return (
    <HashRouter>
      <ScrollTop />
      <div className="shell">
        <aside className="sidebar">
          <div className="brand">
            <img src={import.meta.env.BASE_URL + 'favicon.svg'} alt="" />
            <span>Sammlung</span>
          </div>
          <nav>
            {NAV.map((n) => (
              <NavLink key={n.to} to={n.to} end={n.end} className="nav-item">
                {n.icon}
                <span>{n.label}</span>
              </NavLink>
            ))}
          </nav>
          <p className="sidebar-foot muted small">Preise: Cardmarket über TCGdex · Bilder: TCGdex, Pokémon TCG API</p>
        </aside>
        <main className="content">
          <Routes>
            <Route path="/" element={<Catalog />} />
            <Route path="/set/:setId" element={<SetPage />} />
            <Route path="/karte/:cardId" element={<CardPage />} />
            <Route path="/suche" element={<Search />} />
            <Route
              path="/sammlung"
              element={<ComingSoon title="Deine Sammlung" text="Mit Google anmelden, Karten hinzufügen, Grading (Schätzung oder gegradet) angeben und den Wert deiner Sammlung verfolgen." step={2} />}
            />
            <Route
              path="/wunschliste"
              element={<ComingSoon title="Wunschliste" text="Karten mit Zielpreis merken und sehen, wann der Preis darunter fällt." step={2} />}
            />
            <Route path="*" element={<ComingSoon title="Seite nicht gefunden" text="Diese Seite gibt es nicht." />} />
          </Routes>
        </main>
        <nav className="bottom-nav">
          {NAV.map((n) => (
            <NavLink key={n.to} to={n.to} end={n.end} className="nav-item">
              {n.icon}
              <span>{n.label}</span>
            </NavLink>
          ))}
        </nav>
      </div>
    </HashRouter>
  )
}
