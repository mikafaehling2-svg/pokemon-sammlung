import { Link } from 'react-router-dom'

export function ComingSoon({ title, text, step }: { title: string; text: string; step?: number }) {
  return (
    <div className="page">
      <div className="empty">
        <h1>{title}</h1>
        <p className="muted">{text}</p>
        {step && <span className="tag big">Kommt mit Schritt {step}</span>}
        <Link to="/" className="btn">
          Zum Katalog
        </Link>
      </div>
    </div>
  )
}
