import React from 'react';
import { Tooltip } from 'antd';

interface InvestmentTreeProps {
  level: number; // 1-5
  size?: number; // 图标大小
  profitRate?: number; // 盈亏比例，用于决定颜色
  showTooltip?: boolean;
  treeState?: {
    total_score: number;
    profit_score: number;
    t_score: number;
    time_score: number;
    hold_days: number;
    t_success_count: number;
  };
  /** 特殊状态动画。播放完一次后调用 onAnimationEnd */
  specialState?: 'tSuccess' | 'tFail' | 'deepLoss' | 'surge';
  onAnimationEnd?: () => void;
}

/**
 * 投资树 SVG 组件 - 卡通风格
 * 等级 1: 小种子
 * 等级 2: 小苗
 * 等级 3: 小树
 * 等级 4: 大树
 * 等级 5+: 古树（金色果实）
 */
const InvestmentTree: React.FC<InvestmentTreeProps> = ({
  level,
  size = 32,
  profitRate = 0,
  showTooltip = true,
  treeState,
  specialState,
  onAnimationEnd,
}) => {
  // 根据盈亏决定主色调
  const getTreeColor = () => {
    if (profitRate > 0.05) return '#52c41a'; // 深绿 - 盈利 > 5%
    if (profitRate > 0) return '#73d13d'; // 浅绿 - 微盈
    if (profitRate > -0.05) return '#8c8c8c'; // 灰色 - 微亏
    return '#ff4d4f'; // 红色 - 亏损 > 5%
  };

  const mainColor = getTreeColor();
  const trunkColor = '#8B4513';

  // 等级 1: 种子
  const SeedTree = () => (
    <svg width={size} height={size} viewBox="0 0 32 32" fill="none">
      {/* 土壤 */}
      <ellipse cx="16" cy="28" rx="10" ry="3" fill="#5D4037" opacity="0.6" />
      {/* 种子 */}
      <ellipse cx="16" cy="24" rx="5" ry="6" fill={mainColor} opacity="0.9" />
      <ellipse cx="16" cy="22" rx="3" ry="4" fill="#fff" opacity="0.3" />
      {/* 小芽尖 */}
      <path d="M16 18 L16 14" stroke="#4CAF50" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );

  // 等级 2: 小苗
  const SaplingTree = () => (
    <svg width={size} height={size} viewBox="0 0 32 32" fill="none">
      {/* 土壤 */}
      <ellipse cx="16" cy="28" rx="10" ry="3" fill="#5D4037" opacity="0.6" />
      {/* 树干 */}
      <rect x="14.5" y="18" width="3" height="10" fill={trunkColor} rx="1" />
      {/* 3 片叶子 */}
      <ellipse cx="10" cy="16" rx="4" ry="5" fill={mainColor} />
      <ellipse cx="16" cy="12" rx="4" ry="5" fill={mainColor} />
      <ellipse cx="22" cy="16" rx="4" ry="5" fill={mainColor} />
      {/* 叶子高光 */}
      <ellipse cx="10" cy="15" rx="1.5" ry="2" fill="#fff" opacity="0.4" />
      <ellipse cx="16" cy="11" rx="1.5" ry="2" fill="#fff" opacity="0.4" />
      <ellipse cx="22" cy="15" rx="1.5" ry="2" fill="#fff" opacity="0.4" />
    </svg>
  );

  // 等级 3: 小树
  const YoungTree = () => (
    <svg width={size} height={size} viewBox="0 0 32 32" fill="none">
      {/* 土壤 */}
      <ellipse cx="16" cy="29" rx="10" ry="2" fill="#5D4037" opacity="0.6" />
      {/* 树干 */}
      <rect x="14" y="18" width="4" height="11" fill={trunkColor} rx="1" />
      {/* 树冠 - 多层圆形 */}
      <ellipse cx="16" cy="14" rx="9" ry="10" fill={mainColor} opacity="0.9" />
      <ellipse cx="11" cy="10" rx="5" ry="6" fill={mainColor} />
      <ellipse cx="21" cy="10" rx="5" ry="6" fill={mainColor} />
      {/* 小花 */}
      <circle cx="16" cy="8" r="2.5" fill="#FF69B4" />
      <circle cx="16" cy="8" r="1" fill="#FFD700" />
      {/* 高光 */}
      <ellipse cx="13" cy="11" rx="2" ry="3" fill="#fff" opacity="0.3" />
    </svg>
  );

  // 等级 4: 大树
  const MatureTree = () => (
    <svg width={size} height={size} viewBox="0 0 32 32" fill="none">
      {/* 土壤 */}
      <ellipse cx="16" cy="30" rx="11" ry="2" fill="#5D4037" opacity="0.6" />
      {/* 树干 - 更粗 */}
      <rect x="13" y="18" width="6" height="12" fill={trunkColor} rx="1" />
      {/* 树冠 - 更大更密 */}
      <ellipse cx="16" cy="13" rx="11" ry="12" fill={mainColor} opacity="0.9" />
      <ellipse cx="9" cy="9" rx="6" ry="7" fill={mainColor} />
      <ellipse cx="23" cy="9" rx="6" ry="7" fill={mainColor} />
      {/* 3 朵花 */}
      <circle cx="10" cy="6" r="2" fill="#FF69B4" />
      <circle cx="16" cy="5" r="2" fill="#FF69B4" />
      <circle cx="22" cy="6" r="2" fill="#FF69B4" />
      {/* 1 个果实 */}
      <circle cx="18" cy="12" r="2.5" fill="#FFA500" />
      <circle cx="18" cy="12" r="1" fill="#FF8C00" />
      {/* 高光 */}
      <ellipse cx="12" cy="10" rx="2" ry="3" fill="#fff" opacity="0.3" />
      <ellipse cx="20" cy="8" rx="1.5" ry="2" fill="#fff" opacity="0.3" />
    </svg>
  );

  // 等级 5: 古树
  const AncientTree = () => (
    <svg width={size} height={size} viewBox="0 0 32 32" fill="none">
      {/* 土壤 - 更宽 */}
      <ellipse cx="16" cy="30" rx="12" ry="2" fill="#5D4037" opacity="0.7" />
      {/* 树干 - 最粗，带年轮效果 */}
      <rect x="12" y="18" width="8" height="12" fill={trunkColor} rx="1" />
      <rect x="13" y="19" width="1" height="10" fill="#6D4C41" opacity="0.5" />
      <rect x="18" y="19" width="1" height="10" fill="#6D4C41" opacity="0.5" />
      {/* 巨大树冠 */}
      <ellipse cx="16" cy="12" rx="12" ry="13" fill={mainColor} opacity="0.95" />
      <ellipse cx="8" cy="8" rx="6" ry="7" fill={mainColor} />
      <ellipse cx="24" cy="8" rx="6" ry="7" fill={mainColor} />
      <ellipse cx="16" cy="5" rx="5" ry="5" fill={mainColor} />
      {/* 5 朵花 */}
      <circle cx="8" cy="5" r="1.5" fill="#FF69B4" />
      <circle cx="13" cy="4" r="1.5" fill="#FF69B4" />
      <circle cx="19" cy="4" r="1.5" fill="#FF69B4" />
      <circle cx="24" cy="5" r="1.5" fill="#FF69B4" />
      <circle cx="16" cy="2" r="1.5" fill="#FF69B4" />
      {/* 5 个金色果实 */}
      <circle cx="10" cy="10" r="2" fill="#FFD700" stroke="#DAA520" strokeWidth="0.5" />
      <circle cx="14" cy="8" r="2" fill="#FFD700" stroke="#DAA520" strokeWidth="0.5" />
      <circle cx="18" cy="8" r="2" fill="#FFD700" stroke="#DAA520" strokeWidth="0.5" />
      <circle cx="22" cy="10" r="2" fill="#FFD700" stroke="#DAA520" strokeWidth="0.5" />
      <circle cx="16" cy="13" r="2" fill="#FFD700" stroke="#DAA520" strokeWidth="0.5" />
      {/* 光环效果 - 满级特效 */}
      <circle cx="16" cy="12" r="14" stroke="#FFD700" strokeWidth="0.5" fill="none" opacity="0.4" />
      <circle cx="16" cy="12" r="15" stroke="#FFD700" strokeWidth="0.3" fill="none" opacity="0.2" />
      {/* 高光 */}
      <ellipse cx="11" cy="9" rx="2" ry="3" fill="#fff" opacity="0.3" />
      <ellipse cx="21" cy="9" rx="2" ry="3" fill="#fff" opacity="0.3" />
    </svg>
  );

  // 渲染对应等级的树
  const renderTree = () => {
    const clampedLevel = Math.min(Math.max(level, 1), 5);
    switch (clampedLevel) {
      case 1:
        return <SeedTree />;
      case 2:
        return <SaplingTree />;
      case 3:
        return <YoungTree />;
      case 4:
        return <MatureTree />;
      case 5:
        return <AncientTree />;
      default:
        return <SeedTree />;
    }
  };

  const levelNames = ['种子', '小苗', '小树', '大树', '古树'];
  const currentLevelName = levelNames[Math.min(Math.max(level - 1, 0), 4)];

  const animationStyle = `
    @keyframes treeGoldFlash {
      0%, 100% { filter: drop-shadow(0 0 0 transparent); }
      50% { filter: drop-shadow(0 0 8px gold); }
    }
    @keyframes treeWither {
      0% { opacity: 1; }
      100% { opacity: 0.4; transform: rotate(2deg); }
    }
    @keyframes treeTilt {
      0% { transform: rotate(0); }
      100% { transform: rotate(-5deg); }
    }
    @keyframes treeSurge {
      0%, 100% { filter: brightness(1); }
      50% { filter: brightness(1.3) hue-rotate(15deg); }
    }
  `;
  const animClass = specialState === 'tSuccess' ? 'treeGoldFlash 0.6s 3'
    : specialState === 'tFail' ? 'treeWither 0.8s forwards'
    : specialState === 'deepLoss' ? 'treeTilt 0.4s forwards'
    : specialState === 'surge' ? 'treeSurge 1s 5'
    : 'none';

  const tooltipContent = treeState ? (
    <div style={{ fontSize: '12px' }}>
      <div style={{ fontWeight: 'bold', marginBottom: '8px' }}>
        🌳 {currentLevelName} · 总分: {treeState.total_score.toFixed(1)}
      </div>
      <div>📈 盈亏得分: {treeState.profit_score.toFixed(1)}</div>
      <div>⚡ 做T得分: {treeState.t_score.toFixed(1)}</div>
      <div>⏰ 时间得分: {treeState.time_score.toFixed(1)}</div>
      <div style={{ marginTop: '4px', opacity: 0.8 }}>
        持仓 {treeState.hold_days} 天 · 成功做T {treeState.t_success_count} 次
      </div>
    </div>
  ) : (
    <span>🌳 {currentLevelName}</span>
  );

  // 超过100分显示金色光环
  const hasHalo = treeState && treeState.total_score > 100;

  const treeContent = (
    <div style={{ position: 'relative', display: 'inline-block' }}>
      {hasHalo && (
        <>
          <style>{`
            @keyframes goldGlow {
              0%, 100% { box-shadow: 0 0 5px 2px rgba(255, 215, 0, 0.4); }
              50% { box-shadow: 0 0 12px 4px rgba(255, 215, 0, 0.7); }
            }
          `}</style>
          <div
            style={{
              position: 'absolute',
              top: -3,
              left: -3,
              right: -3,
              bottom: -3,
              borderRadius: '50%',
              animation: 'goldGlow 2s ease-in-out infinite',
              pointerEvents: 'none',
            }}
          />
        </>
      )}
      <>
        <style>{animationStyle}</style>
        <div
          style={{ display: 'inline-block', animation: animClass as any }}
          onAnimationEnd={onAnimationEnd}
        >
          {renderTree()}
        </div>
      </>
    </div>
  );

  if (showTooltip) {
    return <Tooltip title={tooltipContent}>{treeContent}</Tooltip>;
  }

  return treeContent;
};

export default InvestmentTree;
