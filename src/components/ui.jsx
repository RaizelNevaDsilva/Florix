
import { useEffect, useState } from 'react'
import QRCode from 'qrcode'
import { X } from 'lucide-react'

export const fmtDate = ts => ts
  ? new Date(ts).toLocaleString([], {
      day: 'numeric',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit'
    })
  : '-'

export const ago = ts => {
  if (!ts) return 'never'

  const m = Math.round((Date.now() - ts) / 60000)

  return m < 1
    ? 'just now'
    : m < 60
      ? `${m} min ago`
      : m < 1440
        ? `${Math.round(m / 60)} h ago`
        : `${Math.round(m / 1440)} d ago`
}

// Local, free plant illustrations.
// Real photos can also be uploaded per plant.
const palettes = [
  ['#dcebd9', '#8fb592'],
  ['#e7f1df', '#a6c98f'],
  ['#d9ece6', '#7fb3a0'],
  ['#eef3e0', '#b4c982']
]

export function PlantArt({ id = 'P001', photoURL, className = '' }) {
  if (photoURL) {
    return <img className={`art ${className}`} src={photoURL} alt="" />
  }

  const num = parseInt(id.slice(1)) || 0
  const [bg, leaf] = palettes[num % palettes.length]
  const n = 5 + (num % 3)

  return (
    <svg
      className={`art ${className}`}
      viewBox="0 0 200 140"
      preserveAspectRatio="xMidYMid slice"
      aria-hidden
    >
      <rect width="200" height="140" fill={bg} />
      <circle cx="160" cy="28" r="40" fill="#fff" opacity=".45" />

      {Array.from({ length: n }, (_, i) => {
        const a = -70 + (140 / (n - 1)) * i

        return (
          <path
            key={i}
            d="M100 104 C 82 76 86 40 100 18 C 114 40 118 76 100 104Z"
            fill={leaf}
            opacity={0.65 + (i % 3) * 0.15}
            transform={`rotate(${a} 100 104) scale(${1 - Math.abs(a) / 400})`}
          />
        )
      })}

      <path d="M72 100h56l-7 34H79z" fill="#c9a98a" />
      <rect x="68" y="96" width="64" height="9" rx="4" fill="#b8926f" />
    </svg>
  )
}

// QR code contains ONLY the Plant ID.
export function QR({ id, size = 160 }) {
  const [url, setUrl] = useState('')
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    let active = true

    setUrl('')
    setFailed(false)

    QRCode.toDataURL(id, { width: 512, margin: 2 })
      .then(data => {
        if (active) setUrl(data)
      })
      .catch(err => {
        console.error('QR generation failed:', err)
        if (active) setFailed(true)
      })

    return () => {
      active = false
    }
  }, [id])

  if (failed) {
    return (
      <div
        role="status"
        style={{
          width: size,
          height: size,
          display: 'grid',
          placeItems: 'center',
          fontSize: 12
        }}
      >
        QR unavailable
      </div>
    )
  }

  return url
    ? <img src={url} width={size} height={size} alt={`QR code for ${id}`} />
    : <div style={{ width: size, height: size }} />
}

// Generate a high-quality QR image for downloading and printing.
const qrDataUrl = id =>
  QRCode.toDataURL(id, { width: 768, margin: 2 })

// Download an individual QR code.
export async function downloadQR(id) {
  try {
    const url = await qrDataUrl(id)

    const a = document.createElement('a')
    a.href = url
    a.download = `${id}.png`

    document.body.appendChild(a)
    a.click()
    a.remove()
  } catch (err) {
    console.error('QR download failed:', err)
    alert('Could not download the QR code. Please try again.')
  }
}

// Escape user-entered text before placing it inside the print document.
const escapeHTML = value =>
  String(value ?? '').replace(/[&<>"']/g, char => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
  })[char])

// Open a print-friendly page for an individual plant QR code.
export async function printQR(id, name) {
  // Open immediately during the button click to avoid popup blocking.
  const w = window.open('', '_blank')

  if (!w) {
    alert('Please allow pop-ups in your browser to print QR codes.')
    return
  }

  try {
    const url = await qrDataUrl(id)
    const safeId = escapeHTML(id)
    const safeName = escapeHTML(name)

    w.document.open()

    w.document.write(`
      <!DOCTYPE html>
      <html>
        <head>
          <title>${safeId} QR Code</title>
          <style>
            body {
              text-align: center;
              font-family: sans-serif;
              padding: 30px;
            }
            img {
              width: 320px;
              height: 320px;
            }
            h2 {
              margin: 8px 0;
            }
          </style>
        </head>
        <body>
          <img src="${url}" alt="QR code for ${safeId}">
          <h2>${safeId}</h2>
          <p>${safeName}</p>
        </body>
      </html>
    `)

    w.document.close()

    const image = w.document.querySelector('img')

    const startPrint = () => {
      w.focus()
      w.print()
    }

    if (image.complete) {
      if (image.naturalWidth > 0) {
        startPrint()
      } else {
        alert('Could not load the QR code for printing.')
        w.close()
      }
    } else {
      image.addEventListener('load', startPrint, { once: true })

      image.addEventListener('error', () => {
        alert('Could not load the QR code for printing.')
        w.close()
      }, { once: true })
    }
  } catch (err) {
    console.error('QR printing failed:', err)
    w.close()
    alert('Could not prepare the QR code for printing.')
  }
}

// Reusable modal dialog.
export function Modal({ title, onClose, children }) {
  useEffect(() => {
    const k = e => {
      if (e.key === 'Escape') onClose()
    }

    window.addEventListener('keydown', k)

    return () => window.removeEventListener('keydown', k)
  }, [onClose])

  return (
    <div
      className="overlay"
      onMouseDown={e => e.target === e.currentTarget && onClose()}
    >
      <div
        className="modal"
        role="dialog"
        aria-modal="true"
        aria-label={title}
      >
        <header>
          <h3>{title}</h3>

          <button
            type="button"
            className="icon-btn"
            onClick={onClose}
            aria-label="Close"
          >
            <X size={18} />
          </button>
        </header>

        {children}
      </div>
    </div>
  )
}

export const Badge = ({ tone = 'ok', children }) => (
  <span className={`badge ${tone}`}>{children}</span>
)

export const Empty = ({ children }) => (
  <p className="empty">{children}</p>
)

// Convert valid numeric values, including numeric strings.
const toFiniteNumber = value => {
  if (
    value === null ||
    value === undefined ||
    (typeof value === 'string' && value.trim() === '')
  ) {
    return null
  }

  const number = Number(value)

  return Number.isFinite(number) ? number : null
}

// Reusable soil moisture meter.
export const Moisture = ({ value, threshold }) => {
  const parsedValue = toFiniteNumber(value)
  const parsedThreshold = toFiniteNumber(threshold)

  const moistureValue = parsedValue === null
    ? null
    : Math.max(0, Math.min(100, parsedValue))

  const thresholdValue = parsedThreshold === null
    ? null
    : Math.max(0, Math.min(100, parsedThreshold))

  return (
    <div
      className="meter"
      title={
        thresholdValue === null
          ? 'Moisture threshold unavailable'
          : `Threshold ${thresholdValue}%`
      }
    >
      <div
        className="fill"
        style={{ width: `${moistureValue ?? 0}%` }}
        data-low={
          moistureValue !== null &&
          thresholdValue !== null &&
          moistureValue < thresholdValue
        }
      />

      {thresholdValue !== null && (
        <i style={{ left: `${thresholdValue}%` }} />
      )}
    </div>
  )
}
