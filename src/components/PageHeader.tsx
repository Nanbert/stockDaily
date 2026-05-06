import { Button, Space } from 'antd'
import { ReloadOutlined, PlusOutlined } from '@ant-design/icons'

interface PageHeaderProps {
  title: string
  onReload?: () => void
  onAdd?: () => void
  addText?: string
  extra?: React.ReactNode
}

/**
 * 通用页面头部组件
 * 包含标题、刷新按钮、添加按钮和其他自定义操作
 */
export default function PageHeader({
  title,
  onReload,
  onAdd,
  addText = '添加',
  extra,
}: PageHeaderProps) {
  return (
    <div style={{ marginBottom: 16, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
      <h1 style={{ margin: 0 }}>{title}</h1>
      <Space>
        {extra}
        {onReload && (
          <Button icon={<ReloadOutlined />} onClick={onReload}>
            刷新
          </Button>
        )}
        {onAdd && (
          <Button type="primary" icon={<PlusOutlined />} onClick={onAdd}>
            {addText}
          </Button>
        )}
      </Space>
    </div>
  )
}
