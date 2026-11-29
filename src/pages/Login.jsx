import { useState } from 'react'
import { Leaf, Mail, Lock, User, Eye, EyeOff, AlertCircle, CheckCircle2, ArrowLeft } from 'lucide-react'
import { useAuth } from '../auth.jsx'

const messages = {
  'auth/invalid-credential': 'Email or password is incorrect.',
  'auth/user-not-found': 'Email or password is incorrect.',
  'auth/wrong-password': 'Email or password is incorrect.',
  'auth/email-already-in-use': 'An account with this email already exists. Try logging in.',
  'auth/weak-password': 'Use a password with at least 6 characters.',
  'auth/invalid-email': 'Enter a valid email address.',
  'auth/too-many-requests': 'Too many attempts. Wait a few minutes and try again.',
  'auth/network-request-failed': 'No connection. Check your internet and try again.',
}

const titles = { login: 'Welcome back', register: 'Create your account', reset: 'Reset your password' }
const subtitles = {
  login: 'Log in to check on your plants.',
  register: 'Register to start caring for your plants.',
  reset: 'Enter your email and we will send you a reset link.',
}
const buttons = { login: 'Log in', register: 'Create account', reset: 'Send reset link' }

// One leaf of the illustration, fanned out from the pot.
const Frond = ({ r, s, fill, vein }) => (
  <g transform={`translate(300 462) rotate(${r}) scale(${s})`}>
    <path d="M0 0C-44-60-34-160 0-250 34-160 44-60 0 0Z" fill={fill} />
    <path d="M0-8V-232M0-70-16-96M0-70 16-96M0-120-17-148M0-120 17-148M0-170-12-194M0-170 12-194"
      stroke={vein} strokeWidth="1.6" strokeLinecap="round" fill="none" opacity=".4" />
  </g>
)

function Botanical() {
  return (
    <svg className="lg-art" viewBox="0 0 600 560" preserveAspectRatio="xMidYMax slice" aria-hidden="true" focusable="false">
      <circle cx="430" cy="190" r="170" fill="#f6f3e8" opacity=".08" />
      <circle cx="430" cy="190" r="105" fill="#f6f3e8" opacity=".09" />
      {/* hanging vine */}
      <path d="M520 0C510 70 540 120 515 210" stroke="#cfe3cc" strokeWidth="2" fill="none" opacity=".55" />
      {[[512, 50, -20], [532, 95, 25], [524, 140, -25], [516, 185, 20]].map(([x, y, r], i) => (
        <ellipse key={i} cx={x} cy={y} rx="16" ry="9" transform={`rotate(${r} ${x} ${y})`} fill="#cfe3cc" opacity=".5" />
      ))}
      {/* leaves, back to front */}
      {[[-64, 1.2], [64, 1.15], [-24, 1.45], [28, 1.4]].map(([r, s]) => <Frond key={`b${r}`} r={r} s={s} fill="#2c5039" vein="#cfe3cc" />)}
      {[[-80, .85], [-40, 1.1], [2, 1.38], [42, 1.12], [80, .88]].map(([r, s]) => <Frond key={`m${r}`} r={r} s={s} fill="#5f8a69" vein="#e6f0e3" />)}
      {[[-58, .78], [-18, .95], [20, 1], [58, .8]].map(([r, s]) => <Frond key={`f${r}`} r={r} s={s} fill="#a9cba9" vein="#355843" />)}
      {/* pot */}
      <ellipse cx="300" cy="556" rx="112" ry="8" fill="#000" opacity=".12" />
      <path d="M236 466h128l-14 84H250z" fill="#efe8d4" />
      <rect x="228" y="452" width="144" height="22" rx="8" fill="#f6f0de" />
      <rect x="244" y="500" width="112" height="8" rx="4" fill="#a9cba9" opacity=".7" />
    </svg>
  )
}

function Field({ id, label, icon: Icon, children }) {
  return (
    <div className="lg-field">
      <label htmlFor={id}>{label}</label>
      <div className="lg-input"><Icon size={18} aria-hidden="true" />{children}</div>
    </div>
  )
}

export default function Login() {
  const { login, register, reset } = useAuth()
  const [mode, setMode] = useState('login') // login | register | reset
  const [f, setF] = useState({ name: '', email: '', password: '', confirm: '' })
  const [msg, setMsg] = useState({ type: '', text: '' })
  const [busy, setBusy] = useState(false)
  const [show, setShow] = useState(false)
  const set = k => e => setF({ ...f, [k]: e.target.value })
  const go = m => { setMode(m); setMsg({ type: '', text: '' }) }

  const submit = async e => {
    e.preventDefault(); setMsg({ type: '', text: '' })
    if (mode === 'register' && f.password !== f.confirm) return setMsg({ type: 'bad', text: 'Passwords do not match.' })
    setBusy(true)
    try {
      if (mode === 'login') await login(f.email, f.password)
      else if (mode === 'register') await register(f.name, f.email, f.password)
      else { await reset(f.email); setMsg({ type: 'ok', text: 'If an account exists for this email, a reset link has been sent.' }) }
    } catch (err) {
      setMsg({ type: 'bad', text: messages[err.code] || 'Something went wrong. Try again.' })
    }
    setBusy(false)
  }

  return (
    <div className="lg">
      <aside className="lg-hero">
        <Botanical />
        <div className="lg-brand"><Leaf size={26} /><span>Florix</span></div>
        <div className="lg-copy">
          <p className="lg-headline">Every plant, watered when it needs it.</p>
          <p className="lg-lede">Register your plants, follow their soil moisture, and let your robot handle the rest.</p>
        </div>
      </aside>

      <div className="lg-main">
        <div className="lg-wrap">
          <div className="lg-card">
            <h1>{titles[mode]}</h1>
            <p className="lg-sub">{subtitles[mode]}</p>

            <form className="lg-form" key={mode} onSubmit={submit}>
              {mode === 'register' && (
                <Field id="lg-name" label="Name" icon={User}>
                  <input id="lg-name" value={f.name} onChange={set('name')} autoComplete="name" placeholder="Your name" />
                </Field>
              )}
              <Field id="lg-email" label="Email" icon={Mail}>
                <input id="lg-email" type="email" required value={f.email} onChange={set('email')} autoComplete="email" placeholder="you@example.com" />
              </Field>
              {mode !== 'reset' && (
                <Field id="lg-password" label="Password" icon={Lock}>
                  <input id="lg-password" type={show ? 'text' : 'password'} required minLength={6} value={f.password}
                    onChange={set('password')} autoComplete={mode === 'login' ? 'current-password' : 'new-password'} placeholder="At least 6 characters" />
                  <button type="button" className="lg-eye" onClick={() => setShow(s => !s)}
                    aria-label={show ? 'Hide password' : 'Show password'} aria-pressed={show}>
                    {show ? <EyeOff size={18} /> : <Eye size={18} />}
                  </button>
                </Field>
              )}
              {mode === 'register' && (
                <Field id="lg-confirm" label="Confirm password" icon={Lock}>
                  <input id="lg-confirm" type={show ? 'text' : 'password'} required value={f.confirm}
                    onChange={set('confirm')} autoComplete="new-password" placeholder="Repeat your password" />
                </Field>
              )}

              {msg.text && (
                <p className={`lg-msg ${msg.type}`} role={msg.type === 'bad' ? 'alert' : 'status'}>
                  {msg.type === 'bad' ? <AlertCircle size={18} /> : <CheckCircle2 size={18} />}
                  <span>{msg.text}</span>
                </p>
              )}

              <button className="lg-submit" disabled={busy}>
                {busy && <span className="lg-spin" aria-hidden="true" />}
                {busy ? 'Please wait…' : buttons[mode]}
              </button>
            </form>

            <div className={`lg-links ${mode === 'login' ? '' : 'center'}`}>
              {mode === 'login' && <>
                <button type="button" onClick={() => go('reset')}>Forgot password?</button>
                <button type="button" onClick={() => go('register')}>Create an account</button>
              </>}
              {mode !== 'login' && (
                <button type="button" onClick={() => go('login')}><ArrowLeft size={16} />Back to log in</button>
              )}
            </div>
          </div>
          <p className="lg-note">Your plants and readings are private to your account.</p>
        </div>
      </div>
    </div>
  )
}