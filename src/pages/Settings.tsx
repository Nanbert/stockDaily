import { Card, Form, InputNumber, Switch, Button, message, Spin, Input } from 'antd'
import { useState, useEffect } from 'react'
import { configApi } from '@/api'
import { useGameSettings } from '@/store/gameSettingsStore'

export default function Settings() {
  const [form] = Form.useForm()
  const [loading, setLoading] = useState(false)
  const gameSettings = useGameSettings()

  useEffect(() => {
    if (!gameSettings.loaded) {
      gameSettings.load()
    }
  }, [gameSettings])

  const loadFeeConfig = async () => {
    try {
      const config = await configApi.getFeeConfig()
      form.setFieldsValue({
        commission_rate: config.commission_rate * 100,
        stamp_tax_rate: config.stamp_tax_rate * 100,
        transfer_fee_rate: config.transfer_fee_rate * 100,
        min_commission: config.min_commission,
      })
    } catch (e) {
      console.error('加载费率配置失败:', e)
      message.error('加载费率配置失败')
    }
  }

  useEffect(() => {
    loadFeeConfig()
  }, [])

  const handleSaveFeeConfig = async (values: any) => {
    setLoading(true)
    try {
      await configApi.updateFeeConfig({
        commission_rate: values.commission_rate / 100,
        stamp_tax_rate: values.stamp_tax_rate / 100,
        transfer_fee_rate: values.transfer_fee_rate / 100,
        min_commission: values.min_commission,
      })
      message.success('费率配置已保存')
      await loadFeeConfig()
    } catch (e: any) {
      message.error('保存失败: ' + e)
    } finally {
      setLoading(false)
    }
  }

  return (
    <div>
      <h1 style={{ marginBottom: 24 }}>设置</h1>

      <Card title="交易费率配置" style={{ marginBottom: 16 }}>
        <Spin spinning={loading}>
          <Form
            form={form}
            layout="vertical"
            onFinish={handleSaveFeeConfig}
          >
            <Form.Item
              name="commission_rate"
              label="佣金费率 (%)"
              tooltip="按成交金额比例收取，默认 0.03%"
              initialValue={0.03}
            >
              <InputNumber
                style={{ width: '100%' }}
                min={0}
                max={1}
                step={0.001}
                decimalSeparator="."
                precision={3}
              />
            </Form.Item>
            <Form.Item
              name="min_commission"
              label="最低佣金 (元)"
              tooltip="单笔交易佣金不足此金额时按此金额收取，默认 5 元"
              initialValue={5}
            >
              <InputNumber
                style={{ width: '100%' }}
                min={0}
                step={0.01}
                precision={2}
              />
            </Form.Item>
            <Form.Item
              name="stamp_tax_rate"
              label="印花税税率 (%)"
              tooltip="仅卖出时收取，默认 0.05%"
              initialValue={0.05}
            >
              <InputNumber
                style={{ width: '100%' }}
                min={0}
                max={1}
                step={0.001}
                precision={3}
              />
            </Form.Item>
            <Form.Item
              name="transfer_fee_rate"
              label="过户费费率 (%)"
              tooltip="按成交金额比例收取，默认 0.001%"
              initialValue={0.001}
            >
              <InputNumber
                style={{ width: '100%' }}
                min={0}
                max={0.1}
                step={0.0001}
                precision={4}
              />
            </Form.Item>
            <Form.Item>
              <Button type="primary" htmlType="submit" loading={loading}>
                保存费率配置
              </Button>
              <Button
                style={{ marginLeft: 8 }}
                onClick={() => {
                  form.setFieldsValue({
                    commission_rate: 0.03,
                    stamp_tax_rate: 0.05,
                    transfer_fee_rate: 0.001,
                    min_commission: 5,
                  })
                }}
              >
                恢复默认
              </Button>
            </Form.Item>
          </Form>
        </Spin>
      </Card>

      <Card title="🎮 游戏化功能" style={{ marginBottom: 16 }}>
        <Form layout="vertical">
          <Form.Item label="🌳 投资树" extra="在持仓列表与农场页展示树形可视化">
            <Switch
              checked={gameSettings.treeEnabled}
              onChange={(v) => gameSettings.set('TREE', v).then(() => message.success('已保存'))}
            />
          </Form.Item>
          <Form.Item label="🐦 T 仔做T助手" extra="开启后 Dashboard 出现可拖拽悬浮球">
            <Switch
              checked={gameSettings.tBirdEnabled}
              onChange={(v) => gameSettings.set('T_BIRD', v).then(() => message.success('已保存'))}
            />
          </Form.Item>
          <Form.Item label="🏆 徽章成就" extra="开启后农场页展示徽章墙">
            <Switch
              checked={gameSettings.badgesEnabled}
              onChange={(v) => gameSettings.set('BADGES', v).then(() => message.success('已保存'))}
            />
          </Form.Item>
        </Form>
      </Card>

      <Card title="通用设置" style={{ marginBottom: 16 }}>
        <Form layout="vertical">
          <Form.Item name="autoCalculateRisk" label="自动计算风险评分" valuePropName="checked" initialValue={true}>
            <Switch />
          </Form.Item>
          <Form.Item name="riskAlertThreshold" label="风险报警阈值" initialValue={50}>
            <Input type="number" min={0} max={100} />
          </Form.Item>
          <Form.Item>
            <Button type="primary">
              保存设置
            </Button>
          </Form.Item>
        </Form>
      </Card>

      <Card title="数据管理">
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <Button>导出交易数据 (CSV)</Button>
          <Button>导入交易数据</Button>
          <Button danger>重置所有数据</Button>
        </div>
      </Card>
    </div>
  )
}
