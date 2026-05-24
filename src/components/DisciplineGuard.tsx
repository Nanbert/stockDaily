import { useEffect, useState } from 'react'
import { useNavigate, useLocation } from 'react-router-dom'
import { todayStr, STORAGE_KEY_COMPLETED, STORAGE_KEY_SKIPPED } from '@/utils/discipline'

interface Props {
  children: React.ReactNode
}

export default function DisciplineGuard({ children }: Props) {
  const navigate = useNavigate()
  const location = useLocation()
  const [checked, setChecked] = useState(false)

  useEffect(() => {
    // 已经在纪律页面，不需要拦截
    if (location.pathname === '/discipline') {
      setChecked(true)
      return
    }

    const completed = localStorage.getItem(STORAGE_KEY_COMPLETED)
    const skipped = localStorage.getItem(STORAGE_KEY_SKIPPED)
    const today = todayStr()

    if (completed === today || skipped === today) {
      // 今日已完成或已跳过，放行
      setChecked(true)
    } else {
      // 需要输入纪律，拦截到 /discipline
      navigate('/discipline', { replace: true })
    }
  }, [navigate, location.pathname])

  if (!checked) return null

  return <>{children}</>
}
