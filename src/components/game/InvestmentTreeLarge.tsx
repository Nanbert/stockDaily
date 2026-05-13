import React, { useState } from 'react';

interface InvestmentTreeLargeProps {
  level: number; // 1-5
  profitRate?: number; // 盈亏比例
  treeState?: {
    total_score: number;
    profit_score: number;
    t_score: number;
    time_score: number;
    hold_days: number;
    t_success_count: number;
  };
  tNetSuccess?: number; // 做T净成功次数（正数=净成功，负数=净失败）
  size?: number;
}

/**
 * 大尺寸投资树组件 - 带动画效果
 */
const InvestmentTreeLarge: React.FC<InvestmentTreeLargeProps> = ({
  level,
  profitRate = 0,
  treeState,
  tNetSuccess = 0,
  size = 400,
}) => {
  const [showSparkle, setShowSparkle] = useState(false);

  // 根据盈亏决定主色调
  const getTreeColor = () => {
    if (profitRate > 0.1) return '#237804'; // 深绿 - 大幅盈利
    if (profitRate > 0.05) return '#389e0d'; // 中绿
    if (profitRate > 0) return '#52c41a'; // 浅绿
    if (profitRate > -0.05) return '#8c8c8c'; // 灰色 - 微亏
    if (profitRate > -0.1) return '#fa541c'; // 浅红
    return '#cf1322'; // 深红 - 大幅亏损
  };

  const mainColor = getTreeColor();

  // 计算虫子数量（净失败）
  const bugCount = tNetSuccess < 0 ? Math.min(Math.abs(tNetSuccess), 3) : 0;

  // 计算蜜蜂数量（净成功）
  const beeCount = tNetSuccess > 0 ? Math.min(tNetSuccess, 3) : 0;

  // 等级 1: 种子
  const SeedTree = () => (
    <g>
      {/* 土壤 */}
      <ellipse cx="200" cy="360" rx="80" ry="15" fill="#5D4037" />
      <ellipse cx="200" cy="355" rx="60" ry="10" fill="#4E342E" />

      {/* 种子 */}
      <ellipse cx="200" cy="330" rx="25" ry="30" fill={mainColor} opacity="0.9" />
      <ellipse cx="200" cy="320" rx="15" ry="20" fill="#fff" opacity="0.3" />

      {/* 小芽尖 */}
      <path
        d="M200 305 Q200 290 200 280"
        stroke="#7CB342"
        strokeWidth="4"
        strokeLinecap="round"
        fill="none"
      />

      {/* 虫子（如果失败） */}
      {bugCount >= 1 && (
        <g className="bug">
          <ellipse cx="215" cy="355" rx="5" ry="4" fill="#8B4513" />
          <circle cx="218" cy="353" r="2" fill="#000" />
        </g>
      )}

      {/* 发光效果 */}
      {profitRate > 0.05 && (
        <ellipse
          cx="200"
          cy="330"
          rx="35"
          ry="40"
          fill="#FFD700"
          opacity="0.15"
        />
      )}
    </g>
  );

  // 等级 2: 小苗
  const SaplingTree = () => (
    <g>
      {/* 土壤 */}
      <ellipse cx="200" cy="360" rx="100" ry="18" fill="#5D4037" />
      <ellipse cx="200" cy="352" rx="80" ry="12" fill="#4E342E" />

      {/* 树干 */}
      <rect x="188" y="280" width="24" height="75" fill="#8B4513" rx="4" />

      {/* 树冠 - 3簇叶子 */}
      <ellipse cx="160" cy="260" rx="35" ry="40" fill={mainColor} />
      <ellipse cx="200" cy="240" rx="40" ry="45" fill={mainColor} />
      <ellipse cx="240" cy="260" rx="35" ry="40" fill={mainColor} />

      {/* 叶子高光 */}
      <ellipse cx="165" cy="250" rx="12" ry="18" fill="#fff" opacity="0.3" />
      <ellipse cx="205" cy="230" rx="15" ry="20" fill="#fff" opacity="0.3" />

      {/* 1朵小花 */}
      <circle cx="200" cy="210" r="10" fill="#FF69B4" />
      <circle cx="200" cy="210" r="4" fill="#FFD700" />

      {/* 虫子 */}
      {bugCount >= 1 && (
        <g className="bug bug-1">
          <ellipse cx="195" cy="320" rx="5" ry="4" fill="#8B4513" />
          <circle cx="197" cy="318" r="2" fill="#000" />
        </g>
      )}
      {bugCount >= 2 && (
        <g className="bug bug-2">
          <ellipse cx="208" cy="300" rx="5" ry="4" fill="#8B4513" />
          <circle cx="210" cy="298" r="2" fill="#000" />
        </g>
      )}

      {/* 蜜蜂 */}
      {beeCount >= 1 && (
        <g className="bee bee-1">
          <ellipse cx="180" cy="230" rx="8" ry="6" fill="#FFD700" />
          <rect x="176" y="227" width="8" height="6" fill="#000" opacity="0.8" />
          <ellipse cx="174" cy="225" rx="5" ry="4" fill="#87CEEB" opacity="0.6" />
        </g>
      )}

      {/* 发光效果 */}
      {profitRate > 0.05 && (
        <ellipse
          cx="200"
          cy="260"
          rx="80"
          ry="90"
          fill="#FFD700"
          opacity="0.1"
        />
      )}
    </g>
  );

  // 等级 3: 小树
  const YoungTree = () => (
    <g>
      {/* 土壤 */}
      <ellipse cx="200" cy="360" rx="120" ry="20" fill="#5D4037" />
      <ellipse cx="200" cy="350" rx="100" ry="14" fill="#4E342E" />

      {/* 树干 - 分叉 */}
      <rect x="182" y="230" width="36" height="120" fill="#8B4513" rx="4" />
      {/* 树枝 */}
      <path d="M182 260 L140 220" stroke="#8B4513" strokeWidth="12" strokeLinecap="round" />
      <path d="M218 250 L260 210" stroke="#8B4513" strokeWidth="12" strokeLinecap="round" />

      {/* 树冠 - 多层 */}
      <ellipse cx="140" cy="190" rx="45" ry="50" fill={mainColor} />
      <ellipse cx="200" cy="170" rx="55" ry="60" fill={mainColor} />
      <ellipse cx="260" cy="190" rx="45" ry="50" fill={mainColor} />

      {/* 高光 */}
      <ellipse cx="145" cy="180" rx="15" ry="20" fill="#fff" opacity="0.25" />
      <ellipse cx="205" cy="155" rx="20" ry="25" fill="#fff" opacity="0.25" />

      {/* 花朵 */}
      <circle cx="160" cy="140" r="8" fill="#FF69B4" />
      <circle cx="200" cy="105" r="8" fill="#FF69B4" />
      <circle cx="240" cy="140" r="8" fill="#FF69B4" />
      <circle cx="200" cy="175" r="8" fill="#FF69B4" />

      {/* 金色果实 */}
      <circle cx="175" cy="155" r="10" fill="#FFD700" stroke="#DAA520" strokeWidth="1.5" />
      <circle cx="225" cy="155" r="10" fill="#FFD700" stroke="#DAA520" strokeWidth="1.5" />

      {/* 虫子 */}
      {bugCount >= 1 && (
        <g className="bug bug-1">
          <ellipse cx="190" cy="270" rx="5" ry="4" fill="#8B4513" />
          <circle cx="192" cy="268" r="2" fill="#000" />
        </g>
      )}
      {bugCount >= 2 && (
        <g className="bug bug-2">
          <ellipse cx="208" cy="250" rx="5" ry="4" fill="#8B4513" />
          <circle cx="210" cy="248" r="2" fill="#000" />
        </g>
      )}
      {bugCount >= 3 && (
        <g className="bug bug-3">
          <ellipse cx="200" cy="300" rx="5" ry="4" fill="#8B4513" />
          <circle cx="202" cy="298" r="2" fill="#000" />
        </g>
      )}

      {/* 蜜蜂 */}
      {beeCount >= 1 && (
        <g className="bee bee-1">
          <ellipse cx="155" cy="130" rx="8" ry="6" fill="#FFD700" />
          <rect x="151" y="127" width="8" height="6" fill="#000" opacity="0.8" />
          <ellipse cx="149" cy="125" rx="5" ry="4" fill="#87CEEB" opacity="0.6" />
        </g>
      )}
      {beeCount >= 2 && (
        <g className="bee bee-2">
          <ellipse cx="250" cy="145" rx="8" ry="6" fill="#FFD700" />
          <rect x="246" y="142" width="8" height="6" fill="#000" opacity="0.8" />
          <ellipse cx="244" cy="140" rx="5" ry="4" fill="#87CEEB" opacity="0.6" />
        </g>
      )}

      {/* 发光效果 */}
      {profitRate > 0.05 && (
        <ellipse
          cx="200"
          cy="200"
          rx="120"
          ry="130"
          fill="#FFD700"
          opacity="0.08"
        />
      )}
    </g>
  );

  // 等级 4: 大树
  const MatureTree = () => (
    <g>
      {/* 土壤 */}
      <ellipse cx="200" cy="360" rx="140" ry="22" fill="#5D4037" />
      <ellipse cx="200" cy="348" rx="120" ry="16" fill="#4E342E" />

      {/* 粗壮树干 */}
      <rect x="175" y="190" width="50" height="160" fill="#8B4513" rx="5" />
      {/* 年轮纹理 */}
      <rect x="180" y="195" width="4" height="150" fill="#A0522D" opacity="0.4" />
      <rect x="216" y="195" width="4" height="150" fill="#A0522D" opacity="0.4" />

      {/* 大树枝 */}
      <path d="M175 230 L110 170" stroke="#8B4513" strokeWidth="16" strokeLinecap="round" />
      <path d="M225 220 L290 160" stroke="#8B4513" strokeWidth="16" strokeLinecap="round" />
      <path d="M180 270 L120 230" stroke="#8B4513" strokeWidth="12" strokeLinecap="round" />
      <path d="M220 260 L280 215" stroke="#8B4513" strokeWidth="12" strokeLinecap="round" />

      {/* 巨大树冠 */}
      <ellipse cx="110" cy="140" rx="55" ry="60" fill={mainColor} />
      <ellipse cx="170" cy="110" rx="60" ry="65" fill={mainColor} />
      <ellipse cx="230" cy="110" rx="60" ry="65" fill={mainColor} />
      <ellipse cx="290" cy="140" rx="55" ry="60" fill={mainColor} />
      <ellipse cx="200" cy="70" rx="50" ry="55" fill={mainColor} />
      <ellipse cx="140" cy="180" rx="50" ry="55" fill={mainColor} />
      <ellipse cx="260" cy="180" rx="50" ry="55" fill={mainColor} />

      {/* 高光 */}
      <ellipse cx="115" cy="130" rx="18" ry="25" fill="#fff" opacity="0.2" />
      <ellipse cx="175" cy="100" rx="20" ry="28" fill="#fff" opacity="0.2" />
      <ellipse cx="235" cy="100" rx="20" ry="28" fill="#fff" opacity="0.2" />

      {/* 多朵花 */}
      {[[130, 95], [170, 60], [200, 45], [230, 60], [270, 95], [200, 150]].map((pos, i) => (
        <g key={i}>
          <circle cx={pos[0]} cy={pos[1]} r="7" fill="#FF69B4" />
          <circle cx={pos[0]} cy={pos[1]} r="2.5" fill="#FFD700" />
        </g>
      ))}

      {/* 金色果实 */}
      {[[145, 120], [185, 90], [215, 90], [255, 120]].map((pos, i) => (
        <g key={`fruit-${i}`}>
          <circle cx={pos[0]} cy={pos[1]} r="11" fill="#FFD700" stroke="#DAA520" strokeWidth="1.5" />
          <ellipse cx={pos[0]} cy={pos[1]} rx="3.5" ry="4.5" fill="#fff" opacity="0.5" />
        </g>
      ))}

      {/* 虫子 */}
      {bugCount >= 1 && (
        <g className="bug bug-1">
          <ellipse cx="185" cy="220" rx="6" ry="5" fill="#8B4513" />
          <circle cx="188" cy="217" r="2" fill="#000" />
        </g>
      )}
      {bugCount >= 2 && (
        <g className="bug bug-2">
          <ellipse cx="210" cy="255" rx="6" ry="5" fill="#8B4513" />
          <circle cx="213" cy="252" r="2" fill="#000" />
        </g>
      )}
      {bugCount >= 3 && (
        <g className="bug bug-3">
          <ellipse cx="200" cy="300" rx="6" ry="5" fill="#8B4513" />
          <circle cx="203" cy="297" r="2" fill="#000" />
        </g>
      )}

      {/* 蜜蜂 */}
      {[[125, 85], [250, 80], [280, 130]].slice(0, beeCount).map((pos, i) => (
        <g key={`bee-${i}`} className={`bee bee-${i + 1}`}>
          <ellipse cx={pos[0]} cy={pos[1]} rx="9" ry="7" fill="#FFD700" />
          <rect x={pos[0] - 5} y={pos[1] - 3} width="10" height="7" fill="#000" opacity="0.8" />
          <ellipse cx={pos[0] - 8} cy={pos[1] - 5} rx="6" ry="5" fill="#87CEEB" opacity="0.6" />
        </g>
      ))}

      {/* 小鸟 - 持仓30天以上 */}
      {treeState && treeState.hold_days >= 30 && (
        <g>
          <ellipse cx="280" cy="50" rx="14" ry="11" fill="#424242" />
          <circle cx="290" cy="47" r="8" fill="#424242" />
          <polygon points="298,47 308,50 298,53" fill="#FF9800" />
          <circle cx="292" cy="45" r="2.5" fill="#fff" />
          <circle cx="292" cy="45" r="1" fill="#000" />
          <polygon points="266,48 255,40 255,56" fill="#616161" />
        </g>
      )}

      {/* 发光效果 */}
      {profitRate > 0.05 && (
        <ellipse
          cx="200"
          cy="150"
          rx="150"
          ry="160"
          fill="#FFD700"
          opacity="0.06"
        />
      )}
    </g>
  );

  // 等级 5: 古树
  const AncientTree = () => (
    <g>
      {/* 土壤 - 更宽 */}
      <ellipse cx="200" cy="360" rx="160" ry="25" fill="#5D4037" />
      <ellipse cx="200" cy="345" rx="140" ry="18" fill="#4E342E" />

      {/* 极其粗壮的树干 */}
      <rect x="165" y="160" width="70" height="190" fill="#8B4513" rx="6" />
      {/* 年轮纹理 */}
      {[172, 185, 198, 211, 224].map((x, i) => (
        <rect
          key={i}
          x={x}
          y={165}
          width="4"
          height="180"
          fill="#A0522D"
          opacity="0.35"
        />
      ))}

      {/* 大树枝 */}
      <path d="M165 200 L80 130" stroke="#8B4513" strokeWidth="20" strokeLinecap="round" />
      <path d="M235 195 L320 125" stroke="#8B4513" strokeWidth="20" strokeLinecap="round" />
      <path d="M170 250 L95 195" stroke="#8B4513" strokeWidth="16" strokeLinecap="round" />
      <path d="M230 245 L305 185" stroke="#8B4513" strokeWidth="16" strokeLinecap="round" />

      {/* 巨大树冠 */}
      <ellipse cx="80" cy="100" rx="60" ry="65" fill={mainColor} />
      <ellipse cx="140" cy="70" rx="65" ry="70" fill={mainColor} />
      <ellipse cx="200" cy="50" rx="70" ry="75" fill={mainColor} />
      <ellipse cx="260" cy="70" rx="65" ry="70" fill={mainColor} />
      <ellipse cx="320" cy="100" rx="60" ry="65" fill={mainColor} />
      <ellipse cx="110" cy="160" rx="55" ry="60" fill={mainColor} />
      <ellipse cx="200" cy="140" rx="60" ry="65" fill={mainColor} />
      <ellipse cx="290" cy="160" rx="55" ry="60" fill={mainColor} />

      {/* 高光 */}
      <ellipse cx="85" cy="90" rx="20" ry="28" fill="#fff" opacity="0.18" />
      <ellipse cx="145" cy="60" rx="22" ry="30" fill="#fff" opacity="0.18" />
      <ellipse cx="200" cy="40" rx="25" ry="35" fill="#fff" opacity="0.2" />
      <ellipse cx="265" cy="60" rx="22" ry="30" fill="#fff" opacity="0.18" />

      {/* 盛开的花朵 */}
      {[
        [100, 65], [145, 40], [185, 28], [215, 28], [255, 40], [300, 65],
        [160, 120], [240, 120]
      ].map((pos, i) => (
        <g key={i}>
          <circle cx={pos[0]} cy={pos[1]} r="8" fill="#FF69B4" />
          <circle cx={pos[0]} cy={pos[1]} r="3" fill="#FFD700" />
        </g>
      ))}

      {/* 满树金色果实 */}
      {[[115, 85], [165, 55], [200, 75], [235, 55], [285, 85]].map((pos, i) => (
        <g key={`fruit-${i}`}>
          <circle cx={pos[0]} cy={pos[1]} r="14" fill="#FFD700" stroke="#DAA520" strokeWidth="2" />
          <ellipse cx={pos[0]} cy={pos[1]} rx="4" ry="5.5" fill="#fff" opacity="0.5" />
        </g>
      ))}

      {/* 光环效果 */}
      <circle cx="200" cy="100" r="170" stroke="#FFD700" strokeWidth="2" fill="none" opacity="0.25" />
      <circle cx="200" cy="100" r="185" stroke="#FFD700" strokeWidth="1" fill="none" opacity="0.15" />

      {/* 虫子 */}
      {bugCount >= 1 && (
        <g className="bug bug-1">
          <ellipse cx="178" cy="185" rx="7" ry="6" fill="#8B4513" />
          <circle cx="181" cy="182" r="2.5" fill="#000" />
        </g>
      )}
      {bugCount >= 2 && (
        <g className="bug bug-2">
          <ellipse cx="215" cy="225" rx="7" ry="6" fill="#8B4513" />
          <circle cx="218" cy="222" r="2.5" fill="#000" />
        </g>
      )}
      {bugCount >= 3 && (
        <g className="bug bug-3">
          <ellipse cx="200" cy="270" rx="7" ry="6" fill="#8B4513" />
          <circle cx="203" cy="267" r="2.5" fill="#000" />
        </g>
      )}

      {/* 蜜蜂 */}
      {[[95, 55], [265, 50], [310, 95]].slice(0, beeCount).map((pos, i) => (
        <g key={`bee-${i}`} className={`bee bee-${i + 1}`}>
          <ellipse cx={pos[0]} cy={pos[1]} rx="10" ry="8" fill="#FFD700" />
          <rect x={pos[0] - 6} y={pos[1] - 4} width="12" height="8" fill="#000" opacity="0.8" />
          <ellipse cx={pos[0] - 10} cy={pos[1] - 6} rx="7" ry="6" fill="#87CEEB" opacity="0.6" />
        </g>
      ))}

      {/* 小鸟 - 持仓30天以上 */}
      {treeState && treeState.hold_days >= 30 && (
        <g>
          <ellipse cx="290" cy="35" rx="16" ry="13" fill="#424242" />
          <circle cx="302" cy="32" r="9" fill="#424242" />
          <polygon points="311,32 323,36 311,38" fill="#FF9800" />
          <circle cx="304" cy="30" r="3" fill="#fff" />
          <circle cx="304" cy="30" r="1.2" fill="#000" />
          <polygon points="274,33 262,24 262,42" fill="#616161" />
        </g>
      )}

      {/* 强烈发光效果 */}
      {profitRate > 0.05 && (
        <ellipse
          cx="200"
          cy="120"
          rx="180"
          ry="190"
          fill="#FFD700"
          opacity="0.05"
        />
      )}
    </g>
  );

  // 渲染对应等级的树
  const renderTree = () => {
    const clampedLevel = Math.min(Math.max(level, 1), 5);
    switch (clampedLevel) {
      case 1: return <SeedTree />;
      case 2: return <SaplingTree />;
      case 3: return <YoungTree />;
      case 4: return <MatureTree />;
      case 5: return <AncientTree />;
      default: return <SeedTree />;
    }
  };

  const levelNames = ['🌱 种子', '🌿 小苗', '🌳 小树', '🌲 大树', '🏔️ 古树'];
  const currentLevelName = levelNames[Math.min(Math.max(level - 1, 0), 4)];

  const totalScore = treeState?.total_score || 0;
  const haloLayers = Math.max(0, Math.floor((totalScore - 100) / 20));

  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        padding: '20px',
        position: 'relative',
      }}
    >
      {/* 光环效果 - 超过100分叠加 */}
      {Array.from({ length: Math.min(haloLayers, 5) }).map((_, i) => (
        <div
          key={i}
          style={{
            position: 'absolute',
            top: '35%',
            left: '50%',
            transform: 'translate(-50%, -50%)',
            width: `${100 + i * 15}%`,
            height: `${50 + i * 10}%`,
            border: `3px solid rgba(255, 215, 0, ${0.4 - i * 0.07})`,
            borderRadius: '50%',
            animation: `haloPulse ${2 + i * 0.5}s infinite ease-in-out`,
            pointerEvents: 'none',
            zIndex: -1,
          }}
        />
      ))}

      <style>{`
        @keyframes haloPulse {
          0%, 100% { transform: translate(-50%, -50%) scale(1); opacity: 0.6; }
          50% { transform: translate(-50%, -50%) scale(1.08); opacity: 1; }
        }
      `}</style>


      <div style={{ fontSize: '24px', fontWeight: 'bold', marginBottom: '15px', color: '#52c41a' }}>
        {currentLevelName}
      </div>

      {/* CSS 动画样式 */}
      <style>{`
        /* 微风摇摆动画 */
        .tree-swing {
          animation: swing 4s ease-in-out infinite;
          transform-origin: bottom center;
        }

        @keyframes swing {
          0%, 100% { transform: rotate(-0.5deg); }
          50% { transform: rotate(0.5deg); }
        }

        /* 虫子爬动动画 */
        .bug {
          animation: bugCrawl 3s ease-in-out infinite;
        }
        .bug-1 { animation-delay: 0s; }
        .bug-2 { animation-delay: 1s; }
        .bug-3 { animation-delay: 2s; }

        @keyframes bugCrawl {
          0%, 100% { transform: translateX(0px); }
          50% { transform: translateX(8px); }
        }

        /* 蜜蜂飞舞动画 */
        .bee {
          animation: beeFly 2s ease-in-out infinite;
        }
        .bee-1 { animation-delay: 0s; }
        .bee-2 { animation-delay: 0.7s; }
        .bee-3 { animation-delay: 1.4s; }

        @keyframes beeFly {
          0%, 100% { transform: translate(0px, 0px); }
          25% { transform: translate(5px, -8px); }
          50% { transform: translate(-3px, -5px); }
          75% { transform: translate(3px, 3px); }
        }

        /* 闪光效果 */
        .sparkle {
          animation: sparkle 0.5s ease-out forwards;
        }

        @keyframes sparkle {
          0% { opacity: 0; transform: scale(0.5); }
          50% { opacity: 1; transform: scale(1.2); }
          100% { opacity: 0; transform: scale(1.5); }
        }
      `}</style>

      <svg
        width={size}
        height={size}
        viewBox="0 0 400 400"
        style={{ cursor: 'pointer' }}
        className="tree-swing"
        onClick={() => {
          setShowSparkle(true);
          setTimeout(() => setShowSparkle(false), 500);
        }}
      >
        {renderTree()}

        {/* 点击闪光特效 */}
        {showSparkle && (
          <g className="sparkle">
            <circle cx="200" cy="200" r="30" fill="#FFD700" opacity="0.6" />
            <circle cx="200" cy="200" r="50" fill="#FFD700" opacity="0.3" />
            <circle cx="200" cy="200" r="80" fill="#FFD700" opacity="0.1" />
          </g>
        )}
      </svg>

      {treeState && (
        <div
          style={{
            marginTop: '20px',
            padding: '20px',
            background: 'linear-gradient(135deg, #f6ffed 0%, #d9f7be 100%)',
            borderRadius: '12px',
            border: '1px solid #b7eb8f',
            minWidth: '280px',
          }}
        >
          <div style={{ fontSize: '18px', fontWeight: 'bold', marginBottom: '15px', textAlign: 'center' }}>
            ⭐ 总得分: {treeState.total_score.toFixed(1)} / 100
          </div>

          <div style={{ marginBottom: '12px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '4px' }}>
              <span>📈 盈亏得分</span>
              <span style={{ fontWeight: 'bold' }}>{treeState.profit_score.toFixed(1)}</span>
            </div>
            <div style={{ height: '8px', background: '#e8e8e8', borderRadius: '4px', overflow: 'hidden' }}>
              <div
                style={{
                  height: '100%',
                  width: `${treeState.profit_score}%`,
                  background: 'linear-gradient(90deg, #52c41a, #95de64)',
                  borderRadius: '4px',
                  transition: 'width 0.5s ease',
                }}
              />
            </div>
          </div>

          <div style={{ marginBottom: '12px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '4px' }}>
              <span>⚡ 做T得分</span>
              <span style={{ fontWeight: 'bold' }}>{treeState.t_score.toFixed(1)}</span>
            </div>
            <div style={{ height: '8px', background: '#e8e8e8', borderRadius: '4px', overflow: 'hidden' }}>
              <div
                style={{
                  height: '100%',
                  width: `${treeState.t_score}%`,
                  background: 'linear-gradient(90deg, #1890ff, #69c0ff)',
                  borderRadius: '4px',
                  transition: 'width 0.5s ease',
                }}
              />
            </div>
          </div>

          <div style={{ marginBottom: '12px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '4px' }}>
              <span>⏰ 时间得分</span>
              <span style={{ fontWeight: 'bold' }}>{treeState.time_score.toFixed(1)}</span>
            </div>
            <div style={{ height: '8px', background: '#e8e8e8', borderRadius: '4px', overflow: 'hidden' }}>
              <div
                style={{
                  height: '100%',
                  width: `${treeState.time_score}%`,
                  background: 'linear-gradient(90deg, #faad14, #ffd666)',
                  borderRadius: '4px',
                  transition: 'width 0.5s ease',
                }}
              />
            </div>
          </div>

          <div style={{
            marginTop: '15px',
            paddingTop: '15px',
            borderTop: '1px dashed #d9d9d9',
            fontSize: '14px',
          }}>
            <div style={{ marginBottom: '8px' }}>
              📅 持仓天数: <b>{treeState.hold_days}</b> 天
            </div>
            <div style={{ marginBottom: '8px' }}>
              💰 成功做T: <b>{treeState.t_success_count}</b> 次
            </div>
            {tNetSuccess !== undefined && (
              <div>
                {tNetSuccess > 0 ? (
                  <span style={{ color: '#52c41a' }}>
                    🐝 净成功 {tNetSuccess} 次 - 小蜜蜂正在采蜜！
                  </span>
                ) : tNetSuccess < 0 ? (
                  <span style={{ color: '#ff4d4f' }}>
                    🐛 净失败 {Math.abs(tNetSuccess)} 次 - 虫子来偷吃了！
                  </span>
                ) : (
                  <span style={{ color: '#8c8c8c' }}>
                    做T持平，继续加油！
                  </span>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      <div style={{ marginTop: '10px', fontSize: '12px', color: '#999' }}>
        💡 点击树有惊喜哦
      </div>
    </div>
  );
};

export default InvestmentTreeLarge;
