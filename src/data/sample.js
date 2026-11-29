// SIMULATED DATA - not real sensor readings. Used only in demo mode (no Firebase config).
import { PLANT_CARE } from './plantCare'

const now = Date.now(), H = 3600e3

// [name, typeKey, location, base moisture used to generate the simulated history]
const specs = [
  ['Monstera', 'foliage', 'Living room', 62],
  ['Aloe Vera', 'succulent', 'Balcony', 41],
  ['Basil', 'herb', 'Kitchen window', 30],
  ['Snake Plant', 'foliage', 'Bedroom', 52],
  ['Tulsi', 'herb', 'Garden', 38],
  ['Peace Lily', 'flowering', 'Hallway', 66],
]

export const samplePlants = {}
export const sampleLive = {}
export const sampleMoisture = {}

specs.forEach(([name, typeKey, location, base], i) => {
  const id = 'P' + String(i + 1).padStart(3, '0')
  const care = PLANT_CARE[typeKey]
  samplePlants[id] = {
    name, type: care.label, typeKey, location,
    threshold: care.threshold, thresholdMode: 'auto',
    photoURL: '', createdAt: now - (30 - i) * 24 * H,
  }
  const hist = {}
  let last = 0
  for (let k = 0; k < 24; k++) {
    last = Math.round(Math.max(8, Math.min(95, base + 8 * Math.sin(k / 3 + i) - k * 0.4)))
    hist['k' + k] = { ts: now - (23 - k) * H, moisture: last }
  }
  sampleMoisture[id] = hist
  sampleLive[id] = {
    moisture: last, wateringStatus: 'idle', lastChecked: now - (5 + i * 7) * 60e3,
    sensor: { rawADC: Math.round(4095 - last * 24), voltage: +(3.3 - last * 0.018).toFixed(2) },
  }
})

// [plant index, hours ago, before %, after %, pump seconds, result]
export const sampleWatering = {}
;[[0, 2, 31, 58, 6, 'success'], [1, 5, 18, 47, 5, 'success'], [2, 9, 28, 44, 4, 'partial'],
  [3, 14, 36, 64, 7, 'success'], [4, 20, 33, 52, 5, 'success'], [0, 27, 29, 60, 6, 'success'],
  [5, 33, 41, 41, 0, 'failed'], [1, 40, 17, 49, 5, 'success'], [2, 47, 26, 51, 5, 'success'],
  [3, 55, 34, 63, 6, 'success']].forEach(([p, h, b, a, d, r], n) => {
  sampleWatering['w' + n] = {
    plantId: 'P' + String(p + 1).padStart(3, '0'), timestamp: now - h * 3600e3 * 0.9,
    before: b, after: a, durationSec: d, result: r,
  }
})

// The website sends `command`; the robot confirms by writing `ack` (= the command's requestedAt).
const requestedAt = now - 2 * H
export const sampleRobot = {
  online: true, patrolActive: true,
  command: { action: 'start', requestedAt }, ack: requestedAt,
  activity: 'measuring', currentPlant: 'P003', lastSeen: now - 4000,
}