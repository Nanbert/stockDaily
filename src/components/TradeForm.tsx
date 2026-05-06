import { Form, Input, InputNumber, Select, DatePicker, Button, Modal } from 'antd'
import { useEffect } from 'react'
import dayjs from 'dayjs'
import type { Trade, Position, CreateTradeDto, UpdateTradeDto } from '@/types'

interface TradeFormProps {
  visible: boolean
  editingTrade?: Trade | null
  positions: Position[]
  onCancel: () => void
  onSubmit: (data: CreateTradeDto | UpdateTradeDto) => Promise<void>
}

/**
 * 交易表单组件
 * 用于添加或编辑交易记录
 */
export default function TradeForm({
  visible,
  editingTrade,
  positions,
  onCancel,
  onSubmit,
}: TradeFormProps) {
  const [form] = Form.useForm()

  // 编辑模式下填充表单
  useEffect(() => {
    if (visible && editingTrade) {
      form.setFieldsValue({
        stock_code: editingTrade.stock_code,
        stock_name: editingTrade.stock_name,
        trade_type: editingTrade.trade_type,
        trade_date: dayjs(editingTrade.trade_date),
        quantity: editingTrade.quantity,
        price: editingTrade.price,
        commission: editingTrade.commission,
        stamp_tax: editingTrade.stamp_tax,
        transfer_fee: editingTrade.transfer_fee,
        notes: editingTrade.notes,
      })
    } else if (visible && !editingTrade) {
      form.resetFields()
      // 预填默认值
      if (positions.length > 0) {
        form.setFieldsValue({
          stock_code: positions[0].stock_code,
          stock_name: positions[0].stock_name,
          trade_date: dayjs(),
          commission: 0,
          stamp_tax: 0,
          transfer_fee: 0,
        })
      }
    }
  }, [visible, editingTrade, positions, form])

  const handleSubmit = async (values: any) => {
    const tradeData: CreateTradeDto = {
      stock_code: values.stock_code,
      stock_name: values.stock_name,
      trade_type: values.trade_type,
      trade_date: values.trade_date.format('YYYY-MM-DD'),
      quantity: values.quantity,
      price: values.price,
      commission: values.commission || 0,
      stamp_tax: values.stamp_tax || 0,
      transfer_fee: values.transfer_fee || 0,
      notes: values.notes || null,
    }
    await onSubmit(tradeData)
    form.resetFields()
  }

  return (
    <Modal
      title={editingTrade ? '编辑交易记录' : '添加交易记录'}
      open={visible}
      onCancel={onCancel}
      footer={null}
    >
      <Form form={form} layout="vertical" onFinish={handleSubmit}>
        <Form.Item name="stock_code" label="股票代码" rules={[{ required: true }]}>
          {positions.length > 0 ? (
            <Select
              showSearch
              placeholder="选择或输入股票代码"
              optionFilterProp="children"
              onChange={(value) => {
                const pos = positions.find(p => p.stock_code === value)
                if (pos) form.setFieldValue('stock_name', pos.stock_name)
              }}
            >
              {positions.map(p => (
                <Select.Option key={p.stock_code} value={p.stock_code}>
                  {p.stock_code} ({p.stock_name})
                </Select.Option>
              ))}
            </Select>
          ) : (
            <Input placeholder="如 600519" />
          )}
        </Form.Item>
        <Form.Item name="stock_name" label="股票名称" rules={[{ required: true }]}>
          <Input placeholder="如 贵州茅台" />
        </Form.Item>
        <Form.Item name="trade_type" label="交易类型" rules={[{ required: true }]}>
          <Select>
            <Select.Option value="BUY">买入</Select.Option>
            <Select.Option value="SELL">卖出</Select.Option>
          </Select>
        </Form.Item>
        <Form.Item name="trade_date" label="交易日期" rules={[{ required: true }]} initialValue={dayjs()}>
          <DatePicker style={{ width: '100%' }} />
        </Form.Item>
        <Form.Item name="quantity" label="数量" rules={[{ required: true }]}>
          <InputNumber style={{ width: '100%' }} min={1} />
        </Form.Item>
        <Form.Item name="price" label="价格" rules={[{ required: true }]}>
          <InputNumber style={{ width: '100%' }} min={0} step={0.01} />
        </Form.Item>
        <Form.Item label="费用（留空则自动计算）">
          <div style={{ display: 'flex', gap: '8px' }}>
            <Form.Item name="commission" style={{ flex: 1, marginBottom: 0 }}>
              <InputNumber style={{ width: '100%' }} min={0} step={0.01} placeholder="佣金" />
            </Form.Item>
            <Form.Item name="stamp_tax" style={{ flex: 1, marginBottom: 0 }}>
              <InputNumber style={{ width: '100%' }} min={0} step={0.01} placeholder="印花税" />
            </Form.Item>
            <Form.Item name="transfer_fee" style={{ flex: 1, marginBottom: 0 }}>
              <InputNumber style={{ width: '100%' }} min={0} step={0.01} placeholder="过户费" />
            </Form.Item>
          </div>
        </Form.Item>
        <Form.Item name="notes" label="备注">
          <Input.TextArea rows={2} />
        </Form.Item>
        <Form.Item>
          <Button type="primary" htmlType="submit" style={{ width: '100%' }}>
            保存
          </Button>
        </Form.Item>
      </Form>
    </Modal>
  )
}
