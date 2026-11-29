import { createContext, useContext, useEffect, useMemo, useState } from 'react'
import { ref, onValue, set, remove, update } from 'firebase/database'
import { ref as sref, uploadBytes, getDownloadURL } from 'firebase/storage'
import { db, storage, configured } from './firebase'
import { samplePlants, sampleLive, sampleMoisture, sampleWatering, sampleRobot } from './data/sample'
import { PLANT_CARE } from './data/plantCare'

const Ctx = createContext()
export const useFlorix = () => useContext(Ctx)
const pad = n => 'P' + String(n).padStart(3, '0')
const readFile = f => new Promise(res => { const r = new FileReader(); r.onload = () => res(r.result); r.readAsDataURL(f) })

export function FlorixProvider({ children, uid }) {
  const base = uid ? `users/${uid}/` : ''
  const [plants, setPlants] = useState(configured ? {} : samplePlants)
  const [live, setLive] = useState(configured ? {} : sampleLive)
  const [moisture, setMoisture] = useState(configured ? {} : sampleMoisture)
  const [watering, setWatering] = useState(configured ? {} : sampleWatering)
  const [robot, setRobot] = useState(configured ? {} : sampleRobot)
  const [lastId, setLastId] = useState(configured ? 0 : 6)
  const [care, setCare] = useState(PLANT_CARE)

  useEffect(() => {
    if (!configured || !uid) return
    const subs = [['plants', setPlants], ['live', setLive], ['moistureHistory', setMoisture],
      ['wateringHistory', setWatering], ['robot', setRobot], ['meta/lastId', setLastId]]
      .map(([path, setter]) => onValue(ref(db, base + path),
        s => setter(s.val() ?? (path === 'meta/lastId' ? 0 : {})),
        err => console.error(`Cannot read ${path}:`, err.message)))
    // Shared, read-only config (not under users/). Falls back to the bundled defaults.
    subs.push(onValue(ref(db, 'plantCareConfig'),
      s => setCare({ ...PLANT_CARE, ...(s.val() || {}) }),
      err => console.warn('Using bundled plant-care defaults:', err.message)))
    return () => subs.forEach(u => u())
  }, [uid])

  const rows = useMemo(() => Object.entries(plants).map(([id, p]) => {
    const l = live[id] || {}
    return { id, ...p, live: l, needsWater: l.moisture != null && l.moisture < p.threshold }
  }), [plants, live])

  const history = useMemo(() => Object.entries(watering)
    .map(([key, w]) => ({ key, ...w, plantName: plants[w.plantId]?.name || w.plantId }))
    .sort((a, b) => b.timestamp - a.timestamp), [watering, plants])

  const moistureSeries = id => Object.values(moisture[id] || {}).sort((a, b) => a.ts - b.ts)

  const savePlant = async (p, file) => {
    const isNew = !p.id
    const maxExisting = Math.max(0, ...Object.keys(plants).map(k => parseInt(k.slice(1))))
    const num = Math.max(lastId, maxExisting) + 1
    const id = isNew ? pad(num) : p.id
    let photoURL = p.photoURL || ''
    if (file) {
      if (configured) {
        const r = sref(storage, `users/${uid}/plants/${id}/${file.name}`)
        await uploadBytes(r, file); photoURL = await getDownloadURL(r)
      } else photoURL = await readFile(file)
    }
    // Threshold: the type's default, unless the user chose to set one manually.
    const cfg = care[p.typeKey] || care.other
    const custom = p.thresholdMode === 'custom'
    const rec = { name: p.name.trim(), type: cfg.label, typeKey: care[p.typeKey] ? p.typeKey : 'other',
      location: p.location?.trim() || '',
      threshold: custom ? Number(p.threshold) || cfg.threshold : cfg.threshold,
      thresholdMode: custom ? 'custom' : 'auto',
      photoURL, createdAt: p.createdAt || Date.now() }
    if (configured) {
      await set(ref(db, `${base}plants/${id}`), rec)
      if (isNew) await set(ref(db, `${base}meta/lastId`), num)
    } else {
      setPlants(s => ({ ...s, [id]: rec }))
      if (isNew) { setLastId(num); setLive(s => ({ ...s, [id]: {} })) }
    }
    return id
  }

  const removePlant = async id => {
    if (configured) {
      await Promise.all([`plants/${id}`, `live/${id}`, `moistureHistory/${id}`].map(p => remove(ref(db, base + p))))
    } else setPlants(({ [id]: _, ...rest }) => rest)
  }

  // The website only REQUESTS a patrol start/stop through Firebase. The robot
  // confirms by writing robot/ack and robot/patrolActive.
  const requestPatrol = action => {
    const command = { action, requestedAt: Date.now() } // action: 'start' | 'stop'
    if (configured) return update(ref(db, `${base}robot`), { command })
    // Demo only: pretend the robot acknowledged immediately.
    setRobot(r => ({ ...r, command, ack: command.requestedAt, patrolActive: action === 'start',
      activity: action === 'start' ? 'moving' : 'idle', currentPlant: action === 'start' ? r.currentPlant : '' }))
  }

  return <Ctx.Provider value={{ demo: !configured, care, plants, rows, history, robot, moistureSeries, savePlant, removePlant, requestPatrol }}>{children}</Ctx.Provider>
}