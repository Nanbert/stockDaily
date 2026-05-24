export const STORAGE_KEY_COMPLETED = 'discipline_completed_date'
export const STORAGE_KEY_SKIPPED = 'discipline_skip_date'

export const todayStr = () => {
  const d = new Date()
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}
