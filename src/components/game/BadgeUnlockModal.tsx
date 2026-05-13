import { useEffect, useState } from 'react'
import { Modal, Carousel } from 'antd'
import { gameApi, Badge } from '@/api'

const RARITY_COLORS: Record<string, string> = {
  common: '#8c8c8c',
  rare: '#1890ff',
  epic: '#722ed1',
  legendary: '#faad14',
}

export default function BadgeUnlockModal() {
  const [badges, setBadges] = useState<Badge[]>([])
  const [open, setOpen] = useState(false)

  useEffect(() => {
    gameApi.getNewlyUnlockedBadges().then(list => {
      if (list.length > 0) {
        setBadges(list)
        setOpen(true)
      }
    })
  }, [])

  const handleClose = async () => {
    await gameApi.markBadgesCelebrated(badges.map(b => b.id))
    setOpen(false)
    setBadges([])
  }

  return (
    <Modal
      open={open}
      onCancel={handleClose}
      onOk={handleClose}
      title="🎉 新徽章解锁！"
      width={420}
      okText="收下"
      cancelText="关闭"
    >
      <Carousel autoplay autoplaySpeed={3000}>
        {badges.map(b => (
          <div key={b.id} style={{ textAlign: 'center', padding: '24px 8px' }}>
            <div
              style={{
                fontSize: '80px',
                color: RARITY_COLORS[b.rarity] || '#666',
                marginBottom: 16,
              }}
            >
              {b.category === 'holding' && '🌳'}
              {b.category === 't' && '⚡'}
              {b.category === 'milestone' && '🏆'}
              {b.category === 'punishment' && '🐢'}
            </div>
            <div style={{ fontSize: 20, fontWeight: 600, marginBottom: 8 }}>
              {b.badge_name}
            </div>
            <div style={{ color: '#999', marginBottom: 8 }}>
              稀有度: {b.rarity}
            </div>
            <div style={{ fontSize: 12, color: '#666', lineHeight: 1.6 }}>
              {b.unlocked_at && `解锁时间: ${b.unlocked_at}`}
            </div>
          </div>
        ))}
      </Carousel>
    </Modal>
  )
}
