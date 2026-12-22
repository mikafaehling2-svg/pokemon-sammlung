import { useEffect } from 'react'
import { HashRouter, NavLink, Route, Routes, useLocation } from 'react-router-dom'
import { Catalog } from './pages/Catalog'
import { SetPage } from './pages/SetPage'
import { CardPage } from './pages/CardPage'
import { Search } from './pages/Search'
import { ComingSoon } from './pages/ComingSoon'
import { Collection } from './pages/Collection'
import { Wishlist } from './pages/Wishlist'
import { Account } from './pages/Account'
import { Friends } from './pages/Friends'
import { CollectionSet } from './pages/CollectionSet'
import { PublicProfile } from './pages/PublicProfile'
import { FriendPage } from './pages/FriendPage'
import { Markt } from './pages/Markt'
import { Messages } from './pages/Messages'
import { unreadCount, useChat, useChatSync } from './lib/chat'
import { UsernameGate } from './components/UsernameGate'
import { useSocialSync } from './lib/social'
import { AuthProvider, useAuth } from './lib/auth'
import { useCollectionSync } from './lib/collection'
import { useFolderSync } from './lib/folders'
import { useExpenseSync } from './lib/expenses'
import { IconBooks, IconCards, IconHeart, IconChat, IconSearch, IconShop, IconUser, IconUsers } from './components/Icons'

const NAV = [
  { to: '/', label: 'Katalog', icon: <IconBooks />, end: true },
  { to: '/suche', label: 'Suche', icon: <IconSearch /> },
  { to: '/sammlung', label: 'Sammlung', icon: <IconCards /> },
  { to: '/wunschliste', label: 'Wunschliste', icon: <IconHeart /> },
  { to: '/markt', label: 'Markt', icon: <IconShop /> },
  { to: '/freunde', label: 'Freunde', icon: <IconUsers /> },
  { to: '/nachrichten', label: 'Chat', icon: <IconChat />, badge: true },
  { to: '/konto', label: 'Konto', icon: <IconUser />, desktopOnly: true },
]

function Sync() {
  const { session } = useAuth()
  useCollectionSync(session?.user.id ?? null)
  useFolderSync(session?.user.id ?? null)
  useExpenseSync(session?.user.id ?? null)
  useSocialSync(session?.user.id ?? null)
  useChatSync(session?.user.id ?? null)
  return <UsernameGate />
}

function UnreadBadge() {
  const n = unreadCount(useChat())
  return n > 0 ? <span className="unread-badge nav-badge">{n > 99 ? '99+' : n}</span> : null
}

function ScrollTop() {
  const { pathname } = useLocation()
  useEffect(() => {
    window.scrollTo(0, 0)
  }, [pathname])
  return null
}

export default function App() {
  return (
    <AuthProvider>
    <HashRouter>
      <ScrollTop />
      <Sync />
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
                {n.badge && <UnreadBadge />}
              </NavLink>
            ))}
          </nav>
          <p className="sidebar-foot muted small">
            Preise: Cardmarket über TCGdex · Bilder: TCGdex, Pokémon TCG API ·{' '}
            <a href={import.meta.env.BASE_URL + 'datenschutz.html'}>Datenschutz</a>
          </p>
        </aside>
        <main className="content">
          <Routes>
            <Route path="/" element={<Catalog />} />
            <Route path="/set/:setId" element={<SetPage />} />
            <Route path="/karte/:cardId" element={<CardPage />} />
            <Route path="/suche" element={<Search />} />
            <Route path="/sammlung" element={<Collection />} />
            <Route path="/sammlung/ordner/:folderId" element={<Collection />} />
            <Route path="/sammlung/set/:setId" element={<CollectionSet />} />
            <Route path="/wunschliste" element={<Wishlist />} />
            <Route path="/konto" element={<Account />} />
            <Route path="/markt" element={<Markt />} />
            <Route path="/nachrichten" element={<Messages />} />
            <Route path="/nachrichten/:username" element={<Messages />} />
            <Route path="/freunde" element={<Friends />} />
            <Route path="/freunde/:username" element={<FriendPage />} />
            <Route path="/u/:username" element={<PublicProfile />} />
            <Route path="*" element={<ComingSoon title="Seite nicht gefunden" text="Diese Seite gibt es nicht." />} />
          </Routes>
        </main>
        <nav className="bottom-nav">
          {NAV.filter((n) => !n.desktopOnly).map((n) => (
            <NavLink key={n.to} to={n.to} end={n.end} className="nav-item">
              {n.icon}
              <span>{n.label}</span>
              {n.badge && <UnreadBadge />}
            </NavLink>
          ))}
        </nav>
      </div>
    </HashRouter>
    </AuthProvider>
  )
}
