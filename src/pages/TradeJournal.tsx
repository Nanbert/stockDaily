import { useState, useEffect } from 'react'
import {
  Table,
  Button,
  Space,
  message,
  Popconfirm,
  Spin,
  Modal,
  Form,
  Input,
  Select,
  DatePicker,
  Rate,
  Tag,
  Card,
  Typography,
  Row,
  Col,
  Descriptions,
} from 'antd'
import {
  PlusOutlined,
  EditOutlined,
  DeleteOutlined,
  EyeOutlined,
} from '@ant-design/icons'
import {
  journalApi,
  TradeJournal,
  CreateJournalDto,
  UpdateJournalDto,
  TradeSetForLink,
  StockOption,
  getJournalTypeLabel,
  journalTypeOptions,
} from '@/api'
import PageHeader from '@/components/PageHeader'
import dayjs from 'dayjs'

const { TextArea } = Input
const { Title, Paragraph } = Typography
const { RangePicker } = DatePicker

export default function TradeJournalPage() {
  const [journals, setJournals] = useState<TradeJournal[]>([])
  const [loading, setLoading] = useState(true)
  const [isModalOpen, setIsModalOpen] = useState(false)
  const [isViewModalOpen, setIsViewModalOpen] = useState(false)
  const [viewJournal, setViewJournal] = useState<TradeJournal | null>(null)
  const [editingJournal, setEditingJournal] = useState<TradeJournal | null>(null)
  const [allTags, setAllTags] = useState<string[]>([])
  const [selectedType, setSelectedType] = useState<string>()
  const [dateRange, setDateRange] = useState<[dayjs.Dayjs, dayjs.Dayjs] | null>(null)
  const [tradeSetsForLink, setTradeSetsForLink] = useState<TradeSetForLink[]>([])
  const [selectedTradeSetId, setSelectedTradeSetId] = useState<number | null>(null)
  const [stockOptions, setStockOptions] = useState<StockOption[]>([])
  const [form] = Form.useForm()

  const loadTradeSetsForLink = async () => {
    try {
      const data = await journalApi.getTradeSetsForJournalLink()
      setTradeSetsForLink(data || [])
    } catch (e) {
      console.error('加载可关联交易集失败:', e)
    }
  }

  const loadStockOptions = async () => {
    try {
      const data = await journalApi.getAllStocks()
      setStockOptions(data || [])
    } catch (e) {
      console.error('加载股票列表失败:', e)
    }
  }

  const loadJournals = async () => {
    try {
      const params: any = {}
      if (selectedType) {
        params.journalType = selectedType
      }
      if (dateRange && dateRange[0] && dateRange[1]) {
        params.startDate = dateRange[0].format('YYYY-MM-DD')
        params.endDate = dateRange[1].format('YYYY-MM-DD')
      }

      const data = await journalApi.getJournals(params)
      setJournals(data || [])
    } catch (e) {
      console.error('加载交易日志失败:', e)
      message.error('加载交易日志失败')
    } finally {
      setLoading(false)
    }
  }

  const loadTags = async () => {
    try {
      const tags = await journalApi.getAllTags()
      setAllTags(tags)
    } catch (e) {
      console.error('加载标签失败:', e)
    }
  }

  useEffect(() => {
    loadJournals()
    loadTags()
  }, [selectedType, dateRange])

  const handleAdd = () => {
    setEditingJournal(null)
    setSelectedTradeSetId(null)
    form.resetFields()
    form.setFieldsValue({
      journalDate: dayjs(),
      journalType: 'GENERAL',
    })
    loadTradeSetsForLink()
    loadStockOptions()
    setIsModalOpen(true)
  }

  const handleEdit = (record: TradeJournal) => {
    setEditingJournal(record)
    setSelectedTradeSetId(record.tradeSetId || null)
    form.setFieldsValue({
      title: record.title,
      content: record.content,
      stockCode: record.stockCode,
      stockName: record.stockName,
      journalType: record.journalType,
      tradeSetId: record.tradeSetId,
      operationId: record.operationId,
      tags: record.tags,
      emotionScore: record.emotionScore,
      executionScore: record.executionScore,
      actionItems: record.actionItems,
      journalDate: dayjs(record.journalDate),
    })
    loadTradeSetsForLink()
    loadStockOptions()
    setIsModalOpen(true)
  }

  const handleView = (record: TradeJournal) => {
    setViewJournal(record)
    setIsViewModalOpen(true)
  }

  const handleSubmit = async (values: any) => {
    try {
      const dto: CreateJournalDto | UpdateJournalDto = {
        ...values,
        journalDate: values.journalDate.format('YYYY-MM-DD'),
        tags: values.tags ? values.tags.join(',') : undefined,
      }

      if (editingJournal) {
        await journalApi.updateJournal(editingJournal.id, dto)
        message.success('更新成功')
      } else {
        await journalApi.createJournal(dto as CreateJournalDto)
        message.success('添加成功')
      }

      setIsModalOpen(false)
      setEditingJournal(null)
      form.resetFields()
      loadJournals()
      loadTags()
    } catch (e: any) {
      message.error('保存失败: ' + e)
    }
  }

  const handleDelete = async (id: number) => {
    try {
      await journalApi.deleteJournal(id)
      message.success('删除成功')
      loadJournals()
    } catch (e: any) {
      message.error('删除失败: ' + e)
    }
  }

  const columns = [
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
      width: 200,
    },
    {
      title: '类型',
      dataIndex: 'journalType',
      key: 'journalType',
      width: 100,
      render: (type: string) => {
        const colorMap: Record<string, string> = {
          BUY_ANALYSIS: 'blue',
          HOLD_OBSERVATION: 'orange',
          SELL_REFLECTION: 'red',
          DAILY_REVIEW: 'green',
          GENERAL: 'default',
        }
        return (
          <Tag color={colorMap[type] || 'default'}>
            {getJournalTypeLabel(type)}
          </Tag>
        )
      },
    },
    {
      title: '股票',
      dataIndex: 'stockName',
      key: 'stockName',
      width: 100,
      render: (name: string, record: TradeJournal) => name || record.stockCode || '-',
    },
    {
      title: '情绪评分',
      dataIndex: 'emotionScore',
      key: 'emotionScore',
      width: 120,
      render: (score: number) => score ? <Rate disabled value={score} /> : '-',
    },
    {
      title: '执行评分',
      dataIndex: 'executionScore',
      key: 'executionScore',
      width: 120,
      render: (score: number) => score ? <Rate disabled value={score} /> : '-',
    },
    {
      title: '标签',
      dataIndex: 'tags',
      key: 'tags',
      width: 150,
      render: (tags: string) => {
        if (!tags) return '-'
        return tags.split(',').map((tag, i) => (
          <Tag key={i} color="blue" style={{ marginBottom: 4 }}>
            {tag.trim()}
          </Tag>
        ))
      },
    },
    {
      title: '操作',
      key: 'action',
      width: 150,
      fixed: 'right' as const,
      render: (_: any, record: TradeJournal) => (
        <Space>
          <Button
            type="text"
            icon={<EyeOutlined />}
            onClick={() => handleView(record)}
          >
            查看
          </Button>
          <Button
            type="text"
            icon={<EditOutlined />}
            onClick={() => handleEdit(record)}
          >
            编辑
          </Button>
          <Popconfirm
            title="确定要删除这条日志吗？"
            onConfirm={() => handleDelete(record.id)}
            okText="确定"
            cancelText="取消"
          >
            <Button type="text" danger icon={<DeleteOutlined />}>
              删除
            </Button>
          </Popconfirm>
        </Space>
      ),
    },
  ]

  return (
    <div>
      <PageHeader
        title="交易日志"
        extra={
          <Space>
            <Select
              placeholder="筛选类型"
              style={{ width: 140 }}
              allowClear
              onChange={setSelectedType}
              options={journalTypeOptions}
            />
            <RangePicker
              placeholder={['开始日期', '结束日期']}
              onChange={(dates) => setDateRange(dates as [dayjs.Dayjs, dayjs.Dayjs])}
            />
            <Button type="primary" icon={<PlusOutlined />} onClick={handleAdd}>
              新建日志
            </Button>
          </Space>
        }
      />

      <Spin spinning={loading}>
        <Table
          columns={columns}
          dataSource={journals}
          rowKey="id"
          pagination={{
            pageSize: 10,
            showSizeChanger: true,
            showQuickJumper: true,
            showTotal: (total) => `共 ${total} 条`,
          }}
        />
      </Spin>

      {/* 编辑/新建模态框 */}
      <Modal
        title={editingJournal ? '编辑交易日志' : '新建交易日志'}
        open={isModalOpen}
        onCancel={() => {
          setIsModalOpen(false)
          setEditingJournal(null)
          form.resetFields()
        }}
        onOk={() => form.submit()}
        width={700}
      >
        <Form
          form={form}
          layout="vertical"
          onFinish={handleSubmit}
        >
          <Row gutter={16}>
            <Col span={16}>
              <Form.Item
                name="title"
                label="标题"
                rules={[{ required: true, message: '请输入标题' }]}
              >
                <Input placeholder="输入日志标题" />
              </Form.Item>
            </Col>
            <Col span={8}>
              <Form.Item
                name="journalDate"
                label="日期"
                rules={[{ required: true, message: '请选择日期' }]}
              >
                <DatePicker style={{ width: '100%' }} />
              </Form.Item>
            </Col>
          </Row>

          <Row gutter={16}>
            <Col span={12}>
              <Form.Item
                name="journalType"
                label="日志类型"
                rules={[{ required: true, message: '请选择类型' }]}
              >
                <Select
                  options={journalTypeOptions}
                  placeholder="选择日志类型"
                />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item
                label="关联股票"
              >
                <Select
                  allowClear
                  showSearch
                  placeholder="选择或输入股票"
                  optionFilterProp="children"
                  filterOption={(input, option) =>
                    (option?.label ?? '').toLowerCase().includes(input.toLowerCase())
                  }
                  options={stockOptions.map(so => ({
                    value: so.stockCode,
                    label: `${so.stockName} (${so.stockCode})`,
                    stockName: so.stockName,
                  }))}
                  onChange={(value, option: any) => {
                    if (value && option) {
                      form.setFieldsValue({
                        stockCode: value,
                        stockName: option.stockName,
                      })
                    } else {
                      form.setFieldsValue({
                        stockCode: undefined,
                        stockName: undefined,
                      })
                    }
                  }}
                />
              </Form.Item>
            </Col>
          </Row>

          {/* 关联选择器 */}
          <Row gutter={16}>
            <Col span={12}>
              <Form.Item
                name="tradeSetId"
                label="关联完整交易"
                extra="选择关联的完整交易，可进一步关联具体操作"
              >
                <Select
                  allowClear
                  placeholder="选择完整交易"
                  onChange={(value) => setSelectedTradeSetId(value)}
                  options={tradeSetsForLink.map(ts => ({
                    value: ts.tradeSetId,
                    label: `${ts.stockName} (${ts.startDate}) ${ts.status === 'OPEN' ? '持仓中' : '已平仓'}`,
                  }))}
                />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item
                name="operationId"
                label="关联具体操作"
                extra="关联建仓/加仓/做T/平仓等具体操作"
              >
                <Select
                  allowClear
                  placeholder="先选择完整交易，再选择具体操作"
                  disabled={!selectedTradeSetId}
                  options={
                    (tradeSetsForLink.find(ts => ts.tradeSetId === selectedTradeSetId)?.operations || [])
                      .map(op => ({
                        value: op.operationId,
                        label: op.description,
                      }))
                  }
                />
              </Form.Item>
            </Col>
          </Row>

          <Form.Item
            name="content"
            label="内容"
            rules={[{ required: true, message: '请输入内容' }]}
          >
            <TextArea
              rows={8}
              placeholder="记录你的交易想法、分析、反思..."
            />
          </Form.Item>

          <Row gutter={16}>
            <Col span={12}>
              <Form.Item
                name="emotionScore"
                label="情绪评分"
                extra="交易时的情绪状态，1-5分"
              >
                <Rate />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item
                name="executionScore"
                label="执行符合度"
                extra="执行与计划的符合程度，1-5分"
              >
                <Rate />
              </Form.Item>
            </Col>
          </Row>

          <Form.Item
            name="tags"
            label="标签"
            extra="多个标签用逗号分隔"
          >
            <Select
              mode="tags"
              tokenSeparators={[',']}
              style={{ width: '100%' }}
              placeholder="输入标签，用逗号分隔"
              options={allTags.map(tag => ({ value: tag, label: tag }))}
              open={false}
            />
          </Form.Item>

          <Form.Item
            name="actionItems"
            label="后续行动"
          >
            <TextArea
              rows={3}
              placeholder="记录需要后续跟进的事项..."
            />
          </Form.Item>
        </Form>
      </Modal>

      {/* 查看模态框 */}
      <Modal
        title="日志详情"
        open={isViewModalOpen}
        onCancel={() => {
          setIsViewModalOpen(false)
          setViewJournal(null)
        }}
        footer={null}
        width={700}
      >
        {viewJournal && (
          <Card bordered={false}>
            <Descriptions column={2} style={{ marginBottom: 16 }}>
              <Descriptions.Item label="日期">
                {viewJournal.journalDate}
              </Descriptions.Item>
              <Descriptions.Item label="类型">
                <Tag color={
                  viewJournal.journalType === 'BUY_ANALYSIS' ? 'blue' :
                  viewJournal.journalType === 'HOLD_OBSERVATION' ? 'orange' :
                  viewJournal.journalType === 'SELL_REFLECTION' ? 'red' :
                  viewJournal.journalType === 'DAILY_REVIEW' ? 'green' : 'default'
                }>
                  {getJournalTypeLabel(viewJournal.journalType)}
                </Tag>
              </Descriptions.Item>
              {(viewJournal.stockCode || viewJournal.stockName) && (
                <Descriptions.Item label="关联股票">
                  {viewJournal.stockCode} {viewJournal.stockName}
                </Descriptions.Item>
              )}
              {viewJournal.tradeSetId && (
                <Descriptions.Item label="关联交易">
                  #{viewJournal.tradeSetId}
                  {viewJournal.operationId && ` (操作 #${viewJournal.operationId})`}
                </Descriptions.Item>
              )}
              {viewJournal.emotionScore && (
                <Descriptions.Item label="情绪评分">
                  <Rate disabled value={viewJournal.emotionScore} />
                </Descriptions.Item>
              )}
              {viewJournal.executionScore && (
                <Descriptions.Item label="执行符合度">
                  <Rate disabled value={viewJournal.executionScore} />
                </Descriptions.Item>
              )}
            </Descriptions>

            <Title level={5}>标题</Title>
            <Paragraph style={{ fontSize: 16, fontWeight: 500 }}>
              {viewJournal.title}
            </Paragraph>

            <Title level={5}>内容</Title>
            <Paragraph style={{ whiteSpace: 'pre-wrap', lineHeight: 1.8 }}>
              {viewJournal.content}
            </Paragraph>

            {viewJournal.tags && (
              <>
                <Title level={5}>标签</Title>
                <div style={{ marginBottom: 16 }}>
                  {viewJournal.tags.split(',').map((tag, i) => (
                    <Tag key={i} color="blue">
                      {tag.trim()}
                    </Tag>
                  ))}
                </div>
              </>
            )}

            {viewJournal.actionItems && (
              <>
                <Title level={5}>后续行动</Title>
                <Paragraph style={{ whiteSpace: 'pre-wrap' }}>
                  {viewJournal.actionItems}
                </Paragraph>
              </>
            )}

            <div style={{ textAlign: 'right', color: '#999', fontSize: 12, marginTop: 24 }}>
              创建于: {dayjs(viewJournal.createdAt).format('YYYY-MM-DD HH:mm')}
              {viewJournal.updatedAt !== viewJournal.createdAt && (
                <>
                  <br />
                  更新于: {dayjs(viewJournal.updatedAt).format('YYYY-MM-DD HH:mm')}
                </>
              )}
            </div>
          </Card>
        )}
      </Modal>
    </div>
  )
}
