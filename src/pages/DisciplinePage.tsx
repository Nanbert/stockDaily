import { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { Button, Input, Progress, message } from 'antd'
import { todayStr, STORAGE_KEY_COMPLETED, STORAGE_KEY_SKIPPED } from '@/utils/discipline'
import { disciplineStorage, type Discipline } from '@/utils/disciplineStorage'

export default function DisciplinePage() {
  const navigate = useNavigate()
  const [rules, setRules] = useState<Discipline[]>([])
  const [currentIndex, setCurrentIndex] = useState(0)
  const [inputValue, setInputValue] = useState('')
  const [isMatched, setIsMatched] = useState(false)
  const [loaded, setLoaded] = useState(false)

  const enabledRules = rules.filter(r => r.enabled)
  const current = enabledRules[currentIndex]
  const progress = enabledRules.length > 0
    ? Math.round((currentIndex / enabledRules.length) * 100)
    : 100

  // 加载规则
  useEffect(() => {
    setRules(disciplineStorage.getAll())
    setLoaded(true)
  }, [])

  // 检查输入是否完全匹配
  useEffect(() => {
    if (!current) return
    setIsMatched(inputValue === current.content)
  }, [inputValue, current])

  // 页面加载时检查是否已经完成（防止直接访问）
  useEffect(() => {
    if (!loaded) return
    const completed = localStorage.getItem(STORAGE_KEY_COMPLETED)
    const skipped = localStorage.getItem(STORAGE_KEY_SKIPPED)
    const today = todayStr()

    if (completed === today || skipped === today) {
      navigate('/farm', { replace: true })
    }
  }, [navigate, loaded])

  // 没有启用的守则时自动放行
  useEffect(() => {
    if (!loaded) return
    if (enabledRules.length === 0) {
      const completed = localStorage.getItem(STORAGE_KEY_COMPLETED)
      const today = todayStr()
      if (completed !== today) {
        localStorage.setItem(STORAGE_KEY_COMPLETED, today)
        message.info('暂无启用的守则，已自动放行~')
        navigate('/farm', { replace: true })
      }
    }
  }, [navigate, loaded, enabledRules.length])

  const handleNext = () => {
    if (!isMatched) return
    if (currentIndex < enabledRules.length - 1) {
      setCurrentIndex(currentIndex + 1)
      setInputValue('')
    } else {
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

  if (!loaded || enabledRules.length === 0) return null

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
          栽培守则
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
          第 {currentIndex + 1} / {enabledRules.length} 条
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

        <Input
          value={inputValue}
          onChange={(e) => setInputValue(e.target.value)}
          onPressEnter={() => isMatched && handleNext()}
          placeholder="请完整输入上方规则..."
          size="large"
          style={{
            width: '100%',
            fontSize: '15px',
            boxSizing: 'border-box',
          }}
        />

        <div style={{ display: 'flex', gap: '12px', marginTop: '24px' }}>
          <Button
            type="primary"
            disabled={!isMatched}
            onClick={handleNext}
            style={{ flex: 1 }}
          >
            {currentIndex < enabledRules.length - 1 ? '确认并继续' : '完成'}
          </Button>
          <Button onClick={handleSkip}>跳过</Button>
        </div>
      </div>
    </div>
  )
}
