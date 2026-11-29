import { useState, useEffect } from 'react'
import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip,
  ReferenceLine,
  ResponsiveContainer,
  CartesianGrid
} from 'recharts'
import { useFlorix } from '../store.jsx'
import { Badge, PlantArt, Moisture, Empty, ago } from '../components/ui.jsx'

const MAX_CHART_POINTS = 200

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

const formatTime = ts =>
  new Date(ts).toLocaleString([], {
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit'
  })

export default function Monitoring() {
  const { rows, moistureSeries, demo } = useFlorix()

  const [sel, setSel] = useState('')

  // Automatically select the first plant if the previous selection
  // is no longer available.
  useEffect(() => {
    if (!rows.find(r => r.id === sel)) {
      setSel(rows[0]?.id || '')
    }
  }, [rows, sel])

  const p = rows.find(r => r.id === sel)

  // Prepare moisture history for the chart.
  // Invalid or incomplete readings are ignored, and only the most
  // recent readings are drawn.
  const data = p
    ? moistureSeries(p.id)
        .flatMap(d => {
          const ts = toNumber(d.ts)
          const moisture = toNumber(d.moisture)

          if (ts === null || moisture === null) return []

          return [{
            timestamp: ts,
            moisture: Math.max(0, Math.min(100, moisture))
          }]
        })
        .slice(-MAX_CHART_POINTS)
    : []

  const thresholdValue = toNumber(p?.threshold)

  return (
    <>
      <header className="page-head">
        <h1>Live Monitoring</h1>
        <p>
          Updates automatically when the robot uploads a new reading.
          {demo && ' (Simulated values.)'}
        </p>
      </header>

      {!rows.length && (
        <Empty>No plants to monitor yet.</Empty>
      )}

      <section className="grid plants">
        {rows.map(r => {
          const m = toNumber(r.live?.moisture)
          const threshold = toNumber(r.threshold)
          const w = r.live?.wateringStatus
          const voltage = r.live?.sensor?.voltage

          const needsWater =
            m !== null &&
            threshold !== null &&
            m < threshold

          const wateringLabel =
            w === 'watering'
              ? 'In progress'
              : w === 'watered'
                ? 'Just watered'
                : w === 'idle' || !w
                  ? 'Idle'
                  : String(w)

          return (
            <article
              key={r.id}
              className={`card mon ${sel === r.id ? 'sel' : ''}`}
              onClick={() => setSel(r.id)}
              tabIndex={0}
              aria-current={sel === r.id ? 'true' : undefined}
              onKeyDown={e => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault()
                  setSel(r.id)
                }
              }}
            >
              <div className="between">
                <div className="who">
                  <PlantArt
                    id={r.id}
                    photoURL={r.photoURL}
                    className="thumb"
                  />

                  <div>
                    <b>{r.name}</b>
                    <small>{r.id}</small>
                  </div>
                </div>

                <Badge
                  tone={
                    m === null
                      ? 'muted'
                      : needsWater
                        ? 'warn'
                        : 'ok'
                  }
                >
                  {m === null
                    ? 'No data'
                    : needsWater
                      ? 'Needs water'
                      : 'Healthy'}
                </Badge>
              </div>

              <div className="big">
                {m === null ? '-' : m}
                <span>%</span>
              </div>

              <Moisture
                value={m}
                threshold={threshold}
              />

              <dl>
                <div>
                  <dt>Watering</dt>
                  <dd>{wateringLabel}</dd>
                </div>

                <div>
                  <dt>Last checked</dt>
                  <dd>{ago(r.live?.lastChecked)}</dd>
                </div>

                <div>
                  <dt>Raw ADC</dt>
                  <dd>{r.live?.sensor?.rawADC ?? '-'}</dd>
                </div>

                <div>
                  <dt>Sensor volts</dt>
                  <dd>{voltage != null ? `${voltage} V` : '-'}</dd>
                </div>

                {r.live?.temperature != null && (
                  <div>
                    <dt>Temperature</dt>
                    <dd>{r.live.temperature} °C</dd>
                  </div>
                )}

                {r.live?.humidity != null && (
                  <div>
                    <dt>Humidity</dt>
                    <dd>{r.live.humidity}%</dd>
                  </div>
                )}

                {r.live?.light != null && (
                  <div>
                    <dt>Light</dt>
                    <dd>{r.live.light}</dd>
                  </div>
                )}
              </dl>
            </article>
          )
        })}
      </section>

      {p && (
        <section className="card chart">
          <div className="between">
            <h3>Moisture history · {p.name}</h3>

            <small>
              Dashed line = watering threshold
              {thresholdValue !== null
                ? ` (${thresholdValue}%)`
                : ''}
            </small>
          </div>

          {data.length ? (
            <ResponsiveContainer width="100%" height={260}>
              <AreaChart
                data={data}
                margin={{
                  top: 10,
                  right: 12,
                  left: -18,
                  bottom: 0
                }}
              >
                <defs>
                  <linearGradient
                    id="monitoringMoistureGradient"
                    x1="0"
                    y1="0"
                    x2="0"
                    y2="1"
                  >
                    <stop
                      offset="0%"
                      stopColor="#7c9a82"
                      stopOpacity=".55"
                    />
                    <stop
                      offset="100%"
                      stopColor="#7c9a82"
                      stopOpacity="0"
                    />
                  </linearGradient>
                </defs>

                <CartesianGrid
                  stroke="#e3ece0"
                  vertical={false}
                />

                <XAxis
                  dataKey="timestamp"
                  type="number"
                  scale="time"
                  domain={['dataMin', 'dataMax']}
                  tickFormatter={formatTime}
                  tick={{ fontSize: 12 }}
                  tickLine={false}
                  axisLine={false}
                  minTickGap={40}
                />

                <YAxis
                  domain={[0, 100]}
                  tick={{ fontSize: 12 }}
                  tickLine={false}
                  axisLine={false}
                  unit="%"
                />

                <Tooltip
                  formatter={v => [`${v}%`, 'Moisture']}
                  labelFormatter={t => formatTime(t)}
                />

                {thresholdValue !== null && (
                  <ReferenceLine
                    y={thresholdValue}
                    stroke="#c4793a"
                    strokeDasharray="5 4"
                  />
                )}

                <Area
                  type="monotone"
                  dataKey="moisture"
                  stroke="#5f8467"
                  strokeWidth={2.5}
                  fill="url(#monitoringMoistureGradient)"
                />
              </AreaChart>
            </ResponsiveContainer>
          ) : (
            <Empty>
              No valid moisture readings uploaded for this plant yet.
            </Empty>
          )}
        </section>
      )}
    </>
  )
}