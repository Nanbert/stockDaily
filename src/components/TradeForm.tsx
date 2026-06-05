import { Form, Input, InputNumber, Select, DatePicker, Button, Modal, AutoComplete } from 'antd'
import { useEffect, useState } from 'react'
import dayjs from 'dayjs'
import { searchStocks } from '@/data/stockList'
import { positionApi } from '@/api/position'
import type { Trade, CreateTradeDto, UpdateTradeDto, Position } from '@/types'

interface TradeFormProps {
  visible: boolean
  editingTrade?: Trade | null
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
  onCancel,
  onSubmit,
}: TradeFormProps) {
  const [form] = Form.useForm()
  const [searchOptions, setSearchOptions] = useState<{ value: string; label: string; name: string }[]>([])
  const [positionStocks, setPositionStocks] = useState<Position[]>([])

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
      setSearchOptions([])
    } else if (visible && !editingTrade) {
      form.resetFields()
      setSearchOptions(
        positionStocks.map(p => ({
          value: p.stock_code,
          label: `${p.stock_code}  ${p.stock_name}（持仓 ${p.quantity}股）`,
          name: p.stock_name,
        }))
      )
      form.setFieldsValue({
        trade_date: dayjs(),
        commission: 0,
        stamp_tax: 0,
        transfer_fee: 0,
      })
    }
  }, [visible, editingTrade, form])

  useEffect(() => {
    if (visible && !editingTrade) {
      positionApi.getPositions().then(setPositionStocks).catch(() => setPositionStocks([]))
    }
  }, [visible, editingTrade])

  const handleStockSearch = (value: string) => {
    if (!value || value.trim() === '') {
      setSearchOptions(
        positionStocks.map(p => ({
          value: p.stock_code,
          label: `${p.stock_code}  ${p.stock_name}（持仓 ${p.quantity}股）`,
          name: p.stock_name,
        }))
      )
      return
    }
    const results = searchStocks(value)
    setSearchOptions(
      results.slice(0, 50).map(stock => ({
        value: stock.code,
        label: `${stock.code}  ${stock.name}`,
        name: stock.name,
      }))
    )
  }

  const handleStockSelect = (value: string) => {
    const found = searchOptions.find(opt => opt.value === value)
    if (found) {
      form.setFieldsValue({ stock_name: found.name })
    }
  }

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
        <Form.Item name="stock_code" label="股票代码" rules={[{ required: true, message: '请选择或输入股票代码' }]}>
          <AutoComplete
            options={searchOptions}
            onSearch={handleStockSearch}
            onSelect={handleStockSelect}
            placeholder="输入代码或名称搜索"
            allowClear
            filterOption={false}
          />
        </Form.Item>
        <Form.Item name="stock_name" label="股票名称">
          <Input disabled placeholder="选择股票后自动填充" />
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
