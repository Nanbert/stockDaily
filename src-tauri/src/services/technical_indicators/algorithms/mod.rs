//! 所有技术指标算法实现

pub mod macd;
pub mod rsi;
pub mod kdj;
pub mod force_index;

pub use macd::MacdAlgorithm;
pub use rsi::RsiAlgorithm;
pub use kdj::KdjAlgorithm;
pub use force_index::ForceIndexAlgorithm;
