//! 可扩展技术指标框架
//!
//! 提供统一的技术指标计算和信号检测接口，支持插件化扩展新算法。

pub mod traits;
pub mod types;
pub mod registry;
pub mod utils;
pub mod algorithms;

pub use types::IndicatorHistoryPoint;
pub use registry::INDICATOR_REGISTRY;
