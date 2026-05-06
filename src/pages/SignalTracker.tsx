import { useState, useEffect } from 'react'
import { Card, Row, Col, Statistic, Table, Tag, Button, Modal, Form, Select, Input, InputNumber, DatePicker, message } from 'antd'
import dayjs from 'dayjs'
import { signalApi } from '@/api'
import PageHeader from '@/components/PageHeader'
import type { StockSignal, RiskAlert, SignalType } from '@/types'

export default function SignalTracker() {
  const [signals, setSignals] = useState<StockSignal[]>([])
  const [alerts, setAlerts] = useState<RiskAlert[]>([])
  const [isModalOpen, setIsModalOpen] = useState(false)
  const [loading, setLoading] = useState(false)
  const [form] = Form.useForm()

  const loadData = async () => {
    try {
      const [signalsData, alertsData] = await Promise.all([
        signalApi.getSignals(),
        signalApi.getRiskAlerts(),
      ])
      setSignals(signalsData || [])
      setAlerts(alertsData || [])
    } catch (e) {
      console.error('加载信号失败:', e)
      setSignals([])
      setAlerts([])
    }
  }

  useEffect(() => {
    loadData()
  }, [])

  const columns = [
    {
      title: '股票代码',
      dataIndex: 'stock_code',
      key: 'stock_code',
      width: 100,
    },
    {
      title: '日期',
      dataIndex: 'signal_date',
      key: 'signal_date',
      width: 110,
    },
    {
      title: '分类',
      dataIndex: 'signal_category',
      key: 'signal_category',
      width: 100,
      render: (cat: string) => {
        const map: Record<string, { label: string; color: string }> = {
          TECH: { label: '技术指标', color: 'blue' },
          NEWS: { label: '新闻事件', color: 'orange' },
          FUNDAMENTAL: { label: '基本面', color: 'purple' },
          MACRO: { label: '宏观政策', color: 'red' },
          MANUAL: { label: '手动记录', color: 'default' },
        }
        const config = map[cat] || { label: cat, color: 'default' }
        return <Tag color={config.color}>{config.label}</Tag>
      },
    },
    {
      title: '类型',
      dataIndex: 'signal_type',
      key: 'signal_type',
      width: 90,
      render: (type: SignalType) => (
        <Tag color={type === 'POSITIVE' ? 'green' : type === 'NEGATIVE' ? 'red' : 'default'}>
          {type === 'POSITIVE' ? '利好' : type === 'NEGATIVE' ? '利空' : '中性'}
        </Tag>
      ),
    },
    {
      title: '信号名称',
      dataIndex: 'signal_name',
      key: 'signal_name',
      width: 150,
      render: (name: string, record: StockSignal) => (
        <span>
          {name}
          {record.is_auto_detected && <Tag color="cyan" style={{ marginLeft: 8, fontSize: 11 }}>自动</Tag>}
        </span>
      ),
    },
    {
      title: '重要性',
      dataIndex: 'importance',
      key: 'importance',
      width: 100,
      render: (i: number) => (
        <span style={{ color: i >= 4 ? '#faad14' : 'inherit' }}>
          {'★'.repeat(i)}
          {'☆'.repeat(5 - i)}
        </span>
      ),
    },
    {
      title: '风险分',
      dataIndex: 'risk_score',
      key: 'risk_score',
      width: 90,
      render: (s: number) => (
        <span style={{
          color: s < 0 ? '#52c41a' : s > 10 ? '#f5222d' : s > 0 ? '#faad14' : '#999',
          fontWeight: Math.abs(s) >= 10 ? 'bold' : 'normal'
        }}>
          {s > 0 ? '+' : ''}{s}
        </span>
      ),
    },
    {
      title: '描述',
      dataIndex: 'description',
      key: 'description',
      ellipsis: true,
    },
  ]

  const handleSubmit = async (values: any) => {
    setLoading(true)
    try {
      await signalApi.createSignal({
        stock_code: values.stock_code,
        signal_date: values.signal_date.format('YYYY-MM-DD'),
        signal_category: values.signal_category,
        signal_type: values.signal_type,
        signal_name: values.signal_name,
        importance: values.importance,
        risk_score: values.risk_score || 0,
        description: values.description || null,
        old_value: null,
        new_value: null,
        is_auto_detected: false,
      })
      message.success('信号添加成功')
      setIsModalOpen(false)
      form.resetFields()
      loadData()
    } catch (e: any) {
      message.error('添加失败: ' + e)
    } finally {
      setLoading(false)
    }
  }

  const handleDeleteSignal = async (id: number) => {
    try {
      await signalApi.deleteSignal(id)
      message.success('已删除')
      loadData()
    } catch (e: any) {
      message.error('删除失败: ' + e)
    }
  }

  const totalRisk = alerts.reduce((sum, a) => sum + a.cumulative_risk, 0)
  const avgRisk = alerts.length > 0 ? totalRisk / alerts.length : 0
  const positiveCount = signals.filter(s => s.signal_type === 'POSITIVE').length
  const negativeCount = signals.filter(s => s.signal_type === 'NEGATIVE').length

  const riskLevelText = (level: string) => {
    const map: Record<string, string> = {
      LOW: '低风险',
      MEDIUM: '中等风险',
      HIGH: '高风险',
      CRITICAL: '极高风险',
    }
    return map[level] || level
  }

  const riskLevelColor = (level: string) => {
    const map: Record<string, string> = {
      LOW: '#52c41a',
      MEDIUM: '#faad14',
      HIGH: '#fa8c16',
      CRITICAL: '#f5222d',
    }
    return map[level] || '#999'
  }

  return (
    <div>
      <PageHeader
        title="信号与风险追踪"
        onReload={loadData}
        onAdd={() => setIsModalOpen(true)}
        addText="添加信号"
      />

      <Row gutter={16} style={{ marginBottom: 16 }}>
        <Col span={6}>
          <Card>
            <Statistic
              title="平均累计风险分"
              value={avgRisk}
              precision={1}
              valueStyle={{ color: avgRisk > 25 ? '#f5222d' : avgRisk > 10 ? '#faad14' : '#52c41a' }}
            />
            <div style={{ marginTop: 8 }}>
              共 {alerts.length} 只持仓股票
            </div>
          </Card>
        </Col>
        <Col span={6}>
          <Card>
            <Statistic
              title="利好信号"
              value={positiveCount}
              valueStyle={{ color: '#52c41a' }}
            />
          </Card>
        </Col>
        <Col span={6}>
          <Card>
            <Statistic
              title="利空信号"
              value={negativeCount}
              valueStyle={{ color: '#f5222d' }}
            />
          </Card>
        </Col>
        <Col span={6}>
          <Card>
            <Statistic
              title="风险等级分布"
              value={`${alerts.filter(a => a.risk_level !== 'LOW').length} 只中高风险`}
              valueStyle={{ fontSize: 16 }}
            />
            <div style={{ fontSize: 12, color: '#999', marginTop: 4 }}>
              低风险 {alerts.filter(a => a.risk_level === 'LOW').length} 只
            </div>
          </Card>
        </Col>
      </Row>

      <Card title="风险告警列表" style={{ marginBottom: 16 }}>
        <Table
          columns={[
            {
              title: '股票代码',
              dataIndex: 'stock_code',
              key: 'stock_code',
              width: 120,
            },
            {
              title: '累计风险分',
              dataIndex: 'cumulative_risk',
              key: 'cumulative_risk',
              width: 120,
              render: (v: number) => (
                <span style={{
                  color: v > 25 ? '#f5222d' : v > 10 ? '#faad14' : '#52c41a',
                  fontWeight: 'bold'
                }}>
                  {v.toFixed(1)}
                </span>
              ),
            },
            {
              title: '风险等级',
              dataIndex: 'risk_level',
              key: 'risk_level',
              width: 120,
              render: (level: string) => (
                <Tag color={riskLevelColor(level)}>{riskLevelText(level)}</Tag>
              ),
            },
            {
              title: '利好信号数',
              dataIndex: 'positive_count',
              key: 'positive_count',
              width: 100,
            },
            {
              title: '利空信号数',
              dataIndex: 'negative_count',
              key: 'negative_count',
              width: 100,
            },
          ]}
          dataSource={alerts}
          rowKey="id"
          pagination={{ pageSize: 10 }}
          size="small"
        />
      </Card>

      <Card title="信号时间线">
        <Table
          columns={[
            ...columns,
            {
              title: '操作',
              key: 'action',
              width: 80,
              render: (_: any, record: StockSignal) => (
                <Button size="small" danger type="text" onClick={() => handleDeleteSignal(record.id)}>
                  删除
                </Button>
              ),
            },
          ]}
          dataSource={signals}
          rowKey="id"
          pagination={{ pageSize: 20 }}
        />
      </Card>

      <Modal
        title="添加信号"
        open={isModalOpen}
        onCancel={() => setIsModalOpen(false)}
        footer={null}
        width={600}
      >
        <Form form={form} layout="vertical" onFinish={handleSubmit}>
          <Row gutter={16}>
            <Col span={12}>
              <Form.Item name="stock_code" label="股票代码" rules={[{ required: true }]}>
                <Input placeholder="如 600519" />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item name="signal_date" label="日期" rules={[{ required: true }]} initialValue={dayjs()}>
                <DatePicker style={{ width: '100%' }} />
              </Form.Item>
            </Col>
          </Row>
          <Row gutter={16}>
            <Col span={12}>
              <Form.Item name="signal_category" label="分类" rules={[{ required: true }]}>
                <Select>
                  <Select.Option value="TECH">技术指标</Select.Option>
                  <Select.Option value="NEWS">新闻事件</Select.Option>
                  <Select.Option value="FUNDAMENTAL">基本面</Select.Option>
                  <Select.Option value="MACRO">宏观政策</Select.Option>
                  <Select.Option value="MANUAL">手动记录</Select.Option>
                </Select>
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item name="signal_type" label="类型" rules={[{ required: true }]}>
                <Select>
                  <Select.Option value="POSITIVE">利好（降低风险）</Select.Option>
                  <Select.Option value="NEGATIVE">利空（增加风险）</Select.Option>
                  <Select.Option value="NEUTRAL">中性</Select.Option>
                </Select>
              </Form.Item>
            </Col>
          </Row>
          <Form.Item name="signal_name" label="信号名称" rules={[{ required: true }]}>
            <Select showSearch allowClear>
              <Select.Option value="MACD金叉">MACD 金叉</Select.Option>
              <Select.Option value="MACD死叉">MACD 死叉</Select.Option>
              <Select.Option value="RSI超卖">RSI 超卖</Select.Option>
              <Select.Option value="RSI超买">RSI 超买</Select.Option>
              <Select.Option value="均线多头排列">均线多头排列</Select.Option>
              <Select.Option value="均线空头排列">均线空头排列</Select.Option>
              <Select.Option value="突破压力位">突破压力位</Select.Option>
              <Select.Option value="跌破支撑位">跌破支撑位</Select.Option>
              <Select.Option value="业绩超预期">业绩超预期</Select.Option>
              <Select.Option value="业绩不及预期">业绩不及预期</Select.Option>
              <Select.Option value="重大利好公告">重大利好公告</Select.Option>
              <Select.Option value="重大利空公告">重大利空公告</Select.Option>
              <Select.Option value="大股东增持">大股东增持</Select.Option>
              <Select.Option value="大股东减持">大股东减持</Select.Option>
              <Select.Option value="政策利好">政策利好</Select.Option>
              <Select.Option value="政策利空">政策利空</Select.Option>
            </Select>
          </Form.Item>
          <Row gutter={16}>
            <Col span={12}>
              <Form.Item name="importance" label="重要程度 (1-5)" rules={[{ required: true }]} initialValue={3}>
                <InputNumber min={1} max={5} style={{ width: '100%' }} />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item name="risk_score" label="风险评分" initialValue={0}>
                <InputNumber style={{ width: '100%' }} placeholder="负数=利好，正数=利空" />
              </Form.Item>
            </Col>
          </Row>
          <Form.Item name="description" label="详细描述">
            <Input.TextArea rows={3} />
          </Form.Item>
          <Form.Item>
            <Button type="primary" htmlType="submit" loading={loading} style={{ width: '100%' }}>
              保存信号
            </Button>
          </Form.Item>
        </Form>
      </Modal>
    </div>
  )
}
