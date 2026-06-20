import { useState, useEffect, useRef } from 'react'

export default function CountdownTimer({ deadline, label = 'CLOSES IN', largeSize = false, urgentColor = true }) {
  const [timeLeft, setTimeLeft] = useState(getTimeLeft(deadline))
  const intervalRef = useRef(null)

  useEffect(() => {
    setTimeLeft(getTimeLeft(deadline))
    intervalRef.current = setInterval(() => {
      setTimeLeft(getTimeLeft(deadline))
    }, 1000)
    return () => clearInterval(intervalRef.current)
  }, [deadline])

  const isUrgent = timeLeft.totalSeconds < 3600
  const isCritical = timeLeft.totalSeconds < 600
  const color = urgentColor
    ? (isUrgent ? 'var(--turbo-orange)' : 'var(--polar-white)')
    : 'var(--polar-white)'

  const timeStr = formatTime(timeLeft)

  return (
    <div>
      <p className="text-label" style={{ color: 'var(--stone-grey)', marginBottom: 4 }}>{label}</p>
      <p
        className={`font-mono ${isCritical ? 'animate-pulse' : ''}`}
        style={{
          fontSize: largeSize ? 32 : 28,
          fontWeight: 500,
          letterSpacing: '-0.04em',
          color,
          fontVariantNumeric: 'tabular-nums',
          lineHeight: 1,
          transition: 'color 0.5s ease',
        }}
      >
        {timeLeft.totalSeconds <= 0 ? '00:00:00' : timeStr}
      </p>
    </div>
  )
}

function getTimeLeft(deadline) {
  if (!deadline) return { hours: 0, minutes: 0, seconds: 0, totalSeconds: 0 }
  const now = Date.now()
  const diff = Math.max(0, Math.floor((new Date(deadline) - now) / 1000))
  return {
    hours: Math.floor(diff / 3600),
    minutes: Math.floor((diff % 3600) / 60),
    seconds: diff % 60,
    totalSeconds: diff,
  }
}

function formatTime({ hours, minutes, seconds }) {
  if (hours >= 24) {
    const days = Math.floor(hours / 24)
    const remHours = hours % 24
    return `${days}d ${String(remHours).padStart(2, '0')}h`
  }
  return [hours, minutes, seconds].map(n => String(n).padStart(2, '0')).join(':')
}
