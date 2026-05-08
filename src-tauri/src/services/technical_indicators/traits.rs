//! 技术指标算法 trait 定义

use async_trait::async_trait;
use serde_json::Value;

use crate::services::stop_loss_service::PriceBar;
use crate::db::models::SignalType;

use super::types::{IndicatorSignal, IndicatorStatistics, SignalCount};

/// 技术指标算法 trait
///
/// 所有技术指标算法都需要实现这个 trait
/// 新增算法只需要：
/// 1. 实现此 trait
/// 2. 在 registry.rs 中注册
#[async_trait]
pub trait IndicatorAlgorithm: Send + Sync {
    /// 算法唯一ID
    fn id(&self) -> &'static str;

    /// 算法显示名称
    fn name(&self) -> &'static str;

    /// 默认参数
    fn default_params(&self) -> Value;

    /// 计算指标并检测信号
    ///
    /// # Arguments
    /// * `klines` - K 线数据，按日期从早到晚排序
    /// * `start_date` - 只统计该日期之后的信号（建仓日）
    /// * `params` - 自定义参数（None 则使用默认参数）
    async fn calculate(&self, klines: &[PriceBar], start_date: &str, params: Option<Value>) -> Vec<IndicatorSignal>;

    /// 统计信号（默认实现：按 signal_tag 分组计数）
    /// 算法可以覆写此方法实现自定义统计逻辑
    fn aggregate_signals(&self, signals: &[IndicatorSignal]) -> IndicatorStatistics {
        use std::collections::HashMap;

        let mut counts: HashMap<String, (String, SignalType, i32)> = HashMap::new();

        for signal in signals {
            let entry = counts
                .entry(signal.signal_tag.clone())
                .or_insert_with(|| (signal.signal_name.clone(), signal.signal_type, 0));
            entry.2 += 1;
        }

        let signals = counts
            .into_iter()
            .map(|(tag, (name, signal_type, count))| SignalCount {
                tag,
                name,
                signal_type,
                count,
            })
            .collect();

        IndicatorStatistics {
            algorithm_id: self.id().to_string(),
            algorithm_name: self.name().to_string(),
            signals,
        }
    }
}
