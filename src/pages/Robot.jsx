import { useState } from 'react'
import {
  Bot,
  Wifi,
  WifiOff,
  Play,
  Square,
  Navigation,
  ScanLine,
  Gauge,
  Droplets,
  Pause
} from 'lucide-react'
import { useFlorix } from '../store.jsx'
import { Badge, ago } from '../components/ui.jsx'

const steps = [
  ['moving', 'Moving', Navigation],
  ['scanning', 'Scanning QR', ScanLine],
  ['measuring', 'Measuring', Gauge],
  ['watering', 'Watering', Droplets]
]

export default function Robot() {
  const { robot, rows, requestPatrol } = useFlorix()

  // Which request is being sent right now: '' | 'start' | 'stop'
  const [sending, setSending] = useState('')

  const act = robot.online
    ? (robot.activity || 'idle')
    : 'offline'

  const cur = rows.find(r => r.id === robot.currentPlant)

  const active = robot.patrolActive === true
  const cmd = robot.command

  // A command is pending until the robot acknowledges its timestamp.
  // Numbers are compared so a string value in Firebase can't leave it pending forever.
  const pending =
    Boolean(cmd) && Number(cmd.requestedAt) !== Number(robot.ack)

  const commandName =
    cmd?.action === 'start' ? 'Start' : 'Stop'

  const status = !robot.online
    ? pending
      ? `${commandName} request is pending, but the robot is offline.`
      : `Robot offline. Last reported patrol state: ${active ? 'running' : 'stopped'}.`
    : pending
      ? `${commandName} requested. Waiting for the robot to confirm…`
      : active
        ? 'Patrol running'
        : 'Patrol stopped'

  // Send a patrol request and handle Firebase errors.
  const sendCommand = async action => {
    setSending(action)

    try {
      await requestPatrol(action)
    } catch (err) {
      console.error('Robot command failed:', err)
      alert(`Could not send ${action} request: ${err.message}`)
    } finally {
      setSending('')
    }
  }

  return (
    <>
      <header className="page-head">
        <h1>Robot Control</h1>
        <p>
          Send a Start or Stop request. The robot decides locally
          when and how long to water.
        </p>
      </header>

      <section className="grid two">

        <div className="card robot">

          <div className={`bot ${robot.online ? 'on' : ''}`}>
            <Bot size={44} />
          </div>

          <Badge tone={robot.online ? 'ok' : 'bad'}>
            {robot.online
              ? <><Wifi size={13} /> Connected</>
              : <><WifiOff size={13} /> Disconnected</>}
          </Badge>

          <h2>
            {act[0].toUpperCase() + act.slice(1)}
          </h2>

          <p>
            {cur
              ? `At ${cur.name} (${cur.id})`
              : robot.currentPlant
                ? `At ${robot.currentPlant}`
                : 'No plant selected'}
          </p>

          <small>Last seen {ago(robot.lastSeen)}</small>

          <div className="row">

            <button
              type="button"
              className="btn"
              disabled={
                !robot.online ||
                !rows.length ||
                active ||
                pending ||
                Boolean(sending)
              }
              onClick={() => sendCommand('start')}
            >
              <Play size={17} />
              {sending === 'start' ? 'Sending…' : 'Start patrol'}
            </button>

            {/* Stop stays available while offline so a pending Start can be cancelled. */}
            <button
              type="button"
              className="btn ghost danger"
              disabled={
                (!active && !pending) ||
                Boolean(sending)
              }
              onClick={() => sendCommand('stop')}
            >
              <Square size={17} />
              {sending === 'stop' ? 'Sending…' : 'Stop patrol'}
            </button>

          </div>

          {!rows.length && (
            <small>Add plants before starting a patrol.</small>
          )}

          <small aria-live="polite">
            <Pause size={13} /> {status}
          </small>

        </div>

        <div className="card">

          <h3>Current cycle</h3>

          <ol className="steps">
            {steps.map(([k, label, Icon]) => (
              <li
                key={k}
                className={act === k ? 'now' : ''}
              >
                <Icon size={18} />
                {label}
              </li>
            ))}
          </ol>

          <p className="hint">
            Start and Stop send a request to Firebase.
            The robot runs the motors and pump itself,
            and the website never switches them.
          </p>

        </div>

      </section>
    </>
  )
}