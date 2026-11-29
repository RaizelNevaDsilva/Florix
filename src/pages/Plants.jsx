
import { useState } from 'react'
import { Plus, Pencil, Trash2, MapPin } from 'lucide-react'
import { useFlorix } from '../store.jsx'
import { Modal, PlantArt, QR, Badge, Empty } from '../components/ui.jsx'
import { typeKeyOf } from '../data/plantCare.js'

function PlantForm({ plant, onClose }) {
  const { savePlant, care } = useFlorix()

  const [f, setF] = useState(() => {
    if (!plant) {
      return {
        name: '',
        typeKey: '',
        location: '',
        thresholdMode: 'auto',
        threshold: 40
      }
    }

    const typeKey = typeKeyOf(plant, care)

    return {
      ...plant,
      typeKey,
      threshold: plant.threshold ?? care[typeKey]?.threshold ?? 40,
      thresholdMode: plant.thresholdMode || 'custom'
    }
  })

  const [adv, setAdv] = useState(f.thresholdMode === 'custom')
  const [file, setFile] = useState(null)
  const [busy, setBusy] = useState(false)
  const [savedId, setSavedId] = useState('')

  const set = k => e => setF({ ...f, [k]: e.target.value })
  const def = care[f.typeKey]?.threshold

  const submit = async e => {
  e.preventDefault()

  if (!f.name.trim()) return alert('Enter a plant name.')
  if (!f.typeKey) return

  setBusy(true)

    try {
      const id = await savePlant(f, file)
      plant ? onClose() : setSavedId(id)
    } catch (err) {
      alert('Could not save: ' + err.message)
    } finally {
      setBusy(false)
    }
  }

  const toggleManual = e => setF({
    ...f,
    thresholdMode: e.target.checked ? 'custom' : 'auto',
    threshold: e.target.checked && f.thresholdMode === 'auto'
      ? (def ?? 40)
      : f.threshold
  })

  if (savedId) return (
    <Modal title="Plant registered" onClose={onClose}>
      <div className="center">
        <QR id={savedId} size={180} />
        <h2>{savedId}</h2>
        <p>
          Print this QR code and attach it to the pot.
          The robot reads it to identify the plant.
        </p>
        <div className="row">
          <a className="btn ghost" href="#qr" onClick={onClose}>
            Open QR codes
          </a>
          <button type="button" className="btn" onClick={onClose}>
            Done
          </button>
        </div>
      </div>
    </Modal>
  )

  return (
    <Modal title={plant ? `Edit ${plant.id}` : 'Add a plant'} onClose={onClose}>
      <form onSubmit={submit} className="form">

        <label>
          Plant name
          <input
            autoFocus
            required
            maxLength={60}
            value={f.name}
            onChange={set('name')}
            placeholder="e.g. Monstera"
          />
        </label>

        <label>
          Plant type
          <select required value={f.typeKey} onChange={set('typeKey')}>
            <option value="" disabled>Select a type</option>
            {Object.entries(care).map(([k, c]) => (
              <option key={k} value={k}>{c.label}</option>
            ))}
          </select>
        </label>

        {f.typeKey && f.thresholdMode === 'auto' && (
          <p className="hint">
            Florix will water when soil moisture drops below {def}%
            (default for {care[f.typeKey].label.toLowerCase()}).
          </p>
        )}

        <details
          className="advanced"
          open={adv}
          onToggle={e => setAdv(e.currentTarget.open)}
        >
          <summary>Advanced settings</summary>

          <div className="form">
            <label>
              Location
              <input
                value={f.location}
                onChange={set('location')}
                placeholder="Optional"
              />
            </label>

            <label>
              Photo
              <input
                type="file"
                accept="image/*"
                onChange={e => setFile(e.target.files[0])}
              />
            </label>

            <label className="check">
              <input
                type="checkbox"
                checked={f.thresholdMode === 'custom'}
                onChange={toggleManual}
              />
              Set the moisture threshold manually
            </label>

            {f.thresholdMode === 'custom' && (
              <label>
                Water when moisture drops below ({f.threshold}%)
                <input
                  type="range"
                  min="10"
                  max="80"
                  value={f.threshold}
                  onChange={set('threshold')}
                />
              </label>
            )}
          </div>
        </details>

        <p className="hint">
          {plant
            ? 'The Plant ID cannot change.'
            : 'A Plant ID (like P007) and QR code are created automatically.'}
        </p>

        <button className="btn" disabled={busy}>
          {busy ? 'Saving…' : plant ? 'Save changes' : 'Add plant'}
        </button>
      </form>
    </Modal>
  )
}

export default function Plants() {
  const { rows, removePlant } = useFlorix()
  const [modal, setModal] = useState(null)

  const del = async p => {
    const confirmed = confirm(
      `Delete ${p.name} (${p.id})? Its printed QR code will stop working.`
    )

    if (!confirmed) return

    try {
      await removePlant(p.id)
    } catch (err) {
      alert('Could not delete plant: ' + err.message)
    }
  }

  return (
    <>
      <header className="page-head split">
        <div>
          <h1>My Plants</h1>
          <p>{rows.length} registered</p>
        </div>

        <button className="btn" onClick={() => setModal({})}>
          <Plus size={18} />Add plant
        </button>
      </header>

      {!rows.length && (
        <Empty>
          No plants yet. Add your first plant to get a Plant ID and QR code.
        </Empty>
      )}

      <section className="grid plants">
        {rows.map(p => (
          <article className="card plant" key={p.id}>
            <PlantArt id={p.id} photoURL={p.photoURL} className="cover" />

            <div className="body">
              <div className="between">
                <h3>{p.name}</h3>
                <Badge tone="muted">{p.id}</Badge>
              </div>

              <small>{p.type || 'Type not set'}</small>

              <small>
                <MapPin size={13} /> {p.location || 'Location not set'}
              </small>

              <small>
                Water below {p.threshold}%
                {p.thresholdMode === 'auto' ? ' (auto)' : ''}
              </small>

              <div className="row">
                <button
                  className="btn ghost sm"
                  onClick={() => setModal(p)}
                >
                  <Pencil size={15} />Edit
                </button>

                <button
                  className="btn ghost sm danger"
                  onClick={() => del(p)}
                >
                  <Trash2 size={15} />Delete
                </button>
              </div>
            </div>
          </article>
        ))}
      </section>

      {modal && (
        <PlantForm
          plant={modal.id ? modal : null}
          onClose={() => setModal(null)}
        />
      )}
    </>
  )
}
