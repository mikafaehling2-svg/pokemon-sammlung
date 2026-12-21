import { useState } from 'react'
import { cardImage, type Card, type ImgSize } from '../lib/data'

type Props = { card: Pick<Card, 'img' | 'name' | 'n'>; size?: ImgSize; className?: string; eager?: boolean }

/** Kartenbild mit Lade-Schimmer und Platzhalter, wenn es kein Bild gibt. */
export function CardImage({ card, size = 'small', className = '', eager }: Props) {
  const src = cardImage(card.img, size)
  const [state, setState] = useState<'loading' | 'ok' | 'error'>(src ? 'loading' : 'error')

  return (
    <div className={`card-img ${state} ${className}`}>
      {src && state !== 'error' && (
        <img
          src={src}
          alt={card.name}
          loading={eager ? 'eager' : 'lazy'}
          decoding="async"
          onLoad={() => setState('ok')}
          onError={() => setState('error')}
        />
      )}
      {state === 'error' && (
        <div className="card-placeholder">
          <span className="ph-name">{card.name}</span>
          <span className="ph-num">#{card.n}</span>
          <span className="ph-note">Noch kein Bild</span>
        </div>
      )}
    </div>
  )
}
