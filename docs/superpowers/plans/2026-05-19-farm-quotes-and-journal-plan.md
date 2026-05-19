# 农场增强：交易日志簿 + T仔智慧罐子 + 悬浮窗quote 实现计划

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 在农场页面中嵌入交易日志簿和 quote 管理，并通过 T仔悬浮窗随机展示 quote 提醒。

**Architecture:** 新增 `quotes` 表存储投资格言，后端提供 CRUD 命令 + 随机抽取接口；前端在 FarmPage 中嵌入智慧罐子（quote管理）和种植手札（日志簿）子组件；T仔悬浮窗新增用户活跃检测和 quote 气泡展示逻辑。

**Tech Stack:** Rust (Tauri v2, SQLx, SQLite), React + TypeScript, Ant Design, Zustand

---

## 文件变更清单

| 操作 | 文件 | 职责 |
|------|------|------|
| 新建 | `src-tauri/migrations/0017_add_quotes.sql` | quotes 表 + 默认数据 |
| 新建 | `src-tauri/src/commands/quote.rs` | Quote CRUD 命令 |
| 新建 | `src/api/quote.ts` | 前端 quote API 封装 |
| 修改 | `src-tauri/src/commands/mod.rs` | 导出 quote 模块 |
| 修改 | `src-tauri/src/db/models.rs` | 新增 Quote 结构体 |
| 修改 | `src-tauri/src/db/queries.rs` | 新增 quote SQL 常量 |
| 修改 | `src-tauri/src/main.rs` | 注册 quote 命令 |
| 修改 | `src/api/index.ts` | 导出 quoteApi |
| 修改 | `src/pages/FarmPage.tsx` | 嵌入智慧罐子和种植手札 |
| 修改 | `src/components/TMonitorWidget.tsx` | quote 气泡 + 用户活跃检测 |

---

## Task 1: 数据库迁移 — 创建 quotes 表

**Files:**
- Create: `src-tauri/migrations/0017_add_quotes.sql`

- [ ] **Step 1: 创建迁移文件**

```sql
-- 0017_add_quotes.sql
-- T仔智慧罐子：投资格言存储

CREATE TABLE IF NOT EXISTS quotes (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    content TEXT NOT NULL,
    is_active INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- 预置默认 quote
INSERT INTO quotes (content) VALUES
    ('永远不要预测走势'),
    ('截断亏损，让利润奔跑'),
    ('市场永远是对的，错的只有你自己'),
    ('别人贪婪我恐惧，别人恐惧我贪婪'),
    ('耐心是投资者最好的朋友');
```

- [ ] **Step 2: 验证迁移语法**

```bash
# 检查 SQL 文件是否存在且语法正确
cat src-tauri/migrations/0017_add_quotes.sql
```

- [ ] **Step 3: 提交**

```bash
git add src-tauri/migrations/0017_add_quotes.sql
git commit -m "feat: 添加 quotes 表迁移 + 预置默认投资格言"
```

---

## Task 2: 后端模型 — Quote 结构体

**Files:**
- Modify: `src-tauri/src/db/models.rs`

- [ ] **Step 1: 在 models.rs 末尾（`TRegret` 和 `TreeState` 之后）添加 Quote 结构体**

在文件末尾添加：

```rust
// ========== Quote 系统 ==========

#[derive(Debug, Clone, Serialize, Deserialize, FromRow, Type)]
#[serde(rename_all = "snake_case")]
pub struct Quote {
    pub id: i64,
    pub content: String,
    pub is_active: bool,
    pub created_at: String,
}
```

- [ ] **Step 2: 提交**

```bash
git add src-tauri/src/db/models.rs
git commit -m "feat: 添加 Quote 数据模型"
```

---

## Task 3: 后端查询 — quote SQL 常量

**Files:**
- Modify: `src-tauri/src/db/queries.rs`

- [ ] **Step 1: 在 queries.rs 末尾添加 quote 相关 SQL 常量**

在文件末尾（第 102 行之后）追加：

```rust
// ========== quotes 表 ==========

pub const SQL_GET_ACTIVE_QUOTES: &str = r#"
    SELECT id, content, is_active, created_at
    FROM quotes WHERE is_active = 1 ORDER BY created_at ASC
"#;

pub const SQL_GET_RANDOM_QUOTE: &str = r#"
    SELECT id, content, is_active, created_at
    FROM quotes WHERE is_active = 1 ORDER BY RANDOM() LIMIT 1
"#;

pub const SQL_CREATE_QUOTE: &str = r#"
    INSERT INTO quotes (content) VALUES (?)
    RETURNING id, content, is_active, created_at
"#;

pub const SQL_DELETE_QUOTE: &str = r#"
    UPDATE quotes SET is_active = 0 WHERE id = ?
"#;
```

- [ ] **Step 2: 提交**

```bash
git add src-tauri/src/db/queries.rs
git commit -m "feat: 添加 quote 相关 SQL 查询常量"
```

---

## Task 4: 后端命令 — quote CRUD

**Files:**
- Create: `src-tauri/src/commands/quote.rs`
- Modify: `src-tauri/src/commands/mod.rs`

- [ ] **Step 1: 创建 quote.rs 命令文件**

```rust
//! Quote 相关命令（T仔智慧罐子）

use crate::db::models::Quote;
use crate::db::queries::*;
use crate::db::get_db_pool;
use crate::utils::error::Result;

/// 获取所有 active quote
#[tauri::command]
pub async fn get_quotes() -> Result<Vec<Quote>> {
    let pool = get_db_pool()?;
    sqlx::query_as(SQL_GET_ACTIVE_QUOTES)
        .fetch_all(&pool)
        .await
        .map_err(|e| e.into())
}

/// 随机获取一条 active quote
#[tauri::command]
pub async fn get_random_quote() -> Result<Option<Quote>> {
    let pool = get_db_pool()?;
    sqlx::query_as(SQL_GET_RANDOM_QUOTE)
        .fetch_optional(&pool)
        .await
        .map_err(|e| e.into())
}

/// 新增 quote
#[tauri::command]
pub async fn create_quote(content: String) -> Result<Quote> {
    let pool = get_db_pool()?;
    sqlx::query_as(SQL_CREATE_QUOTE)
        .bind(&content)
        .fetch_one(&pool)
        .await
        .map_err(|e| e.into())
}

/// 删除 quote（软删除）
#[tauri::command]
pub async fn delete_quote(id: i64) -> Result<()> {
    let pool = get_db_pool()?;
    sqlx::query(SQL_DELETE_QUOTE)
        .bind(id)
        .execute(&pool)
        .await?;
    Ok(())
}
```

- [ ] **Step 2: 在 commands/mod.rs 中添加模块导出**

在 `pub mod t_monitor;` 之后添加：

```rust
pub mod quote;
```

- [ ] **Step 3: 提交**

```bash
git add src-tauri/src/commands/quote.rs src-tauri/src/commands/mod.rs
git commit -m "feat: 添加 quote CRUD 命令（get_quotes, get_random_quote, create_quote, delete_quote）"
```

---

## Task 5: 后端命令注册 — main.rs

**Files:**
- Modify: `src-tauri/src/main.rs`

- [ ] **Step 1: 在 invoke_handler 中注册 quote 命令**

在 `commands::t_monitor::t_monitor_clear_all,` 之后、`]` 之前添加：

```rust
            commands::quote::get_quotes,
            commands::quote::get_random_quote,
            commands::quote::create_quote,
            commands::quote::delete_quote,
```

- [ ] **Step 2: 验证编译通过**

```bash
cd src-tauri && cargo check 2>&1 | tail -20
```

Expected: 无错误输出。如果有编译错误，修复后再提交。

- [ ] **Step 3: 提交**

```bash
git add src-tauri/src/main.rs
git commit -m "feat: 注册 quote 命令到 Tauri invoke_handler"
```

---

## Task 6: 前端 API 封装 — quoteApi

**Files:**
- Create: `src/api/quote.ts`
- Modify: `src/api/index.ts`

- [ ] **Step 1: 创建 quote.ts**

```typescript
import { callApi } from './client'

export interface Quote {
  id: number
  content: string
  isActive: boolean
  createdAt: string
}

export const quoteApi = {
  /** 获取所有 active quote */
  getQuotes(): Promise<Quote[]> {
    return callApi('get_quotes')
  },

  /** 随机获取一条 active quote */
  getRandomQuote(): Promise<Quote | null> {
    return callApi('get_random_quote')
  },

  /** 新增 quote */
  createQuote(content: string): Promise<void> {
    return callApi('create_quote', { content })
  },

  /** 删除 quote（软删除） */
  deleteQuote(id: number): Promise<void> {
    return callApi('delete_quote', { id })
  },
}
```

- [ ] **Step 2: 在 api/index.ts 中导出**

在 `export * from './game'` 之后添加：

```typescript
export * from './quote'
```

- [ ] **Step 3: 提交**

```bash
git add src/api/quote.ts src/api/index.ts
git commit -m "feat: 添加 quoteApi 前端封装"
```

---

## Task 7: 前端 — 农场页面智慧罐子组件

**Files:**
- Modify: `src/pages/FarmPage.tsx`

- [ ] **Step 1: 在 FarmPage.tsx 顶部 import 区域添加 quote 相关 import**

在现有的 import 之后（`import { positionApi, gameApi } from '@/api'` 这行）追加 `quoteApi` 和 `Quote`：

```typescript
import { positionApi, gameApi, quoteApi } from '@/api';
import type { Quote } from '@/api';
```

再添加 antd 组件 import（在已有的 `Button, Tooltip, Modal` 后追加 `Input, message, Space`）：

```typescript
import { Card, Row, Col, Progress, Space, Tag, Button, Tooltip, Modal, Input, message } from 'antd';
```

再添加图标 import：

```typescript
import { TrophyOutlined, ThunderboltOutlined, ClockCircleOutlined, StarOutlined, PlusOutlined, DeleteOutlined } from '@ant-design/icons';
```

- [ ] **Step 2: 在 `FarmPage` 函数内添加 quote 状态和逻辑**

在 `const [modalVisible, setModalVisible] = useState(false);` 之后、`const prices = usePriceStore(s => s.prices);` 之前添加：

```typescript
  const [quotes, setQuotes] = useState<Quote[]>([]);
  const [newQuoteText, setNewQuoteText] = useState('');

  const loadQuotes = async () => {
    try {
      const data = await quoteApi.getQuotes();
      setQuotes(data || []);
    } catch (e) {
      console.error('加载 quote 失败:', e);
    }
  };

  useEffect(() => {
    loadQuotes();
  }, []);

  const handleAddQuote = async () => {
    if (!newQuoteText.trim()) return;
    try {
      await quoteApi.createQuote(newQuoteText.trim());
      setNewQuoteText('');
      await loadQuotes();
      message.success('添加成功');
    } catch (e) {
      message.error('添加失败');
    }
  };

  const handleDeleteQuote = async (id: number) => {
    try {
      await quoteApi.deleteQuote(id);
      await loadQuotes();
      message.success('删除成功');
    } catch (e) {
      message.error('删除失败');
    }
  };
```

- [ ] **Step 3: 在 FarmPage 的 return JSX 中插入智慧罐子区域**

在 `{renderForest()}` 之后、`<Row gutter={[24, 24]} ...>` 之前插入：

```tsx
      {/* T仔的智慧罐子 */}
      <Card
        title="🍯 T仔的智慧罐子"
        extra={
          <span style={{ color: '#999', fontSize: '12px' }}>
            共 {quotes.length} 条
          </span>
        }
        style={{ marginTop: 24 }}
      >
        <Space.Compact style={{ width: '100%', marginBottom: 16 }}>
          <Input
            placeholder="输入投资格言..."
            value={newQuoteText}
            onChange={(e) => setNewQuoteText(e.target.value)}
            onPressEnter={handleAddQuote}
            maxLength={200}
          />
          <Button
            type="primary"
            icon={<PlusOutlined />}
            onClick={handleAddQuote}
            disabled={!newQuoteText.trim()}
          >
            添加
          </Button>
        </Space.Compact>

        {quotes.length === 0 ? (
          <div style={{ textAlign: 'center', padding: '20px', color: '#999', fontSize: '13px' }}>
            还没有智慧格言，快来添加第一条吧！
          </div>
        ) : (
          <Row gutter={[12, 12]}>
            {quotes.map((q) => (
              <Col span={8} key={q.id}>
                <div
                  style={{
                    padding: '12px 16px',
                    background: '#fffbe6',
                    borderRadius: '8px',
                    border: '1px solid #ffe58f',
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    fontSize: '13px',
                  }}
                >
                  <span style={{ flex: 1, marginRight: 8 }}>{q.content}</span>
                  <Button
                    type="text"
                    danger
                    size="small"
                    icon={<DeleteOutlined />}
                    onClick={() => handleDeleteQuote(q.id)}
                  />
                </div>
              </Col>
            ))}
          </Row>
        )}
      </Card>
```

- [ ] **Step 4: 提交**

```bash
git add src/pages/FarmPage.tsx
git commit -m "feat: 农场页面嵌入 T仔智慧罐子组件（quote 管理）"
```

---

## Task 8: 前端 — 农场页面种植手札组件（交易日志）

**Files:**
- Modify: `src/pages/FarmPage.tsx`

- [ ] **Step 1: 添加交易日志相关 import**

在已有的 import 之后添加：

```typescript
import { journalApi, TradeJournal, CreateJournalDto, getJournalTypeLabel } from '@/api';
import dayjs from 'dayjs';
```

添加 antd 组件（Table, Form, Select, DatePicker, Rate, Popconfirm, Spin）：

```typescript
import { Table, Form, Select, DatePicker, Popconfirm, Spin } from 'antd';
import { EditOutlined, EyeOutlined } from '@ant-design/icons';
```

- [ ] **Step 2: 在 FarmPage 函数内添加交易日志状态和逻辑**

在 quote 相关逻辑之后、`prices` 之前添加：

```typescript
  // 交易日志状态
  const [journals, setJournals] = useState<TradeJournal[]>([]);
  const [journalLoading, setJournalLoading] = useState(false);
  const [isJournalModalOpen, setIsJournalModalOpen] = useState(false);
  const [isViewModalOpen, setIsViewModalOpen] = useState(false);
  const [viewJournal, setViewJournal] = useState<TradeJournal | null>(null);
  const [editingJournal, setEditingJournal] = useState<TradeJournal | null>(null);
  const [journalForm] = Form.useForm();

  const loadJournals = async () => {
    setJournalLoading(true);
    try {
      const data = await journalApi.getJournals({});
      setJournals(data || []);
    } catch (e) {
      console.error('加载交易日志失败:', e);
    } finally {
      setJournalLoading(false);
    }
  };

  useEffect(() => {
    loadJournals();
  }, []);

  const handleAddJournal = () => {
    setEditingJournal(null);
    journalForm.resetFields();
    journalForm.setFieldsValue({
      journalDate: dayjs(),
      journalType: 'GENERAL',
    });
    setIsJournalModalOpen(true);
  };

  const handleEditJournal = (record: TradeJournal) => {
    setEditingJournal(record);
    journalForm.setFieldsValue({
      title: record.title,
      content: record.content,
      stockCode: record.stockCode,
      stockName: record.stockName,
      journalType: record.journalType,
      tags: record.tags,
      emotionScore: record.emotionScore,
      executionScore: record.executionScore,
      actionItems: record.actionItems,
      journalDate: dayjs(record.journalDate),
    });
    setIsJournalModalOpen(true);
  };

  const handleViewJournal = (record: TradeJournal) => {
    setViewJournal(record);
    setIsViewModalOpen(true);
  };

  const handleDeleteJournal = async (id: number) => {
    try {
      await journalApi.deleteJournal(id);
      message.success('删除成功');
      loadJournals();
    } catch (e) {
      message.error('删除失败');
    }
  };

  const handleJournalSubmit = async (values: any) => {
    try {
      const dto: CreateJournalDto = {
        ...values,
        journalDate: values.journalDate.format('YYYY-MM-DD'),
        tags: values.tags ? values.tags.join(',') : undefined,
      };

      if (editingJournal) {
        await journalApi.updateJournal(editingJournal.id, dto);
        message.success('更新成功');
      } else {
        await journalApi.createJournal(dto);
        message.success('添加成功');
      }

      setIsJournalModalOpen(false);
      setEditingJournal(null);
      journalForm.resetFields();
      loadJournals();
    } catch (e) {
      message.error('保存失败: ' + e);
    }
  };

  const journalColumns = [
    {
      title: '日期',
      dataIndex: 'journalDate',
      key: 'journalDate',
      width: 120,
      sorter: (a: TradeJournal, b: TradeJournal) => a.journalDate.localeCompare(b.journalDate),
    },
    {
      title: '标题',
      dataIndex: 'title',
      key: 'title',
    },
    {
      title: '类型',
      dataIndex: 'journalType',
      key: 'journalType',
      width: 120,
      render: (type: string) => (
        <Tag color={type === 'GENERAL' ? 'default' : 'blue'}>
          {getJournalTypeLabel(type)}
        </Tag>
      ),
    },
    {
      title: '股票',
      dataIndex: 'stockName',
      key: 'stockName',
      width: 100,
      render: (name: string, record: TradeJournal) => name || record.stockCode || '-',
    },
    {
      title: '操作',
      key: 'action',
      width: 180,
      render: (_: any, record: TradeJournal) => (
        <Space>
          <Button type="text" icon={<EyeOutlined />} onClick={() => handleViewJournal(record)}>
            查看
          </Button>
          <Button type="text" icon={<EditOutlined />} onClick={() => handleEditJournal(record)}>
            编辑
          </Button>
          <Popconfirm
            title="确定要删除这条日志吗？"
            onConfirm={() => handleDeleteJournal(record.id)}
            okText="确定"
            cancelText="取消"
          >
            <Button type="text" danger>删除</Button>
          </Popconfirm>
        </Space>
      ),
    },
  ];
```

- [ ] **Step 3: 在 FarmPage return JSX 中插入种植手札区域**

在 `{renderForest()}` 和智慧罐子 Card 之后、`<Row gutter={[24, 24]} ...>` 之前（即智慧罐子 Card 闭合标签之后）插入：

```tsx
      {/* 种植手札 - 交易日志 */}
      <Card
        title="📖 种植手札"
        extra={
          <Button type="primary" icon={<PlusOutlined />} onClick={handleAddJournal}>
            新建日志
          </Button>
        }
        style={{ marginTop: 24 }}
      >
        <Spin spinning={journalLoading}>
          <Table
            columns={journalColumns}
            dataSource={journals}
            rowKey="id"
            pagination={{ pageSize: 5, showSizeChanger: false, showQuickJumper: true }}
            size="small"
          />
        </Spin>
      </Card>

      {/* 新建/编辑日志弹窗 */}
      <Modal
        title={editingJournal ? '编辑日志' : '新建日志'}
        open={isJournalModalOpen}
        onCancel={() => { setIsJournalModalOpen(false); setEditingJournal(null); journalForm.resetFields(); }}
        onOk={() => journalForm.submit()}
        width={600}
      >
        <Form form={journalForm} layout="vertical" onFinish={handleJournalSubmit}>
          <Form.Item name="title" label="标题" rules={[{ required: true, message: '请输入标题' }]}>
            <Input placeholder="输入日志标题" />
          </Form.Item>
          <Row gutter={16}>
            <Col span={12}>
              <Form.Item name="journalDate" label="日期" rules={[{ required: true, message: '请选择日期' }]}>
                <DatePicker style={{ width: '100%' }} />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item name="journalType" label="类型" rules={[{ required: true, message: '请选择类型' }]}>
                <Select
                  options={[
                    { value: 'BUY_ANALYSIS', label: '买入分析' },
                    { value: 'HOLD_OBSERVATION', label: '持仓观察' },
                    { value: 'SELL_REFLECTION', label: '卖出反思' },
                    { value: 'DAILY_REVIEW', label: '每日复盘' },
                    { value: 'GENERAL', label: '通用' },
                  ]}
                />
              </Form.Item>
            </Col>
          </Row>
          <Form.Item name="content" label="内容" rules={[{ required: true, message: '请输入内容' }]}>
            <Input.TextArea rows={6} placeholder="记录你的交易想法..." />
          </Form.Item>
          <Form.Item name="tags" label="标签">
            <Select mode="tags" placeholder="输入标签，回车添加" />
          </Form.Item>
        </Form>
      </Modal>

      {/* 查看日志详情弹窗 */}
      <Modal
        title="日志详情"
        open={isViewModalOpen}
        onCancel={() => { setIsViewModalOpen(false); setViewJournal(null); }}
        footer={null}
        width={600}
      >
        {viewJournal && (
          <div>
            <p><strong>日期：</strong>{viewJournal.journalDate}</p>
            <p><strong>类型：</strong>{getJournalTypeLabel(viewJournal.journalType)}</p>
            {viewJournal.stockName && <p><strong>股票：</strong>{viewJournal.stockName}</p>}
            <p><strong>标题：</strong>{viewJournal.title}</p>
            <p><strong>内容：</strong></p>
            <div style={{ whiteSpace: 'pre-wrap', lineHeight: 1.8, padding: '12px', background: '#fafafa', borderRadius: '4px' }}>
              {viewJournal.content}
            </div>
            {viewJournal.tags && (
              <div style={{ marginTop: 12 }}>
                <strong>标签：</strong>
                <Space wrap>
                  {viewJournal.tags.split(',').map((tag: string, i: number) => (
                    <Tag key={i}>{tag.trim()}</Tag>
                  ))}
                </Space>
              </div>
            )}
          </div>
        )}
      </Modal>
```

- [ ] **Step 4: 提交**

```bash
git add src/pages/FarmPage.tsx
git commit -m "feat: 农场页面嵌入种植手札（交易日志 CRUD）"
```

---

## Task 9: T仔悬浮窗 — quote 气泡展示

**Files:**
- Modify: `src/components/TMonitorWidget.tsx`

- [ ] **Step 1: 添加 quote 相关 import**

在文件顶部已有的 import 之后添加：

```typescript
import { quoteApi, Quote } from '@/api'
```

- [ ] **Step 2: 添加 quote 展示相关状态**

在 `const prices = usePriceStore(s => s.prices)` 之后添加：

```typescript
  // Quote 气泡展示
  const [showingQuote, setShowingQuote] = useState<string | null>(null)
  const isUserActiveRef = useRef(false)
  const quoteTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
```

- [ ] **Step 3: 用户活跃检测逻辑**

在已有的 `useEffect` 区块之后（找最后一个 `useEffect` 的闭合括号之后）添加：

```typescript
  // 用户活跃检测：监听 mousemove/click/scroll
  useEffect(() => {
    const markActive = () => {
      isUserActiveRef.current = true
      // 如果已有定时器，清除并重置
      if (quoteTimerRef.current) {
        clearTimeout(quoteTimerRef.current)
      }
      // 随机 2-5 分钟后展示 quote
      const delay = (2 + Math.random() * 3) * 60 * 1000
      quoteTimerRef.current = setTimeout(async () => {
        isUserActiveRef.current = false
        // 仅在没有新信号且无监控中股票时展示
        if (signals.length === 0 && monitoringStocks.length === 0) {
          try {
            const q = await quoteApi.getRandomQuote()
            if (q) {
              setShowingQuote(q.content)
              // 气泡显示 4 秒后消失
              setTimeout(() => setShowingQuote(null), 4000)
            }
          } catch {
            // 静默失败，不影响主功能
          }
        }
        quoteTimerRef.current = null
      }, delay)
    }

    window.addEventListener('mousemove', markActive, { passive: true })
    window.addEventListener('click', markActive, { passive: true })
    window.addEventListener('scroll', markActive, { passive: true })

    return () => {
      window.removeEventListener('mousemove', markActive)
      window.removeEventListener('click', markActive)
      window.removeEventListener('scroll', markActive)
      if (quoteTimerRef.current) clearTimeout(quoteTimerRef.current)
    }
  }, [signals.length, monitoringStocks.length])
```

- [ ] **Step 4: 在悬浮球渲染中加入 quote 气泡**

在悬浮球 return 部分（`if (!isOpen)` 的 return 中），在 `<Badge>` 包裹的 `Tooltip` 之后、`</div>` 之前，添加 quote 气泡：

```tsx
        {/* Quote 气泡 */}
        {showingQuote && (
          <div
            style={{
              position: 'absolute',
              bottom: '100%',
              left: '50%',
              transform: 'translateX(-50%)',
              marginBottom: '8px',
              maxWidth: '200px',
              padding: '8px 12px',
              background: '#fffbe6',
              border: '1px solid #ffe58f',
              borderRadius: '8px',
              fontSize: '12px',
              lineHeight: '1.5',
              color: '#333',
              boxShadow: '0 2px 8px rgba(0,0,0,0.15)',
              animation: 'fadeIn 0.3s ease',
              textAlign: 'center',
            }}
          >
            {showingQuote}
            {/* 小三角 */}
            <div
              style={{
                position: 'absolute',
                top: '100%',
                left: '50%',
                transform: 'translateX(-50%)',
                width: 0,
                height: 0,
                borderLeft: '6px solid transparent',
                borderRight: '6px solid transparent',
                borderTop: '6px solid #fffbe6',
              }}
            />
          </div>
        )}
```

这个气泡放在悬浮球 div 内部，通过 absolute 定位在悬浮球上方。

- [ ] **Step 5: 在展开面板中也显示 quote（作为备选展示位置）**

在展开面板的 Card 内容末尾（`</Card>` 之前，"最新信号" 区域之后）添加：

```tsx
        {/* T仔语录（面板内） */}
        {showingQuote && (
          <div style={{
            marginTop: 12,
            padding: '10px 12px',
            background: '#fffbe6',
            borderRadius: '8px',
            border: '1px solid #ffe58f',
            fontSize: '12px',
            textAlign: 'center',
            color: '#666',
          }}>
            🐝 {showingQuote}
          </div>
        )}
```

- [ ] **Step 6: 清理定时器**

在已有的 `useEffect` 清理函数中（找 `return () => { ... }` 部分），确保 `quoteTimerRef` 被清理。上面的 Step 3 已经包含了清理逻辑。

- [ ] **Step 7: 提交**

```bash
git add src/components/TMonitorWidget.tsx
git commit -m "feat: T仔悬浮窗新增 quote 气泡展示 + 用户活跃检测"
```

---

## Task 10: 最终验证

- [ ] **Step 1: TypeScript 类型检查**

```bash
npx tsc --noEmit 2>&1 | head -30
```

Expected: 无错误。如有错误，修复后提交。

- [ ] **Step 2: 启动开发服务器验证**

```bash
npm run tauri dev
```

Expected: 应用启动成功，农场页面正常显示智慧罐子和种植手札。

- [ ] **Step 3: 功能检查清单**

- [ ] quotes 表已创建，有 5 条默认数据
- [ ] 农场页面能看到智慧罐子，可以添加和删除 quote
- [ ] 农场页面能看到种植手札，可以新建/查看/编辑/删除日志
- [ ] T仔悬浮窗在用户活跃一段时间后显示 quote 气泡
- [ ] quote 气泡显示 4 秒后自动消失
- [ ] 有信号或监控中股票时不显示 quote

- [ ] **Step 4: 提交**

```bash
git add -A
git commit -m "feat: 农场增强功能完成 — 智慧罐子 + 种植手札 + T仔 quote 气泡"
```
