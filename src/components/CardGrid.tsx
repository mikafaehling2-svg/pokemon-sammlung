import { Link } from 'react-router-dom'
import type { Card } from '../lib/data'
import { CardImage } from './CardImage'

type Props = { cards: Card[]; setLabel?: (c: Card) => string | undefined }

export function CardGrid({ cards, setLabel }: Props) {
  return (
    <div className="card-grid">
      {cards.map((c) => (
        <Link key={c.id} to={`/karte/${encodeURIComponent(c.id)}`} className="card-tile">
          <CardImage key={c.img ?? 'ohne-bild'} card={c} />
          <div className="card-tile-info">
            <span className="card-tile-name">{c.name}</span>
            <span className="card-tile-num">
              {setLabel?.(c) ? `${setLabel(c)} · ` : ''}#{c.n}
            </span>
          </div>
        </Link>
      ))}
    </div>
  )
}
