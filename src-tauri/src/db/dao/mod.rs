//! 数据访问层 (Data Access Object)
//!
//! 职责分离：
//! - DAO 层：只负责数据库 CRUD 操作，不包含业务逻辑
//! - Service 层：负责业务逻辑，通过 DAO 访问数据库
//! - Command 层：API 接口层，调用 Service

pub mod common;
pub mod trade_set;
pub mod trade_set_operation;
pub mod t_trade_pair;
pub mod position;
pub mod signal;
pub mod stats;

#[allow(unused)]
pub use common::*;
pub use trade_set::TradeSetDao;
pub use trade_set_operation::TradeSetOperationDao;
pub use t_trade_pair::TTradePairDao;
pub use position::PositionDao;
pub use signal::SignalDao;
pub use stats::StatsDao;

/// DAO Result 类型别名 - 直接使用 sqlx::Error
pub type DaoResult<T> = std::result::Result<T, sqlx::Error>;
