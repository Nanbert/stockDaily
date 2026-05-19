import { useState, useEffect } from 'react';
import { Card, Row, Col, Progress, Space, Tag, Button, Tooltip, Modal, Input, message, Table, Form, Select, DatePicker, Popconfirm, Spin } from 'antd';
import { TrophyOutlined, ThunderboltOutlined, ClockCircleOutlined, StarOutlined, PlusOutlined, DeleteOutlined, EditOutlined, EyeOutlined } from '@ant-design/icons';
import dayjs from 'dayjs';
import InvestmentTreeLarge from '@/components/game/InvestmentTreeLarge';
import RegretHistoryTable from '@/components/game/RegretHistoryTable';
import BadgeUnlockModal from '@/components/game/BadgeUnlockModal';
import { positionApi, gameApi, quoteApi, journalApi, getJournalTypeLabel } from '@/api';
import type { Position } from '@/types';
import type { TradeJournal, CreateJournalDto, Quote } from '@/api';
import { usePriceStore } from '@/stores';

// 徽章解锁条件定义
const BADGE_CONDITIONS: Record<string, string> = {
  'three_day_zen': '单只股票持有满3天',
  'weekly_player': '单只股票持有满7天',
  'monthly_holder': '单只股票持有满30天',
  'quarterly_holder': '单只股票持有满75天',
  'value_investor': '单只股票持有满150天',
  'heirloom': '单只股票持有满365天',
  't_apprentice': '累计成功做T满10次',
  'scissor_hand': '累计成功做T满50次',
  'lightning_hand': '做T当日完成且盈利（赛季重置）',
  'sharpshooter': '卖价在当日最高价±1%范围内（赛季重置）',
  'discipline_master': '连续5次达到目标价后30分钟内卖出（赛季重置）',
  't_king': '单只股票累计做T盈利超5000元',
  'perfect_t': '买在当日最低价±1%且卖在当日最高价±1%',
  'perpetual_motion': '单只股票做T次数超30次且仍在持仓',
  'snail_hand': '浮盈超2%未卖最终亏损出场（累计3次）',
  'honor_shareholder': '单只股票做T反被套超过5次',
  'roller_coaster': '单只股票单日浮盈峰值超3%收盘浮亏',
  'hundred_trades': '累计完成100笔交易',
  'ten_k_profit': '累计做T总盈利超10000元',
  'collector': '获得15个不同徽章',
  'farm_owner': '同时持有5棵Lv.3以上的投资树',
};

// 计算投资树等级
const calculateTreeLevel = (position: Position, prices?: Record<string, { price: number }>) => {
  const effectivePrice = prices?.[position.stock_code]?.price ?? position.current_price;
  const profitRate = effectivePrice
    ? (effectivePrice - position.avg_cost) / position.avg_cost
    : 0;

  // 计算各项得分
  const profit_score = Math.min(Math.max(profitRate * 5 * 100, 0), 100);

  // 做T净成功次数 = 2*成功 - 总次数
  const t_net_success = 2 * position.t_success_count - position.t_count;
  // 净失败时得分 = 0，只有净成功才得分
  const t_score = t_net_success > 0 ? Math.min(t_net_success * 10, 100) : 0;

  let hold_days = 0;
  if (position.first_buy_date) {
    const start = new Date(position.first_buy_date);
    const now = new Date();
    hold_days = Math.floor((now.getTime() - start.getTime()) / (1000 * 60 * 60 * 24));
  }
  const time_score = Math.min(hold_days * 1.33, 100);

  const total_score = profit_score * 0.5 + t_score * 0.3 + time_score * 0.2;

  let level = 1;
  if (total_score > 20) level = 2;
  if (total_score > 40) level = 3;
  if (total_score > 60) level = 4;
  if (total_score > 80) level = 5;

  return {
    level,
    state: {
      tree_level: level,
      total_score,
      profit_score,
      t_score,
      time_score,
      hold_days,
      t_success_count: position.t_success_count,
      profit_rate: profitRate,
    },
  };
};

export default function FarmPage() {
  const [positions, setPositions] = useState<Position[]>([]);
  const [selectedPosition, setSelectedPosition] = useState<Position | null>(null);
  const [loading, setLoading] = useState(true);
  const [badges, setBadges] = useState<any[]>([]);
  const [modalVisible, setModalVisible] = useState(false);
  const [quotes, setQuotes] = useState<Quote[]>([]);
  const [newQuoteText, setNewQuoteText] = useState('');

  const loadQuotes = async () => {
    try {
      const data = await quoteApi.getQuotes();
      setQuotes(data || []);
    } catch (e) {
      console.error('加载 quote 失败:', e);
    }
  };

  useEffect(() => {
    loadQuotes();
  }, []);

  const handleAddQuote = async () => {
    if (!newQuoteText.trim()) return;
    try {
      await quoteApi.createQuote(newQuoteText.trim());
      setNewQuoteText('');
      await loadQuotes();
      message.success('添加成功');
    } catch (e) {
      message.error('添加失败');
    }
  };

  const handleDeleteQuote = async (id: number) => {
    try {
      await quoteApi.deleteQuote(id);
      await loadQuotes();
      message.success('删除成功');
    } catch (e) {
      message.error('删除失败');
    }
  };

  const prices = usePriceStore(s => s.prices);

  // 交易日志状态
  const [journals, setJournals] = useState<TradeJournal[]>([]);
  const [journalLoading, setJournalLoading] = useState(false);
  const [isJournalModalOpen, setIsJournalModalOpen] = useState(false);
  const [isViewModalOpen, setIsViewModalOpen] = useState(false);
  const [viewJournal, setViewJournal] = useState<TradeJournal | null>(null);
  const [editingJournal, setEditingJournal] = useState<TradeJournal | null>(null);
  const [journalForm] = Form.useForm();

  const loadJournals = async () => {
    setJournalLoading(true);
    try {
      const data = await journalApi.getJournals({});
      setJournals(data || []);
    } catch (e) {
      console.error('加载交易日志失败:', e);
    } finally {
      setJournalLoading(false);
    }
  };

  useEffect(() => {
    loadJournals();
  }, []);

  const handleAddJournal = () => {
    setEditingJournal(null);
    journalForm.resetFields();
    journalForm.setFieldsValue({
      journalDate: dayjs(),
      journalType: 'GENERAL',
    });
    setIsJournalModalOpen(true);
  };

  const handleEditJournal = (record: TradeJournal) => {
    setEditingJournal(record);
    journalForm.setFieldsValue({
      title: record.title,
      content: record.content,
      stockCode: record.stockCode,
      stockName: record.stockName,
      journalType: record.journalType,
      tags: record.tags,
      emotionScore: record.emotionScore,
      executionScore: record.executionScore,
      actionItems: record.actionItems,
      journalDate: dayjs(record.journalDate),
    });
    setIsJournalModalOpen(true);
  };

  const handleViewJournal = (record: TradeJournal) => {
    setViewJournal(record);
    setIsViewModalOpen(true);
  };

  const handleDeleteJournal = async (id: number) => {
    try {
      await journalApi.deleteJournal(id);
      message.success('删除成功');
      loadJournals();
    } catch (e) {
      message.error('删除失败');
    }
  };

  const handleJournalSubmit = async (values: any) => {
    try {
      const dto: CreateJournalDto = {
        ...values,
        journalDate: values.journalDate.format('YYYY-MM-DD'),
        tags: values.tags ? values.tags.join(',') : undefined,
      };

      if (editingJournal) {
        await journalApi.updateJournal(editingJournal.id, dto);
        message.success('更新成功');
      } else {
        await journalApi.createJournal(dto);
        message.success('添加成功');
      }

      setIsJournalModalOpen(false);
      setEditingJournal(null);
      journalForm.resetFields();
      loadJournals();
    } catch (e) {
      message.error('保存失败: ' + e);
    }
  };

  const journalColumns = [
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
    },
    {
      title: '类型',
      dataIndex: 'journalType',
      key: 'journalType',
      width: 120,
      render: (type: string) => (
        <Tag color={type === 'GENERAL' ? 'default' : 'blue'}>
          {getJournalTypeLabel(type)}
        </Tag>
      ),
    },
    {
      title: '股票',
      dataIndex: 'stockName',
      key: 'stockName',
      width: 100,
      render: (name: string, record: TradeJournal) => name || record.stockCode || '-',
    },
    {
      title: '操作',
      key: 'action',
      width: 180,
      render: (_: any, record: TradeJournal) => (
        <Space>
          <Button type="text" icon={<EyeOutlined />} onClick={() => handleViewJournal(record)}>
            查看
          </Button>
          <Button type="text" icon={<EditOutlined />} onClick={() => handleEditJournal(record)}>
            编辑
          </Button>
          <Popconfirm
            title="确定要删除这条日志吗？"
            onConfirm={() => handleDeleteJournal(record.id)}
            okText="确定"
            cancelText="取消"
          >
            <Button type="text" danger>删除</Button>
          </Popconfirm>
        </Space>
      ),
    },
  ];

  useEffect(() => {
    loadData();
  }, []);

  const loadData = async () => {
    try {
      const data = await positionApi.getPositions();
      setPositions(data || []);

      if (data && data.length > 0) {
        // 选持仓最久的股票作为主树
        const oldest = data.reduce((prev, curr) => {
          const prevDate = prev.first_buy_date ? new Date(prev.first_buy_date) : new Date();
          const currDate = curr.first_buy_date ? new Date(curr.first_buy_date) : new Date();
          return prevDate < currDate ? prev : curr;
        });
        setSelectedPosition(oldest);
      }

      // 重新计算徽章进度
      await gameApi.recalculateAllBadgesProgress();

      // 加载徽章
      const badgeData = await gameApi.getAllBadges();
      setBadges(badgeData || []);
    } catch (e) {
      console.error('加载数据失败:', e);
    } finally {
      setLoading(false);
    }
  };

  const treeResult = selectedPosition ? calculateTreeLevel(selectedPosition, prices) : null;

  // 计算做T净成功次数
  const getTNetSuccess = (position: Position) => {
    // 净成功 = 成功次数 - 失败次数
    // 失败次数 = 总次数 - 成功次数
    // 所以净成功 = 成功次数 - (总次数 - 成功次数) = 2*成功次数 - 总次数
    return 2 * position.t_success_count - position.t_count;
  };

  // 计算总统计
  const totalStats = positions.reduce(
    (acc, p) => {
      acc.totalHoldDays += (() => {
        if (!p.first_buy_date) return 0;
        const start = new Date(p.first_buy_date);
        const now = new Date();
        return Math.floor((now.getTime() - start.getTime()) / (1000 * 60 * 60 * 24));
      })();
      acc.totalTSuccess += p.t_success_count;
      acc.totalTCount += p.t_count;
      acc.totalPositions += 1;
      return acc;
    },
    { totalHoldDays: 0, totalTSuccess: 0, totalTCount: 0, totalPositions: 0 }
  );

  // 总做T净成功
  const totalTNetSuccess = 2 * totalStats.totalTSuccess - totalStats.totalTCount;

  const unlockedBadges = badges.filter((b) => b.is_unlocked).length;

  // 等级描述
  const levelDescriptions = [
    '万事开头难，你已经种下了第一颗种子！小心虫子来捣乱哦~',
    '小苗正在茁壮成长，继续加油！小蜜蜂会来帮你授粉~',
    '小树已成，枝繁叶茂，继续耐心持有！',
    '大树参天，枝繁叶茂，你是一位出色的投资者！',
    '千年古树，见证传奇！你就是投资大师！',
  ];

  if (loading) {
    return (
      <div style={{ textAlign: 'center', padding: '100px' }}>
        <div>🌱 农场加载中...</div>
      </div>
    );
  }

  return (
    <div style={{ padding: '20px' }}>
      <h1 style={{ marginBottom: '24px', fontSize: '28px' }}>
        🌳 我的投资农场
      </h1>

      <Row gutter={[24, 24]}>
        {/* 左侧 - 主投资树 */}
        <Col span={12}>
          <Card
            title={
              <Space>
                <span>🌲 主力仓位树</span>
                {selectedPosition && (
                  <Tag color="blue">
                    {selectedPosition.stock_name} ({selectedPosition.stock_code})
                  </Tag>
                )}
              </Space>
            }
            style={{ minHeight: '600px' }}
          >
            {treeResult && selectedPosition ? (
              <div style={{ display: 'flex', justifyContent: 'center' }}>
                <InvestmentTreeLarge
                  level={treeResult.level}
                  profitRate={treeResult.state.profit_rate}
                  treeState={treeResult.state}
                  tNetSuccess={getTNetSuccess(selectedPosition)}
                  size={420}
                />
              </div>
            ) : (
              <div style={{ textAlign: 'center', padding: '100px', color: '#999' }}>
                暂无持仓数据，快去交易吧！
              </div>
            )}

            {treeResult && (
              <div
                style={{
                  marginTop: '20px',
                  padding: '15px',
                  background: '#f0f5ff',
                  borderRadius: '8px',
                  textAlign: 'center',
                }}
              >
                💬 {levelDescriptions[treeResult.level - 1]}
              </div>
            )}
          </Card>

          {/* 我的森林 - 所有持仓小树 */}
          <Card
            title="🌲 我的森林"
            style={{ marginTop: '24px' }}
            extra={<span style={{ color: '#999', fontSize: '12px' }}>共 {positions.length} 棵树</span>}
          >
            {positions.length === 0 ? (
              <div style={{ textAlign: 'center', padding: '40px', color: '#999' }}>
                <div style={{ fontSize: '48px', marginBottom: '16px' }}>🌱</div>
                <div>还没有持仓，快去种下你的第一棵树吧！</div>
              </div>
            ) : (
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '16px', justifyContent: 'center' }}>
                {positions.map((item) => {
                  const result = calculateTreeLevel(item, prices);
                  const effectivePrice = prices[item.stock_code]?.price ?? item.current_price;
                  const currentProfit = effectivePrice
                    ? ((effectivePrice - item.avg_cost) / item.avg_cost) * 100
                    : 0;
                  const tNet = getTNetSuccess(item);

                  return (
                    <Tooltip key={item.stock_code} title={`${item.stock_name}\nLv.${result.level} | ${currentProfit >= 0 ? '+' : ''}${currentProfit.toFixed(2)}%`}>
                      <div
                        onClick={() => setSelectedPosition(item)}
                        style={{
                          width: '120px',
                          padding: '16px 8px',
                          background: selectedPosition?.stock_code === item.stock_code
                            ? '#e6f7ff'
                            : '#fafafa',
                          borderRadius: '12px',
                          textAlign: 'center',
                          cursor: 'pointer',
                          border: selectedPosition?.stock_code === item.stock_code
                            ? '2px solid #91d5ff'
                            : '2px solid transparent',
                          transition: 'all 0.2s',
                        }}
                      >
                        <div style={{ fontSize: '40px', marginBottom: '8px' }}>
                          {['🌱', '🌿', '🌳', '🌲', '🏔️'][result.level - 1]}
                        </div>
                        <div style={{
                          fontSize: '12px',
                          fontWeight: 'bold',
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                          whiteSpace: 'nowrap',
                        }}>
                          {item.stock_name}
                        </div>
                        <div style={{ fontSize: '11px', color: '#999', marginTop: '4px' }}>
                          Lv.{result.level}
                        </div>
                        <div style={{
                          fontSize: '11px',
                          color: currentProfit >= 0 ? '#52c41a' : '#ff4d4f',
                          marginTop: '2px',
                          fontWeight: 'bold',
                        }}>
                          {currentProfit >= 0 ? '+' : ''}{currentProfit.toFixed(1)}%
                        </div>
                        {tNet !== 0 && (
                          <div style={{ fontSize: '14px', marginTop: '4px' }}>
                            {tNet > 0 ? `🐝×${tNet}` : `🐛×${Math.abs(tNet)}`}
                          </div>
                        )}
                      </div>
                    </Tooltip>
                  );
                })}
              </div>
            )}
          </Card>
        </Col>

        {/* 右侧 - 数据面板 */}
        <Col span={12}>
          {/* 农场等级 */}
          <Card style={{ marginBottom: '24px' }} styles={{ body: { padding: '16px' } }}>
            {(() => {
              // 计算农场总经验 = 所有树的分数之和
              const totalXP = positions.reduce((sum, p) => {
                const result = calculateTreeLevel(p, prices);
                return sum + result.state.total_score;
              }, 0);

              // 农场等级: 每500分升一级
              const farmLevel = Math.floor(totalXP / 500) + 1;
              const levelProgress = (totalXP % 500) / 500 * 100;

              // 农场等级称号
              const levelTitles = [
                '🌱 新手农场主',
                '🌿 见习农场主',
                '🌳 资深农场主',
                '🌲 高级农场主',
                '🏔️ 资深农场主',
                '⭐ 明星农场主',
                '🌟 传奇农场主',
                '👑 至尊农场主',
              ];
              const farmTitle = levelTitles[Math.min(farmLevel - 1, levelTitles.length - 1)];

              return (
                <div style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
                  <div style={{
                    width: '64px',
                    height: '64px',
                    borderRadius: '50%',
                    background: 'linear-gradient(135deg, #667eea 0%, #764ba2 100%)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    fontSize: '28px',
                    flexShrink: 0,
                  }}>
                    {farmLevel}
                  </div>
                  <div style={{ flex: 1 }}>
                    <div style={{ fontSize: '18px', fontWeight: 'bold', marginBottom: '8px' }}>
                      {farmTitle}
                    </div>
                    <Progress
                      percent={levelProgress}
                      showInfo={false}
                      strokeColor={{
                        '0%': '#667eea',
                        '100%': '#764ba2',
                      }}
                    />
                    <div style={{ fontSize: '12px', color: '#999', marginTop: '4px' }}>
                      总经验: {totalXP.toFixed(0)} / 下一等级: {farmLevel * 500}
                    </div>
                  </div>
                </div>
              );
            })()}
          </Card>

          {/* 农场统计 */}
          <Card title="📊 农场统计" style={{ marginBottom: '24px' }}>
            <Row gutter={[16, 16]}>
              <Col span={8}>
                <div style={{
                  textAlign: 'center',
                  padding: '15px',
                  background: '#fff7e6',
                  borderRadius: '8px',
                  minHeight: '110px',
                  display: 'flex',
                  flexDirection: 'column',
                  justifyContent: 'center',
                }}>
                  <ClockCircleOutlined style={{ fontSize: '28px', color: '#faad14' }} />
                  <div style={{ fontSize: '24px', fontWeight: 'bold', marginTop: '8px' }}>
                    {totalStats.totalHoldDays}
                  </div>
                  <div style={{ fontSize: '12px', color: '#666' }}>总持仓天数</div>
                </div>
              </Col>
              <Col span={8}>
                <div style={{
                  textAlign: 'center',
                  padding: '15px',
                  background: totalTNetSuccess >= 0 ? '#e6f7ff' : '#fff1f0',
                  borderRadius: '8px',
                  minHeight: '110px',
                  display: 'flex',
                  flexDirection: 'column',
                  justifyContent: 'center',
                }}>
                  {totalTNetSuccess >= 0 ? (
                    <ThunderboltOutlined style={{ fontSize: '28px', color: '#1890ff' }} />
                  ) : (
                    <span style={{ fontSize: '28px', lineHeight: 1 }}>🐛</span>
                  )}
                  <div style={{
                    fontSize: '24px',
                    fontWeight: 'bold',
                    marginTop: '8px',
                    color: totalTNetSuccess >= 0 ? '#1890ff' : '#ff4d4f'
                  }}>
                    {totalTNetSuccess >= 0 ? '+' : ''}{totalTNetSuccess}
                  </div>
                  <div style={{ fontSize: '12px', color: '#666' }}>
                    做T净{totalTNetSuccess >= 0 ? '成功' : '失败'}
                  </div>
                </div>
              </Col>
              <Col span={8}>
                <div style={{
                  textAlign: 'center',
                  padding: '15px',
                  background: '#f6ffed',
                  borderRadius: '8px',
                  minHeight: '110px',
                  display: 'flex',
                  flexDirection: 'column',
                  justifyContent: 'center',
                }}>
                  <TrophyOutlined style={{ fontSize: '28px', color: '#52c41a' }} />
                  <div style={{ fontSize: '24px', fontWeight: 'bold', marginTop: '8px' }}>
                    {unlockedBadges}/{badges.length}
                  </div>
                  <div style={{ fontSize: '12px', color: '#666' }}>徽章解锁</div>
                </div>
              </Col>
            </Row>
          </Card>

          {/* 徽章进度 */}
          <Card title="🏆 成就徽章">
            {badges.length === 0 ? (
              <div style={{ textAlign: 'center', padding: '40px', color: '#999' }}>
                <div style={{ fontSize: '48px', marginBottom: '16px' }}>🔒</div>
                <div>暂无徽章数据，快去交易解锁成就吧！</div>
              </div>
            ) : (
              <>
                <Row gutter={[12, 12]}>
                  {badges.slice(0, 8).map((badge) => (
                    <Col span={6} key={badge.id}>
                      <Tooltip title={BADGE_CONDITIONS[badge.badge_key] || '未知条件'}>
                        <div
                          style={{
                            textAlign: 'center',
                            padding: '15px 10px',
                            background: badge.is_unlocked ? '#fff7e6' : '#f5f5f5',
                            borderRadius: '8px',
                            opacity: badge.is_unlocked ? 1 : 0.5,
                            border: badge.is_unlocked ? '1px solid #ffd591' : 'none',
                            cursor: 'pointer',
                          }}
                        >
                          <div style={{ fontSize: '32px', marginBottom: '8px' }}>
                            {badge.category === 'holding' && '🌳'}
                            {badge.category === 't' && '⚡'}
                            {badge.category === 'milestone' && '🏆'}
                            {badge.category === 'punishment' && '🐢'}
                          </div>
                          <div style={{ fontSize: '12px', fontWeight: 'bold' }}>
                            {badge.badge_name}
                          </div>
                          {!badge.is_unlocked && (
                            <Progress percent={Math.round(badge.progress * 100)} size="small" style={{ marginTop: '8px' }} />
                          )}
                          {badge.is_unlocked && (
                            <Tag color="gold" icon={<StarOutlined />} style={{ marginTop: '8px', fontSize: '10px' }}>
                              已解锁
                            </Tag>
                          )}
                        </div>
                      </Tooltip>
                    </Col>
                  ))}
                </Row>

                <div style={{ textAlign: 'center', marginTop: '20px' }}>
                  <Button type="primary" onClick={() => setModalVisible(true)}>查看全部徽章</Button>
                </div>
              </>
            )}
          </Card>
        </Col>
      </Row>

      {/* T仔的智慧罐子 */}
      <Card
        title="🍯 T仔的智慧罐子"
        extra={
          <span style={{ color: '#999', fontSize: '12px' }}>
            共 {quotes.length} 条
          </span>
        }
        style={{ marginTop: 24 }}
      >
        <div style={{ display: 'flex', gap: 8, marginBottom: 16 }}>
          <Input
            placeholder="输入投资格言..."
            value={newQuoteText}
            onChange={(e) => setNewQuoteText(e.target.value)}
            onPressEnter={handleAddQuote}
            maxLength={200}
            style={{ flex: 1 }}
          />
          <Button
            type="primary"
            icon={<PlusOutlined />}
            onClick={handleAddQuote}
            disabled={!newQuoteText.trim()}
          >
            添加
          </Button>
        </div>

        {quotes.length === 0 ? (
          <div style={{ textAlign: 'center', padding: '20px', color: '#999', fontSize: '13px' }}>
            还没有智慧格言，快来添加第一条吧！
          </div>
        ) : (
          <Row gutter={[12, 12]}>
            {quotes.map((q) => (
              <Col span={8} key={q.id}>
                <div
                  style={{
                    padding: '12px 16px',
                    background: '#fffbe6',
                    borderRadius: '8px',
                    border: '1px solid #ffe58f',
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    fontSize: '13px',
                  }}
                >
                  <span style={{ flex: 1, marginRight: 8 }}>{q.content}</span>
                  <Button
                    type="text"
                    danger
                    size="small"
                    icon={<DeleteOutlined />}
                    onClick={() => handleDeleteQuote(q.id)}
                  />
                </div>
              </Col>
            ))}
          </Row>
        )}
      </Card>

      {/* 种植手札 - 交易日志 */}
      <Card
        title="📖 种植手札"
        extra={
          <Button type="primary" icon={<PlusOutlined />} onClick={handleAddJournal}>
            新建日志
          </Button>
        }
        style={{ marginTop: 24 }}
      >
        <Spin spinning={journalLoading}>
          <Table
            columns={journalColumns}
            dataSource={journals}
            rowKey="id"
            pagination={{ pageSize: 5, showSizeChanger: false, showQuickJumper: true }}
            size="small"
          />
        </Spin>
      </Card>

      {/* 后悔记录 */}
      <RegretHistoryTable />

      {/* 全部徽章弹窗 */}
      <Modal
        title="🏆 全部成就徽章"
        open={modalVisible}
        onCancel={() => setModalVisible(false)}
        footer={null}
        width={800}
      >
        <Row gutter={[16, 16]}>
          {badges.map((badge) => (
            <Col span={6} key={badge.id}>
              <Tooltip title={BADGE_CONDITIONS[badge.badge_key] || '未知条件'}>
                <div
                  style={{
                    textAlign: 'center',
                    padding: '20px 10px',
                    background: badge.is_unlocked ? '#fff7e6' : '#f5f5f5',
                    borderRadius: '8px',
                    opacity: badge.is_unlocked ? 1 : 0.5,
                    border: badge.is_unlocked ? '1px solid #ffd591' : 'none',
                    cursor: 'pointer',
                  }}
                >
                  <div style={{ fontSize: '40px', marginBottom: '12px' }}>
                    {badge.category === 'holding' && '🌳'}
                    {badge.category === 't' && '⚡'}
                    {badge.category === 'milestone' && '🏆'}
                    {badge.category === 'punishment' && '🐢'}
                  </div>
                  <div style={{ fontSize: '13px', fontWeight: 'bold', marginBottom: '8px' }}>
                    {badge.badge_name}
                  </div>
                  <div style={{ fontSize: '11px', color: '#666', marginBottom: '8px' }}>
                    {BADGE_CONDITIONS[badge.badge_key] || '未知条件'}
                  </div>
                  {!badge.is_unlocked && (
                    <Progress percent={Math.round(badge.progress * 100)} size="small" />
                  )}
                  {badge.is_unlocked && (
                    <Tag color="gold" icon={<StarOutlined />} style={{ fontSize: '11px' }}>
                      已解锁
                    </Tag>
                  )}
                </div>
              </Tooltip>
            </Col>
          ))}
        </Row>
      </Modal>

      {/* 徽章解锁弹窗 */}
      <BadgeUnlockModal />

      {/* 新建/编辑日志弹窗 */}
      <Modal
        title={editingJournal ? '编辑日志' : '新建日志'}
        open={isJournalModalOpen}
        onCancel={() => { setIsJournalModalOpen(false); setEditingJournal(null); journalForm.resetFields(); }}
        onOk={() => journalForm.submit()}
        width={600}
      >
        <Form form={journalForm} layout="vertical" onFinish={handleJournalSubmit}>
          <Form.Item name="title" label="标题" rules={[{ required: true, message: '请输入标题' }]}>
            <Input placeholder="输入日志标题" />
          </Form.Item>
          <Row gutter={16}>
            <Col span={12}>
              <Form.Item name="journalDate" label="日期" rules={[{ required: true, message: '请选择日期' }]}>
                <DatePicker style={{ width: '100%' }} />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item name="journalType" label="类型" rules={[{ required: true, message: '请选择类型' }]}>
                <Select
                  options={[
                    { value: 'BUY_ANALYSIS', label: '买入分析' },
                    { value: 'HOLD_OBSERVATION', label: '持仓观察' },
                    { value: 'SELL_REFLECTION', label: '卖出反思' },
                    { value: 'DAILY_REVIEW', label: '每日复盘' },
                    { value: 'GENERAL', label: '通用' },
                  ]}
                />
              </Form.Item>
            </Col>
          </Row>
          <Form.Item name="content" label="内容" rules={[{ required: true, message: '请输入内容' }]}>
            <Input.TextArea rows={6} placeholder="记录你的交易想法..." />
          </Form.Item>
          <Form.Item name="tags" label="标签">
            <Select mode="tags" placeholder="输入标签，回车添加" />
          </Form.Item>
        </Form>
      </Modal>

      {/* 查看日志详情弹窗 */}
      <Modal
        title="日志详情"
        open={isViewModalOpen}
        onCancel={() => { setIsViewModalOpen(false); setViewJournal(null); }}
        footer={null}
        width={600}
      >
        {viewJournal && (
          <div>
            <p><strong>日期：</strong>{viewJournal.journalDate}</p>
            <p><strong>类型：</strong>{getJournalTypeLabel(viewJournal.journalType)}</p>
            {viewJournal.stockName && <p><strong>股票：</strong>{viewJournal.stockName}</p>}
            <p><strong>标题：</strong>{viewJournal.title}</p>
            <p><strong>内容：</strong></p>
            <div style={{ whiteSpace: 'pre-wrap', lineHeight: 1.8, padding: '12px', background: '#fafafa', borderRadius: '4px' }}>
              {viewJournal.content}
            </div>
            {viewJournal.tags && (
              <div style={{ marginTop: 12 }}>
                <strong>标签：</strong>
                <Space wrap>
                  {viewJournal.tags.split(',').map((tag: string, i: number) => (
                    <Tag key={i}>{tag.trim()}</Tag>
                  ))}
                </Space>
              </div>
            )}
          </div>
        )}
      </Modal>
    </div>
  );
}
