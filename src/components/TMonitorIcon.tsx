// T 仔可爱图标组件
interface TMonitorIconProps {
  size?: number
  animated?: boolean
  edgeMode?: 'none' | 'left' | 'right' | 'top' | 'bottom' // 边缘隐藏模式
  isMonitoring?: boolean // 是否处于盯盘工作状态
}

export default function TMonitorIcon({ size = 48, animated = true, edgeMode = 'none', isMonitoring = false }: TMonitorIconProps) {
  // ========== 边缘隐藏模式：T 仔扒在窗口边缘 ==========
  // 所有方向都展示同样的"上半身"视图，仅做旋转：
  // bottom=0°（正立扒在底部）, top=180°（倒立扒在顶部）, left=90°, right=-90°
  if (edgeMode !== 'none') {
    const rotation =
      edgeMode === 'bottom' ? 0
      : edgeMode === 'top' ? 180
      : edgeMode === 'left' ? 90
      : -90 // right

    // SVG 始终按 viewBox 64:36 的比例渲染，保证 T 仔脸的实际大小一致
    // 左右方向通过 CSS rotate 旋转 90°，视觉上自然变成竖向贴边
    return (
      <svg
        width={size}
        height={size * 0.55}
        viewBox="0 0 64 36"
        style={{
          display: 'block',
          transform: `rotate(${rotation}deg)`,
          transformOrigin: 'center center',
          overflow: 'visible',
        }}
      >
        {/* 头部 */}
        <circle cx="32" cy="20" r="18" fill="#67C23A" />

        {/* 眼睛 */}
        <ellipse cx="24" cy="18" rx="6" ry="7" fill="white" />
        <ellipse cx="40" cy="18" rx="6" ry="7" fill="white" />
        <circle cx="25" cy="19" r="3.5" fill="#333" />
        <circle cx="41" cy="19" r="3.5" fill="#333" />
        <circle cx="23" cy="17" r="1.3" fill="white" />
        <circle cx="39" cy="17" r="1.3" fill="white" />

        {/* 触角 */}
        <line x1="22" y1="4" x2="18" y2="-1" stroke="#67C23A" strokeWidth="3" strokeLinecap="round" />
        <circle cx="17" cy="-2" r="3" fill="#95E175" />
        <line x1="42" y1="4" x2="46" y2="-1" stroke="#67C23A" strokeWidth="3" strokeLinecap="round" />
        <circle cx="47" cy="-2" r="3" fill="#95E175" />

        {/* 爪子扒在边缘上 */}
        <ellipse cx="20" cy="34" rx="5" ry="4" fill="#67C23A" />
        <ellipse cx="44" cy="34" rx="5" ry="4" fill="#67C23A" />

        {/* 腮红 */}
        <ellipse cx="18" cy="24" rx="3.5" ry="2" fill="#FFB6C1" opacity="0.5" />
        <ellipse cx="46" cy="24" rx="3.5" ry="2" fill="#FFB6C1" opacity="0.5" />
      </svg>
    )
  }

  // ========== 正常模式：完整的 T 仔形象 ==========
  // 盯盘模式 vs 休闲模式
  const animStyle = isMonitoring
    ? animated ? { animation: 'tFocus 3s infinite ease-in-out', display: 'block' } : { display: 'block' }
    : animated ? { animation: 'tBounce 2s infinite ease-in-out', display: 'block' } : { display: 'block' }

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      style={animStyle}
    >
      <style>
        {`
          @keyframes tBounce {
            0%, 100% { transform: translateY(0); }
            50% { transform: translateY(-4px); }
          }
          @keyframes tFocus {
            0%, 100% { transform: translateY(0) rotate(0deg); }
            50% { transform: translateY(-1px) rotate(0.5deg); }
          }
          @keyframes blink {
            0%, 92%, 100% { transform: scaleY(1); }
            96% { transform: scaleY(0.1); }
          }
        `}
      </style>
      {/* 身体 */}
      <ellipse cx="32" cy="38" rx="20" ry="18" fill="#67C23A" />

      {/* 头部 */}
      <circle cx="32" cy="28" r="18" fill="#67C23A" />

      {/* 左眼白 - 盯盘时添加眨眼动画 */}
      <ellipse cx="24" cy="24" rx="7" ry={isMonitoring ? 7 : 8} fill="white" style={isMonitoring && animated ? { animation: 'blink 4s infinite', transformOrigin: '24px 24px' } : {}} />
      {/* 左瞳孔 - 盯盘时向下看 */}
      <circle cx={isMonitoring ? 24.5 : 25} cy={isMonitoring ? 27 : 25} r={isMonitoring ? 3 : 4} fill="#333" />
      {/* 左眼高光 */}
      <circle cx={isMonitoring ? 23 : 23} cy={isMonitoring ? 25 : 23} r="1.2" fill="white" />

      {/* 右眼白 */}
      <ellipse cx="40" cy="24" rx="7" ry={isMonitoring ? 7 : 8} fill="white" style={isMonitoring && animated ? { animation: 'blink 4s infinite 0.2s', transformOrigin: '40px 24px' } : {}} />
      {/* 右瞳孔 - 盯盘时向下看 */}
      <circle cx={isMonitoring ? 39.5 : 41} cy={isMonitoring ? 27 : 25} r={isMonitoring ? 3 : 4} fill="#333" />
      {/* 右眼高光 */}
      <circle cx={isMonitoring ? 38 : 39} cy={isMonitoring ? 25 : 23} r="1.2" fill="white" />

      {/* 嘴巴 - 盯盘时更专注 */}
      <path
        d={isMonitoring ? "M27 35 Q32 37 37 35" : "M26 34 Q32 40 38 34"}
        stroke="#333"
        strokeWidth="2"
        fill="none"
        strokeLinecap="round"
      />

      {/* 左触角 */}
      <line x1="22" y1="12" x2="18" y2="5" stroke="#67C23A" strokeWidth="3" strokeLinecap="round" />
      <circle cx="17" cy="4" r="3" fill="#95E175" />

      {/* 右触角 */}
      <line x1="42" y1="12" x2="46" y2="5" stroke="#67C23A" strokeWidth="3" strokeLinecap="round" />
      <circle cx="47" cy="4" r="3" fill="#95E175" />

      {/* 盯盘模式：双手捧着手机 */}
      {isMonitoring && (
        <>
          {/* 手机 */}
          <rect x="24" y="40" width="16" height="18" rx="2" fill="#333" />
          <rect x="25.5" y="41.5" width="13" height="14" rx="1" fill="#1890ff" />
          {/* 屏幕反光 */}
          <rect x="26" y="42" width="4" height="2" rx="0.5" fill="#69c0ff" opacity="0.6" />
          {/* K线示意 */}
          <rect x="28" y="46" width="2" height="4" fill="#52c41a" />
          <rect x="32" y="45" width="2" height="5" fill="#52c41a" />
          <rect x="36" y="47" width="2" height="3" fill="#ff4d4f" />

          {/* 左手臂 - 捧着手机 */}
          <ellipse cx="21" cy="48" rx="4" ry="5" fill="#67C23A" />
          {/* 右手臂 - 捧着手机 */}
          <ellipse cx="43" cy="48" rx="4" ry="5" fill="#67C23A" />
        </>
      )}

      {/* 休闲模式：手臂自然张开 */}
      {!isMonitoring && (
        <>
          {/* 左手臂 */}
          <ellipse cx="12" cy="40" rx="5" ry="4" fill="#67C23A" />
          {/* 右手臂 */}
          <ellipse cx="52" cy="40" rx="5" ry="4" fill="#67C23A" />
        </>
      )}

      {/* 腮红 */}
      <ellipse cx="18" cy="30" rx="4" ry="2" fill="#FFB6C1" opacity="0.5" />
      <ellipse cx="46" cy="30" rx="4" ry="2" fill="#FFB6C1" opacity="0.5" />
    </svg>
  )
}
