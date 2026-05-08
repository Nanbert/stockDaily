//! 技术指标通用类型定义

use serde::{Deserialize, Serialize};
use specta::Type;

use crate::db::models::SignalType;

/// 单个指标的历史数据点
#[derive(Debug, Clone, Serialize, Deserialize, Type)]
pub struct IndicatorHistoryPoint {
    pub date: String,
    pub rsi: Option<f64>,
    pub macd_dif: Option<f64>,
    pub macd_dea: Option<f64>,
    pub macd_hist: Option<f64>,
    pub kdj_k: Option<f64>,
    pub kdj_d: Option<f64>,
    pub kdj_j: Option<f64>,
    pub force_raw: Option<f64>,    // 原始强力指数
    pub force_ema2: Option<f64>,   // 2日EMA平滑（短线）
    pub force_ema13: Option<f64>,  // 13日EMA平滑（长线）
}

/// 单个技术指标信号
#[derive(Debug, Clone, Serialize, Deserialize, Type)]
pub struct IndicatorSignal {
    /// 信号日期
    pub date: String,
    /// 信号类型
    pub signal_type: SignalType,
    /// 信号显示名称
    pub signal_name: String,
    /// 算法内唯一标记（用于去重和统计）
    pub signal_tag: String,
    /// 当时的指标值（JSON 格式）
    pub indicator_value: serde_json::Value,
    /// 描述信息
    pub description: Option<String>,
}

/// 信号计数统计
#[derive(Debug, Clone, Serialize, Deserialize, Type)]
pub struct SignalCount {
    /// 信号 tag
    pub tag: String,
    /// 信号显示名称
    pub name: String,
    /// 信号类型
    pub signal_type: SignalType,
    /// 出现次数
    pub count: i32,
}

/// 单个算法的统计结果
#[derive(Debug, Clone, Default, Serialize, Deserialize, Type)]
pub struct IndicatorStatistics {
    /// 算法ID
    pub algorithm_id: String,
    /// 算法名称
    pub algorithm_name: String,
    /// 各信号类型的计数
    pub signals: Vec<SignalCount>,
}
