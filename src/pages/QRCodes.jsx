import { useState } from 'react'
import { Eye, Download, Printer } from 'lucide-react'
import { useFlorix } from '../store.jsx'
import { Modal, QR, Empty, downloadQR, printQR } from '../components/ui.jsx'

export default function QRCodes() {
  const { rows } = useFlorix()
  const [view, setView] = useState(null)
  return (
    <>
      <header className="page-head"><h1>QR Codes</h1><p>Each code contains only the Plant ID. Attach it to the pot where the ESP32-CAM can see it.</p></header>
      {!rows.length && <Empty>Add a plant to generate its QR code.</Empty>}
      <section className="grid qrs">
        {rows.map(p => (
          <div className="card qr" key={p.id}>
            <QR id={p.id} size={140} />
            <h3>{p.id}</h3><small>{p.name}</small>
            <div className="row">
              <button className="icon-btn" title="View" aria-label={`View ${p.id}`} onClick={() => setView(p)}><Eye size={18} /></button>
              <button className="icon-btn" title="Download" aria-label={`Download ${p.id}`} onClick={() => downloadQR(p.id)}><Download size={18} /></button>
              <button className="icon-btn" title="Print" aria-label={`Print ${p.id}`} onClick={() => printQR(p.id, p.name)}><Printer size={18} /></button>
            </div>
          </div>))}
      </section>
      {view && <Modal title={`${view.id} · ${view.name}`} onClose={() => setView(null)}>
        <div className="center"><QR id={view.id} size={260} /><p>Encodes: <code>{view.id}</code></p>
          <div className="row"><button className="btn ghost" onClick={() => downloadQR(view.id)}><Download size={16} />Download</button>
            <button className="btn" onClick={() => printQR(view.id, view.name)}><Printer size={16} />Print</button></div></div>
      </Modal>}
    </>
  )
}
