//! 止损算法抽象基类定义

use crate::services::stop_loss_service::{PriceBar, StopLossParams};
use crate::utils::error::Result;

/// 止损算法抽象接口
/// 所有新算法都需要实现这个 trait
pub trait StopLossAlgorithm: Send + Sync {
    /// 算法唯一ID（用于数据库存储和API调用）
    fn id(&self) -> &'static str;

    /// 算法显示名称
    fn name(&self) -> &'static str;

    /// 算法详细说明
    fn description(&self) -> &'static str;

    /// 算法来源（书籍/论文等）
    fn source(&self) -> &'static str {
        ""
    }

    /// 默认参数
    fn default_params(&self) -> StopLossParams;

    /// 计算最新止损价（单点）
    ///
    /// # Arguments
    /// * `price_bars` - 历史K线数据，按时间升序排列（旧->新）
    /// * `params` - 计算参数
    fn calculate(&self, price_bars: &[PriceBar], params: &StopLossParams) -> Result<f64>;
}
