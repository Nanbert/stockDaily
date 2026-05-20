//! T 仔盯盘服务
//! 内存状态管理 + 三层提醒机制

use crate::services::technical_indicators::algorithms::macd::calculate_macd;
use crate::services::technical_indicators::algorithms::kdj::calculate_kdj;
use crate::services::stop_loss_service::PriceBar;
use crate::utils::error::Result;
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::sync::{Arc, Mutex};

/// 监控类型
#[derive(Debug, Clone, Copy, PartialEq, Serialize, Deserialize, specta::Type)]
pub enum TMonitorType {
    IntraDay,     // 当日买入当日卖出（日内T）
    AddPosition,  // 之前加仓，今天卖出（加仓T）
}

/// 提醒层级
#[derive(Debug, Clone, Copy, PartialEq, Serialize, Deserialize, specta::Type)]
pub enum TAlertLevel {
    Rational,     // 理性提醒（浮盈 > 1%）
    Warning,      // 吐槽提醒（浮盈 > 1.5% 且持有 > 2小时）
    Critical,     // 打脸警报（从峰值回撤 > 3%）
}

/// MACD 信号类型
#[derive(Debug, Clone, Copy, PartialEq, Serialize, Deserialize, specta::Type)]
pub enum MacdSignal {
    None,       // 无信号
    GoldenCross, // 金叉（DIF 上穿 DEA）
    DeathCross,  // 死叉（DIF 下穿 DEA）
    AboveZero,   // DIF 上穿零轴
    BelowZero,   // DIF 下穿零轴
}

/// KDJ 信号类型
#[derive(Debug, Clone, Copy, PartialEq, Serialize, Deserialize, specta::Type)]
pub enum KdjSignal {
    None,
    OverBought,  // 超买（J > 100 或 K > 80, D > 80）
    OverSold,    // 超卖（J < 0 或 K < 20, D < 20）
    GoldenCross, // 金叉
    DeathCross,  // 死叉
}

/// MACD 计算结果
#[derive(Debug, Clone, Copy, Serialize, Deserialize, specta::Type)]
pub struct MacdResult {
    pub dif: f64,      // DIF = EMA12 - EMA26
    pub dea: f64,      // DEA = EMA(DIF, 9)
    pub macd: f64,     // MACD 柱状 = 2 * (DIF - DEA)
    pub signal: MacdSignal,
}

/// KDJ 计算结果
#[derive(Debug, Clone, Copy, Serialize, Deserialize, specta::Type)]
pub struct KdjResult {
    pub k: f64,
    pub d: f64,
    pub j: f64,
    pub signal: KdjSignal,
}

/// 单只股票的盯盘状态
#[derive(Debug, Clone, Serialize, Deserialize, specta::Type)]
pub struct TMonitorState {
    pub stock_code: String,
    pub stock_name: String,
    pub monitor_type: TMonitorType,
    // 价格相关
    pub buy_price: Option<f64>,     // 买入价（用户确认后设置）
    pub buy_quantity: Option<i32>,  // 买入数量
    pub buy_time: Option<String>,
    pub current_price: f64,
    pub peak_price: f64,            // 持有期间最高价
    pub price_history: Vec<(String, f64)>,  // 分时价格历史
    // 浮盈计算
    pub profit_amount: f64,         // 浮盈金额
    pub profit_percent: f64,        // 浮盈比例
    pub drawdown_from_peak: f64,   // 从峰值回撤比例
    // 指标
    pub macd: MacdResult,
    pub kdj: KdjResult,
    // 提醒状态
    pub last_alert_level: Option<TAlertLevel>,
    pub alert_count: i32,
    pub last_indicator_signal: Option<String>, // 防指标信号重复刷屏
    // 时间
    pub hold_duration_minutes: i64,
    pub last_update: String,
    // 历史 K 线基线（用于计算指标，不序列化）
    #[serde(skip)]
    pub price_bars: Vec<PriceBar>,
}

/// 确认卖出结果
#[derive(Debug, Clone, Serialize, Deserialize, specta::Type)]
pub struct ConfirmSellResult {
    pub profit: f64,
    pub profit_pct: f64,
    pub buy_price: f64,
    pub peak_price: f64,
    pub peak_profit: f64,
    pub peak_profit_rate: f64,
    pub buy_time: String,
    pub sell_time: String,
    pub stock_code: String,
    pub stock_name: String,
}

/// T 仔提醒信号
#[derive(Debug, Clone, Serialize, specta::Type)]
pub struct TMonitorSignal {
    pub id: String,
    pub stock_code: String,
    pub stock_name: String,
    pub level: TAlertLevel,
    pub message: String,
    pub current_price: f64,
    pub profit_percent: f64,
    pub drawdown_from_peak: f64,
    pub macd_signal: String,
    pub kdj_signal: String,
    pub timestamp: String,
    pub is_read: bool,
}

/// 盯盘服务（全局单例）
pub struct TMonitorService {
    monitoring_stocks: HashMap<String, TMonitorState>,
    signals: Vec<TMonitorSignal>,
    is_running: bool,
}

impl Default for TMonitorService {
    fn default() -> Self {
        Self::new()
    }
}

impl TMonitorService {
    pub fn new() -> Self {
        Self {
            monitoring_stocks: HashMap::new(),
            signals: Vec::new(),
            is_running: false,
        }
    }

    /// 开始监控一只股票
    pub fn start_monitoring_sync(
        &mut self,
        stock_code: &str,
        stock_name: &str,
        monitor_type: TMonitorType,
        buy_price: Option<f64>,
        buy_quantity: Option<i32>,
        price_bars: Vec<PriceBar>,
    ) {
        let now = chrono::Local::now().format("%Y-%m-%d %H:%M:%S").to_string();

        // 计算初始 MACD
        let closes: Vec<f64> = price_bars.iter().map(|b| b.close).collect();
        let highs: Vec<f64> = price_bars.iter().map(|b| b.high).collect();
        let lows: Vec<f64> = price_bars.iter().map(|b| b.low).collect();
        let (dif, dea, macd_hist) = calculate_macd(&closes, 12, 26, 9);
        let (k, d, j) = calculate_kdj(&highs, &lows, &closes, 9, 3, 3);

        let macd = MacdResult {
            dif: dif.last().copied().unwrap_or(0.0),
            dea: dea.last().copied().unwrap_or(0.0),
            macd: macd_hist.last().copied().unwrap_or(0.0),
            signal: MacdSignal::None,
        };

        let kdj = KdjResult {
            k: k.last().copied().unwrap_or(50.0),
            d: d.last().copied().unwrap_or(50.0),
            j: j.last().copied().unwrap_or(50.0),
            signal: KdjSignal::None,
        };

        let state = TMonitorState {
            stock_code: stock_code.to_string(),
            stock_name: stock_name.to_string(),
            monitor_type,
            buy_price,
            buy_quantity,
            buy_time: buy_price.map(|_| now.clone()),
            current_price: buy_price.unwrap_or(0.0),
            peak_price: buy_price.unwrap_or(0.0),
            price_history: Vec::new(),
            profit_amount: 0.0,
            profit_percent: 0.0,
            drawdown_from_peak: 0.0,
            macd,
            kdj,
            last_alert_level: None,
            alert_count: 0,
            last_indicator_signal: None,
            hold_duration_minutes: 0,
            last_update: now,
            price_bars,
        };

        self.monitoring_stocks.insert(stock_code.to_string(), state);
        self.is_running = true;
    }

    /// 停止监控一只股票
    pub fn stop_monitoring(&mut self, stock_code: &str) -> Result<()> {
        self.monitoring_stocks.remove(stock_code);
        if self.monitoring_stocks.is_empty() {
            self.is_running = false;
        }
        Ok(())
    }

    /// 更新价格并检测提醒信号
    pub fn update_price(
        &mut self,
        stock_code: &str,
        price: f64,
    ) -> Option<TMonitorSignal> {
        // 第一步：获取并更新状态
        let (mut state_clone, need_update) = {
            let state = match self.monitoring_stocks.get_mut(stock_code) {
                Some(s) => s,
                None => return None,
            };

            let now = chrono::Local::now().format("%Y-%m-%d %H:%M:%S").to_string();

            // 更新价格
            state.current_price = price;
            state.price_history.push((now.clone(), price));
            state.last_update = now.clone();

            // 更新峰值
            if price > state.peak_price {
                state.peak_price = price;
            }

            // ========== MACD 动态更新 ==========
            if let Some(last) = state.price_bars.last_mut() {
                last.close = price;
            }

            let closes: Vec<f64> = state.price_bars.iter().map(|b| b.close).collect();
            let highs: Vec<f64> = state.price_bars.iter().map(|b| b.high).collect();
            let lows: Vec<f64> = state.price_bars.iter().map(|b| b.low).collect();
            let (dif, dea, macd_hist) = calculate_macd(&closes, 12, 26, 9);
            let (k, d, j) = calculate_kdj(&highs, &lows, &closes, 9, 3, 3);

            let prev_dif = state.macd.dif;
            let prev_dea = state.macd.dea;

            let dif_new = dif.last().copied().unwrap_or(0.0);
            let dea_new = dea.last().copied().unwrap_or(0.0);
            let macd_new = macd_hist.last().copied().unwrap_or(0.0);

            let macd_signal = Self::detect_macd_signal(prev_dif, prev_dea, dif_new, dea_new);

            state.macd = MacdResult {
                dif: dif_new,
                dea: dea_new,
                macd: macd_new,
                signal: macd_signal,
            };

            // ========== KDJ 动态更新 ==========
            let prev_k = state.kdj.k;
            let prev_d = state.kdj.d;
            let k_new = k.last().copied().unwrap_or(50.0);
            let d_new = d.last().copied().unwrap_or(50.0);
            let j_new = j.last().copied().unwrap_or(50.0);

            let kdj_signal = Self::detect_kdj_signal(prev_k, prev_d, k_new, d_new, j_new);

            state.kdj = KdjResult {
                k: k_new,
                d: d_new,
                j: j_new,
                signal: kdj_signal,
            };

            // 计算浮盈
            if let Some(buy_price) = state.buy_price {
                let quantity = state.buy_quantity.unwrap_or(100) as f64;
                state.profit_amount = (price - buy_price) * quantity;
                state.profit_percent = (price - buy_price) / buy_price * 100.0;

                // 计算回撤（相对峰值价格的真实跌幅）
                if state.peak_price > 0.0 {
                    state.drawdown_from_peak = (state.peak_price - price) / state.peak_price * 100.0;
                }
            }

            // 更新持有时长
            if let Some(buy_time) = &state.buy_time {
                if let Ok(dt) = chrono::NaiveDateTime::parse_from_str(buy_time, "%Y-%m-%d %H:%M:%S") {
                    let now_dt = chrono::Local::now().naive_local();
                    state.hold_duration_minutes = (now_dt - dt).num_minutes();
                }
            }

            let need_update = state.buy_price.is_some()
                || !matches!(state.macd.signal, MacdSignal::None)
                || !matches!(state.kdj.signal, KdjSignal::None);

            (state.clone(), need_update)
        };

        // 第二步：生成信号（此时不再持有 monitoring_stocks 的可变借用）
        if !need_update {
            return None;
        }

        let signal = Self::create_alert_signal(&mut state_clone)?;

        // 添加到信号列表
        self.signals.push(signal.clone());
        if self.signals.len() > 50 {
            self.signals.remove(0);
        }

        // 同步状态回实际监控数据
        if let Some(state) = self.monitoring_stocks.get_mut(stock_code) {
            state.last_alert_level = Some(signal.level);
            state.alert_count += 1;
            state.last_indicator_signal = state_clone.last_indicator_signal.clone();
        }

        Some(signal)
    }

    /// 创建提醒信号
    fn create_alert_signal(state: &mut TMonitorState) -> Option<TMonitorSignal> {
        // 检查指标信号（优先）
        let indicator_signal = Self::create_indicator_signal(state);
        if indicator_signal.is_some() {
            return indicator_signal;
        }

        let buy_price = state.buy_price?;
        let profit_pct = state.profit_percent;
        let hold_minutes = state.hold_duration_minutes;
        let drawdown = state.drawdown_from_peak;

        // 避免重复发送相同层级的提醒
        if state.last_alert_level.is_some() && state.alert_count > 0 {
            return None;
        }

        // 生成信号消息
        let (level, message) = if state.peak_price > buy_price && drawdown > 3.0 && profit_pct > 0.0 {
            // 🔴 打脸警报：从峰值回撤 > 3%
            let dropped_amount = (state.peak_price - state.current_price) * state.buy_quantity.unwrap_or(100) as f64;
            (
                TAlertLevel::Critical,
                format!(
                    "🔥 注意！从峰值回撤了 {:.1}%，少赚 ¥{:.0}！\n上次这么犹豫，最后亏了不少啊！",
                    drawdown, dropped_amount
                ),
            )
        } else if profit_pct > 1.5 && hold_minutes > 120 {
            // 🟡 吐槽提醒：浮盈 > 1.5% 且持有 > 2小时
            (
                TAlertLevel::Warning,
                format!(
                    "已经赚了 {:.1}% 了，还等什么？\n这只票你之前 T 飞了 N 次，这次要把握！",
                    profit_pct
                ),
            )
        } else if profit_pct > 1.0 {
            // 🟢 理性提醒：浮盈 > 1%
            (
                TAlertLevel::Rational,
                format!(
                    "当前浮盈 {:.1}%，可以考虑止盈了。",
                    profit_pct
                ),
            )
        } else {
            return None;
        };

        Some(TMonitorSignal {
            id: format!("signal_{}", chrono::Local::now().timestamp_millis()),
            stock_code: state.stock_code.clone(),
            stock_name: state.stock_name.clone(),
            level,
            message,
            current_price: state.current_price,
            profit_percent: state.profit_percent,
            drawdown_from_peak: state.drawdown_from_peak,
            macd_signal: format!("{:?}", state.macd.signal),
            kdj_signal: format!("{:?}", state.kdj.signal),
            timestamp: chrono::Local::now().format("%Y-%m-%d %H:%M:%S").to_string(),
            is_read: false,
        })
    }

    /// 创建指标信号（带去重，相同信号只返回一次；信号消失后重新追踪）
    fn create_indicator_signal(state: &mut TMonitorState) -> Option<TMonitorSignal> {
        let signal_key = match state.macd.signal {
            MacdSignal::GoldenCross => Some("macd_golden"),
            MacdSignal::DeathCross => Some("macd_death"),
            MacdSignal::AboveZero => Some("macd_above_zero"),
            MacdSignal::BelowZero => Some("macd_below_zero"),
            _ => None,
        }.or(match state.kdj.signal {
            KdjSignal::OverBought => Some("kdj_overbought"),
            KdjSignal::OverSold => Some("kdj_over_sold"),
            KdjSignal::GoldenCross => Some("kdj_golden"),
            KdjSignal::DeathCross => Some("kdj_death"),
            _ => None,
        });

        // 当前无指标信号，清除追踪（允许下次重新进入时触发）
        if signal_key.is_none() {
            state.last_indicator_signal = None;
            return None;
        }

        // 与上次相同则跳过（持续状态不重复提醒）
        if signal_key.as_ref().map(|s| s.to_string()) == state.last_indicator_signal {
            return None;
        }

        let message = match state.macd.signal {
            MacdSignal::GoldenCross => "📈 MACD 金叉！考虑买入/加仓",
            MacdSignal::DeathCross => "📉 MACD 死叉！考虑卖出/观望",
            MacdSignal::AboveZero => "📈 MACD DIF 上穿零轴！趋势转强",
            MacdSignal::BelowZero => "📉 MACD DIF 下穿零轴！趋势转弱",
            _ => match state.kdj.signal {
                KdjSignal::OverBought => "⚠️ KDJ 超买！考虑止盈",
                KdjSignal::OverSold => "✅ KDJ 超卖！考虑低吸",
                KdjSignal::GoldenCross => "📈 KDJ 金叉！买入信号",
                KdjSignal::DeathCross => "📉 KDJ 死叉！卖出信号",
                _ => return None,
            },
        };

        // 记录本次信号
        state.last_indicator_signal = signal_key.map(|s| s.to_string());

        Some(TMonitorSignal {
            id: format!("signal_{}", chrono::Local::now().timestamp_millis()),
            stock_code: state.stock_code.clone(),
            stock_name: state.stock_name.clone(),
            level: TAlertLevel::Rational,
            message: message.to_string(),
            current_price: state.current_price,
            profit_percent: state.profit_percent,
            drawdown_from_peak: state.drawdown_from_peak,
            macd_signal: format!("{:?}", state.macd.signal),
            kdj_signal: format!("{:?}", state.kdj.signal),
            timestamp: chrono::Local::now().format("%Y-%m-%d %H:%M:%S").to_string(),
            is_read: false,
        })
    }

    /// 检测 MACD 信号
    fn detect_macd_signal(prev_dif: f64, prev_dea: f64, dif: f64, dea: f64) -> MacdSignal {
        // 金叉：DIF 上穿 DEA
        if prev_dif <= prev_dea && dif > dea {
            return MacdSignal::GoldenCross;
        }
        // 死叉：DIF 下穿 DEA
        if prev_dif >= prev_dea && dif < dea {
            return MacdSignal::DeathCross;
        }
        // 上穿零轴
        if prev_dif <= 0.0 && dif > 0.0 {
            return MacdSignal::AboveZero;
        }
        // 下穿零轴
        if prev_dif >= 0.0 && dif < 0.0 {
            return MacdSignal::BelowZero;
        }
        MacdSignal::None
    }

    /// 检测 KDJ 信号
    fn detect_kdj_signal(prev_k: f64, prev_d: f64, k: f64, d: f64, j: f64) -> KdjSignal {
        // 金叉：K 上穿 D
        if prev_k <= prev_d && k > d {
            return KdjSignal::GoldenCross;
        }
        // 死叉：K 下穿 D
        if prev_k >= prev_d && k < d {
            return KdjSignal::DeathCross;
        }
        // 超买
        if j > 100.0 || (k > 80.0 && d > 80.0) {
            return KdjSignal::OverBought;
        }
        // 超卖
        if j < 0.0 || (k < 20.0 && d < 20.0) {
            return KdjSignal::OverSold;
        }
        KdjSignal::None
    }

    /// 获取未读信号
    pub fn get_unread_signals(&mut self) -> Vec<TMonitorSignal> {
        let signals: Vec<TMonitorSignal> = self.signals
            .iter()
            .filter(|s| !s.is_read)
            .cloned()
            .collect();

        // 标记为已读
        for s in &mut self.signals {
            s.is_read = true;
        }

        signals
    }

    /// 获取所有监控中的股票
    pub fn get_monitoring_stocks(&self) -> Vec<TMonitorState> {
        self.monitoring_stocks.values().cloned().collect()
    }

    /// 用户确认买入价格
    pub fn confirm_buy_price(&mut self, stock_code: &str, buy_price: f64) -> Result<()> {
        if let Some(state) = self.monitoring_stocks.get_mut(stock_code) {
            state.buy_price = Some(buy_price);
            state.buy_time = Some(chrono::Local::now().format("%Y-%m-%d %H:%M:%S").to_string());
            state.peak_price = buy_price;
        }
        Ok(())
    }

    /// 用户确认卖出（完成一次 T）
    pub fn confirm_sell(&mut self, stock_code: &str, sell_price: f64) -> Result<ConfirmSellResult> {
        let state = self.monitoring_stocks.remove(stock_code)
            .ok_or_else(|| format!("该股票不在监控中: {}", stock_code))?;

        let buy_price = state.buy_price.unwrap_or(sell_price);
        let quantity = state.buy_quantity.unwrap_or(100) as f64;
        let profit = (sell_price - buy_price) * quantity;
        let profit_pct = (sell_price - buy_price) / buy_price * 100.0;

        let peak_profit = (state.peak_price - buy_price) * quantity;
        let peak_profit_rate = if buy_price > 0.0 {
            (state.peak_price - buy_price) / buy_price
        } else { 0.0 };

        let now = chrono::Local::now().format("%Y-%m-%d %H:%M:%S").to_string();
        let result = ConfirmSellResult {
            profit,
            profit_pct,
            buy_price,
            peak_price: state.peak_price,
            peak_profit,
            peak_profit_rate,
            buy_time: state.buy_time.unwrap_or_else(|| now.clone()),
            sell_time: now,
            stock_code: state.stock_code.clone(),
            stock_name: state.stock_name.clone(),
        };

        if self.monitoring_stocks.is_empty() {
            self.is_running = false;
        }

        Ok(result)
    }

    /// 收盘后清空所有状态
    pub fn clear_all(&mut self) {
        self.monitoring_stocks.clear();
        self.signals.clear();
        self.is_running = false;
    }

}

/// 全局 T 仔盯盘服务实例
pub static T_MONITOR: once_cell::sync::Lazy<Arc<Mutex<TMonitorService>>> =
    once_cell::sync::Lazy::new(|| Arc::new(Mutex::new(TMonitorService::new())));
