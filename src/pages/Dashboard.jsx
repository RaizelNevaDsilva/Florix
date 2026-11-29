import { Sprout, Droplet, CheckCircle2, Wifi, WifiOff } from 'lucide-react'
import { useFlorix } from '../store.jsx'
import { Badge, PlantArt, ago, fmtDate } from '../components/ui.jsx'

// Safely convert Firebase values into numbers.
const toNumber = value => {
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

const Stat = ({ icon: Icon, label, value, tone }) => (
  <div className={`card stat ${tone || ''}`}>
    <Icon size={22} />
    <div>
      <strong>{value}</strong>
      <span>{label}</span>
    </div>
  </div>
)

export default function Dashboard() {
  const { rows, history, robot } = useFlorix()

  const today = new Date().toDateString()

  // Count unique plants watered successfully or partially today.
  const wateredToday = new Set(
    history
      .filter(h => {
        const timestamp = toNumber(h.timestamp)

        return (
          ['success', 'partial'].includes(h.result) &&
          timestamp !== null &&
          new Date(timestamp).toDateString() === today
        )
      })
      .map(h => h.plantId)
  ).size

  // Identify plants whose current moisture is below their threshold.
  const need = rows.filter(r => {
    const moisture = toNumber(r.live?.moisture)
    const threshold = toNumber(r.threshold)

    return (
      moisture !== null &&
      threshold !== null &&
      moisture < threshold
    )
  })

  // Identify plants that have no valid moisture reading.
  const noReading = rows.filter(r => {
    return toNumber(r.live?.moisture) === null
  })

  const needsMessage = !rows.length
    ? 'Add a plant to start monitoring.'
    : noReading.length
      ? `No plants currently need water. ${noReading.length} ${noReading.length === 1 ? 'plant has' : 'plants have'} no moisture reading yet.`
      : 'All plants are above their moisture threshold.'

  const online = robot.online
  const cur = rows.find(r => r.id === robot.currentPlant)

  return (
    <>
      <header className="page-head">
        <h1>Good day, gardener</h1>
        <p>Here is how your plants and robot are doing right now.</p>
      </header>

      <section className="grid stats">
        <Stat
          icon={Sprout}
          label="Total plants"
          value={rows.length}
        />

        <Stat
          icon={Droplet}
          label="Need water"
          value={need.length}
          tone={need.length ? 'warn' : ''}
        />

        <Stat
          icon={CheckCircle2}
          label="Watered today"
          value={wateredToday}
        />

        <Stat
          icon={online ? Wifi : WifiOff}
          label="Robot status"
          value={online ? 'Online' : 'Offline'}
          tone={online ? '' : 'bad'}
        />
      </section>

      <section className="grid two">

        <div className="card hero">
          <PlantArt
            id={cur?.id}
            photoURL={cur?.photoURL}
            className="hero-art"
          />

          <div className="hero-body">
            <Badge tone={online ? 'ok' : 'bad'}>
              {online ? 'Robot online' : 'Robot offline'}
            </Badge>

            <h2>
              {online
                ? `Currently ${robot.activity || 'idle'}`
                : 'Robot is not connected'}
            </h2>

            <p>
              {cur
                ? `${cur.name} (${cur.id}) · ${cur.location || 'no location'}`
                : 'Not at a plant right now'}
            </p>

            <small>Last seen {ago(robot.lastSeen)}</small>
          </div>
        </div>

        <div className="card">
          <h3>Needs water</h3>

          {need.length === 0 ? (
            <p className="empty">{needsMessage}</p>
          ) : (
            <ul className="list">
              {need.map(p => {
                const moisture = toNumber(p.live?.moisture)
                const threshold = toNumber(p.threshold)

                return (
                  <li key={p.id}>
                    <PlantArt
                      id={p.id}
                      photoURL={p.photoURL}
                      className="thumb"
                    />

                    <div>
                      <b>{p.name}</b>
                      <small>
                        {p.id} · {moisture}% (min {threshold}%)
                      </small>
                    </div>
                  </li>
                )
              })}
            </ul>
          )}
        </div>

      </section>

      <section className="card">
        <h3>Recent activity</h3>

        <ul className="timeline">
          {history.slice(0, 6).map(h => {
            const before = toNumber(h.before)
            const after = toNumber(h.after)
            const duration = toNumber(h.durationSec)

            const resultText =
              h.result === 'failed'
                ? 'watering failed'
                : h.result === 'partial'
                  ? `partially watered${duration !== null ? ` for ${duration}s` : ''}`
                  : `watered${duration !== null ? ` for ${duration}s` : ''}`

            return (
              <li key={h.key}>
                <i className={h.result || ''} />

                <div>
                  <b>{h.plantName}</b> {resultText}

                  <small>
                    {before !== null && after !== null
                      ? `${before}% → ${after}%`
                      : 'Moisture details unavailable'}
                    {' · '}
                    {fmtDate(toNumber(h.timestamp))}
                  </small>
                </div>
              </li>
            )
          })}
        </ul>

        {!history.length && (
          <p className="empty">No watering events yet.</p>
        )}
      </section>
    </>
  )
}