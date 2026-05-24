# 栽培守则 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 在智慧农场新增"🪴 栽培守则"交易纪律模块，应用启动时路由级拦截强制逐条打字输入纪律规则。

**Architecture:** 通过 localStorage 跟踪每日完成/跳过状态，React Router 的 `DisciplineGuard` 组件拦截未完成的启动访问，独立的 `/discipline` 路由渲染全屏逐条打字输入页，FarmPage 内新增卡片展示规则列表。配置文件使用 JSON 数组存储在 `src/data/disciplines.json`。

**Tech Stack:** React, TypeScript, React Router (HashRouter), Ant Design, Zustand (不需要新 store，localStorage 足够)

---

### Task 1: 创建纪律配置文件

**Files:**
- Create: `src/data/disciplines.json`

- [ ] **Step 1: 创建 disciplines.json**

```json
[
  { "id": "rule_1", "content": "持仓必须满70天才能卖出", "enabled": true }
]
```

创建文件包含一条示例规则（用户后续可自行添加更多）。

- [ ] **Step 2: Commit**

```bash
git add src/data/disciplines.json
git commit -m "feat: 添加栽培守则纪律配置文件"
```

---

### Task 2: 创建纪律输入页面

**Files:**
- Create: `src/pages/DisciplinePage.tsx`

- [ ] **Step 1: 创建 DisciplinePage 组件**

创建 `src/pages/DisciplinePage.tsx`：

```tsx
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
```

- [ ] **Step 2: Commit**

```bash
git add src/pages/DisciplinePage.tsx
git commit -m "feat: 创建栽培守则纪律输入页面"
```

---

### Task 3: 创建路由守卫组件

**Files:**
- Create: `src/components/DisciplineGuard.tsx`

- [ ] **Step 1: 创建 DisciplineGuard 组件**

创建 `src/components/DisciplineGuard.tsx`：

```tsx
import { useEffect, useState } from 'react'
import { useNavigate, useLocation } from 'react-router-dom'

const STORAGE_KEY_COMPLETED = 'discipline_completed_date'
const STORAGE_KEY_SKIPPED = 'discipline_skip_date'

const todayStr = () => new Date().toISOString().slice(0, 10)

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
```

- [ ] **Step 2: Commit**

```bash
git add src/components/DisciplineGuard.tsx
git commit -m "feat: 创建栽培守则路由守卫组件"
```

---

### Task 4: 集成路由

**Files:**
- Modify: `src/App.tsx`

- [ ] **Step 1: 在 App.tsx 中注册路由和守卫**

修改 `src/App.tsx`，添加 DisciplinePage 导入、`/discipline` 路由，并用 DisciplineGuard 包裹所有路由：

```tsx
import { HashRouter as Router, Routes, Route } from 'react-router-dom'
import { ConfigProvider } from 'antd'
import zhCN from 'antd/locale/zh_CN'
import { useEffect } from 'react'
import Layout from '@/components/layout'
import Dashboard from '@/pages/Dashboard'
import TradeList from '@/pages/TradeList'
import PositionList from '@/pages/PositionList'
import Statistics from '@/pages/Statistics'
import TAnalysis from '@/pages/TAnalysis'
import SignalTracker from '@/pages/SignalTracker'
import Settings from '@/pages/Settings'
import ClosedTradeList from '@/pages/ClosedTradeList'
import ClosedTradeDetail from '@/pages/ClosedTradeDetail'
import TradeJournal from '@/pages/TradeJournal'
import StrategyScreener from '@/pages/StrategyScreener'
import FarmPage from '@/pages/FarmPage'
import DisciplinePage from '@/pages/DisciplinePage'
import TMonitorWidget from '@/components/TMonitorWidget'
import DisciplineGuard from '@/components/DisciplineGuard'
import { useGameSettings } from '@/store/gameSettingsStore'

function App() {
  const tBirdEnabled = useGameSettings(s => s.tBirdEnabled)
  const settingsLoaded = useGameSettings(s => s.loaded)
  const loadSettings = useGameSettings(s => s.load)

  useEffect(() => {
    if (!settingsLoaded) {
      loadSettings()
    }
  }, [settingsLoaded, loadSettings])

  return (
    <ConfigProvider locale={zhCN} theme={{ token: { colorPrimary: '#1890ff' } }}>
      <Router>
        <Layout>
          <DisciplineGuard>
            <Routes>
              <Route path="/" element={<Dashboard />} />
              <Route path="/trades" element={<TradeList />} />
              <Route path="/positions" element={<PositionList />} />
              <Route path="/closed-trades" element={<ClosedTradeList />} />
              <Route path="/closed-trades/:id" element={<ClosedTradeDetail />} />
              <Route path="/statistics" element={<Statistics />} />
              <Route path="/t-analysis" element={<TAnalysis />} />
              <Route path="/signals" element={<SignalTracker />} />
              <Route path="/journal" element={<TradeJournal />} />
              <Route path="/strategy-screener" element={<StrategyScreener />} />
              <Route path="/farm" element={<FarmPage />} />
              <Route path="/settings" element={<Settings />} />
            </Routes>
          </DisciplineGuard>
          <Routes>
            <Route path="/discipline" element={<DisciplinePage />} />
          </Routes>
        </Layout>
        {tBirdEnabled && <TMonitorWidget />}
      </Router>
    </ConfigProvider>
  )
}

export default App
```

注意：`/discipline` 路由放在 DisciplineGuard 之外，这样即使未通过守卫也能访问。

- [ ] **Step 2: 验证编译**

```bash
npm run build
```

Expected: 无错误

- [ ] **Step 3: Commit**

```bash
git add src/App.tsx
git commit -m "feat: 集成栽培守则路由和守卫"
```

---

### Task 5: 在智慧农场添加栽培守则卡片

**Files:**
- Modify: `src/pages/FarmPage.tsx`

- [ ] **Step 1: 在 FarmPage 中添加栽培守则卡片**

在 `src/pages/FarmPage.tsx` 中，在 T仔的智慧罐子 Card 之后、RegretHistoryTable 之前，添加新的栽培守则卡片。

在文件顶部添加 import：

```tsx
import disciplines from '@/data/disciplines.json'
```

在组件内部添加 enabled 规则的处理（在现有的 state 声明区域之后，比如 `const prices = usePriceStore(...)` 之后）：

```tsx
  const enabledDisciplines = (disciplines as Array<{ id: string; content: string; enabled: boolean }>).filter(d => d.enabled)
```

在 JSX 中，找到 T仔的智慧罐子 Card 的结束标签 `</Card>` 后面（约第 548 行），添加新卡片：

```tsx
      {/* 栽培守则 */}
      <Card
        title="🪴 栽培守则"
        extra={
          <span style={{ color: '#999', fontSize: '12px' }}>
            共 {enabledDisciplines.length} 条
          </span>
        }
        style={{ marginTop: 24 }}
      >
        {enabledDisciplines.length === 0 ? (
          <div style={{ textAlign: 'center', padding: '20px', color: '#999', fontSize: '13px' }}>
            暂无栽培守则，请在 src/data/disciplines.json 中添加你的交易纪律！
          </div>
        ) : (
          <Row gutter={[12, 12]}>
            {enabledDisciplines.map((rule) => (
              <Col span={12} key={rule.id}>
                <div
                  style={{
                    padding: '12px 16px',
                    background: '#f6ffed',
                    borderRadius: '8px',
                    border: '1px solid #b7eb8f',
                    fontSize: '13px',
                    lineHeight: '1.6',
                  }}
                >
                  {rule.content}
                </div>
              </Col>
            ))}
          </Row>
        )}
      </Card>
```

- [ ] **Step 2: 验证编译**

```bash
npm run build
```

Expected: 无错误

- [ ] **Step 3: Commit**

```bash
git add src/pages/FarmPage.tsx
git commit -m "feat: 智慧农场新增栽培守则卡片"
```

---

### Task 6: 端到端测试与验证

**Files:**
- 无文件变更

- [ ] **Step 1: 启动开发服务器**

```bash
npm run tauri dev
```

- [ ] **Step 2: 验证路由守卫**

手动验证以下场景：
1. 首次访问（清除 localStorage 后）应该被拦截到 `/discipline`
2. 输入示例规则后点击"完成"，应该进入 `/farm`
3. 刷新页面，不应该再次被拦截（今日已完成）
4. 点击"跳过"后进入 `/farm`，刷新页面不应再次拦截
5. 如果直接访问 `/discipline` 且今日已完成，应自动跳转回 `/farm`

- [ ] **Step 3: 验证栽培守则卡片**

1. 进入 `/farm` 页面，应该看到"🪴 栽培守则"卡片
2. 卡片中显示 enabled 的规则列表
3. 样式与农场风格统一

- [ ] **Step 4: 添加更多规则验证多条目流程**

临时修改 `src/data/disciplines.json`，添加 2-3 条规则，验证逐条输入流程是否正常工作。完成后还原。
