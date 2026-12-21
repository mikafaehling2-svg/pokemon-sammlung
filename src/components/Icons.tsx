import type { ReactNode } from 'react'

// Schlichte Linien-Icons (24x24, currentColor).
type P = { size?: number }
const svg = (size: number, d: ReactNode) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    {d}
  </svg>
)

export const IconBooks = ({ size = 22 }: P) =>
  svg(size, <><rect x="3" y="4" width="7" height="16" rx="1.5" /><rect x="14" y="4" width="7" height="16" rx="1.5" transform="rotate(8 17.5 12)" /></>)
export const IconSearch = ({ size = 22 }: P) => svg(size, <><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></>)
export const IconCards = ({ size = 22 }: P) =>
  svg(size, <><rect x="7" y="3" width="13" height="17" rx="2" /><path d="M4 7v12a2 2 0 0 0 2 2h10" /></>)
export const IconHeart = ({ size = 22 }: P) =>
  svg(size, <path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10Z" />)
export const IconBack = ({ size = 22 }: P) => svg(size, <path d="M15 5l-7 7 7 7" />)
export const IconNext = ({ size = 22 }: P) => svg(size, <path d="M9 5l7 7-7 7" />)
export const IconExternal = ({ size = 18 }: P) =>
  svg(size, <><path d="M14 4h6v6" /><path d="M20 4 11 13" /><path d="M19 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1h5" /></>)
export const IconClose = ({ size = 22 }: P) => svg(size, <path d="M6 6l12 12M18 6 6 18" />)
export const IconCamera = ({ size = 22 }: P) =>
  svg(size, <><path d="M4 8h3l2-3h6l2 3h3v11H4z" /><circle cx="12" cy="13" r="3.5" /></>)
export const IconUser = ({ size = 22 }: P) => svg(size, <><circle cx="12" cy="8" r="4" /><path d="M4 21c1.5-4 4.5-6 8-6s6.5 2 8 6" /></>)
export const IconShop = ({ size = 22 }: P) =>
  svg(size, <><path d="M3 9.5 4.5 4h15L21 9.5" /><path d="M3 9.5c0 1.7 1.3 3 3 3s3-1.3 3-3c0 1.7 1.3 3 3 3s3-1.3 3-3c0 1.7 1.3 3 3 3s3-1.3 3-3" /><path d="M4.5 12.3V20h15v-7.7" /><path d="M10 20v-5h4v5" /></>)
export const IconChat = ({ size = 22 }: P) =>
  svg(size, <path d="M4 5h16v11H9l-5 4z" />)
export const IconUsers = ({ size = 22 }: P) =>
  svg(size, <><circle cx="9" cy="8" r="3.5" /><path d="M2.5 20c1-3.5 3.5-5 6.5-5s5.5 1.5 6.5 5" /><circle cx="17" cy="9" r="2.8" /><path d="M16.5 14.2c2.6.2 4.3 1.8 5 4.8" /></>)
