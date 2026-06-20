export default function TierBadge({ tier, size = 'sm' }) {
  const label = tier.charAt(0).toUpperCase() + tier.slice(1)
  const className = `badge badge-${tier.toLowerCase()}`
  return <span className={className}>{label}</span>
}
