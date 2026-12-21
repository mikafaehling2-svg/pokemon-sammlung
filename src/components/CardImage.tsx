import { useState } from 'react'
import { cardImage, cardImageFallbacks, type Card, type ImgSize } from '../lib/data'

type Props = { card: Pick<Card, 'img' | 'name' | 'n'>; size?: ImgSize; className?: string; eager?: boolean; /** eigenes Foto, wird zuerst gezeigt */ photo?: string }

/** Kartenbild mit Lade-Schimmer, Ersatzquellen und Platzhalter, wenn es kein Bild gibt. */
export function CardImage({ card, size = 'small', className = '', eager, photo }: Props) {
  const first = cardImage(card.img, size)
  const catalog = first ? [first, ...cardImageFallbacks(card.img, size).filter((u) => u !== first)] : []
  const sources = photo ? [photo, ...catalog] : catalog
  const [attempt, setAttempt] = useState(0)
  const [loaded, setLoaded] = useState(false)
  const src = sources[attempt]
  const state = !src ? 'error' : loaded ? 'ok' : 'loading'

  return (
    <div className={`card-img ${state} ${photo && attempt === 0 ? 'own-photo' : ''} ${className}`}>
      {src && (
        <img
          key={src}
          src={src}
          alt={card.name}
          loading={eager ? 'eager' : 'lazy'}
          decoding="async"
          referrerPolicy="no-referrer"
          onLoad={() => setLoaded(true)}
          onError={() => setAttempt((a) => a + 1)}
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
