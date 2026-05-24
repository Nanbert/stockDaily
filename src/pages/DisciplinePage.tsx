import { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { Button, Progress, message } from 'antd'
import disciplines from '@/data/disciplines.json'

interface Discipline {
  id: string
  content: string
  enabled: boolean
}

const enabledDisciplines = (disciplines as Discipline[]).filter(d => d.enabled)

const STORAGE_KEY_COMPLETED = 'discipline_completed_date'
const STORAGE_KEY_SKIPPED = 'discipline_skip_date'

const todayStr = () => new Date().toISOString().slice(0, 10)

export default function DisciplinePage() {
  const navigate = useNavigate()
  const [currentIndex, setCurrentIndex] = useState(0)
  const [inputValue, setInputValue] = useState('')
  const [isMatched, setIsMatched] = useState(false)

  const current = enabledDisciplines[currentIndex]
  const progress = enabledDisciplines.length > 0
    ? Math.round((currentIndex / enabledDisciplines.length) * 100)
    : 100

  // 检查输入是否完全匹配
  useEffect(() => {
    if (!current) return
    setIsMatched(inputValue === current.content)
  }, [inputValue, current])

  // 页面加载时检查是否已经完成（防止直接访问）
  useEffect(() => {
    const completed = localStorage.getItem(STORAGE_KEY_COMPLETED)
    const skipped = localStorage.getItem(STORAGE_KEY_SKIPPED)
    const today = todayStr()

    if (completed === today || skipped === today) {
      navigate('/farm', { replace: true })
    }
  }, [navigate])

  const handleNext = () => {
    if (!isMatched) return
    if (currentIndex < enabledDisciplines.length - 1) {
      setCurrentIndex(currentIndex + 1)
      setInputValue('')
    } else {
      // 全部完成
      localStorage.setItem(STORAGE_KEY_COMPLETED, todayStr())
      message.success('栽培守则输入完成！')
      navigate('/farm', { replace: true })
    }
  }

  const handleSkip = () => {
    const skipped = localStorage.getItem(STORAGE_KEY_SKIPPED)
    const today = todayStr()

    if (skipped === today) {
      message.warning('今天已经跳过一次了，明天再说吧！')
      return
    }

    localStorage.setItem(STORAGE_KEY_SKIPPED, today)
    message.info('已跳过，下次启动仍需完成哦~')
    navigate('/farm', { replace: true })
  }

  if (enabledDisciplines.length === 0) {
    // 没有规则，直接放行
    localStorage.setItem(STORAGE_KEY_COMPLETED, todayStr())
    navigate('/farm', { replace: true })
    return null
  }

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        background: 'linear-gradient(135deg, #f5f7fa 0%, #c3cfe2 100%)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        zIndex: 9999,
      }}
    >
      <div
        style={{
          background: '#fff',
          borderRadius: '16px',
          padding: '40px',
          maxWidth: '600px',
          width: '90%',
          boxShadow: '0 8px 32px rgba(0,0,0,0.1)',
        }}
      >
        <h2 style={{ marginBottom: '8px', fontSize: '24px', textAlign: 'center' }}>
          🪴 栽培守则
        </h2>
        <p style={{ color: '#999', textAlign: 'center', marginBottom: '24px', fontSize: '13px' }}>
          请逐条输入交易纪律，强化心理约束
        </p>

        <Progress
          percent={progress}
          showInfo={false}
          strokeColor={{ '0%': '#52c41a', '100%': '#73d13d' }}
          style={{ marginBottom: '24px' }}
        />

        <div style={{ marginBottom: '16px', fontSize: '13px', color: '#666' }}>
          第 {currentIndex + 1} / {enabledDisciplines.length} 条
        </div>

        <div
          style={{
            background: '#f0f5ff',
            borderRadius: '8px',
            padding: '16px',
            marginBottom: '20px',
            fontSize: '16px',
            lineHeight: '1.8',
            fontWeight: 'bold',
            color: '#1d3557',
          }}
        >
          {current.content}
        </div>

        <input
          type="text"
          value={inputValue}
          onChange={(e) => setInputValue(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && isMatched) handleNext()
          }}
          placeholder="请完整输入上方规则..."
          style={{
            width: '100%',
            padding: '12px 16px',
            fontSize: '15px',
            border: isMatched ? '2px solid #52c41a' : '2px solid #d9d9d9',
            borderRadius: '8px',
            outline: 'none',
            boxSizing: 'border-box',
            transition: 'border-color 0.2s',
          }}
        />

        <div style={{ display: 'flex', gap: '12px', marginTop: '24px' }}>
          <Button
            type="primary"
            disabled={!isMatched}
            onClick={handleNext}
            style={{ flex: 1 }}
          >
            {currentIndex < enabledDisciplines.length - 1 ? '确认并继续' : '完成'}
          </Button>
          <Button onClick={handleSkip}>跳过</Button>
        </div>
      </div>
    </div>
  )
}
