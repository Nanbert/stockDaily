//! 数据访问层 (Data Access Object)
//!
//! 职责分离：
//! - DAO 层：只负责数据库 CRUD 操作，不包含业务逻辑
//! - Service 层：负责业务逻辑，通过 DAO 访问数据库
//! - Command 层：API 接口层，调用 Service

pub mod common;
pub mod trade;
pub mod trade_set;
pub mod trade_set_operation;
pub mod t_trade_pair;
pub mod position;
pub mod signal;
pub mod stats;

#[allow(unused)]
pub use common::*;
pub use trade::TradeDao;
pub use trade_set::TradeSetDao;
pub use trade_set_operation::TradeSetOperationDao;
pub use t_trade_pair::TTradePairDao;
pub use position::PositionDao;
pub use signal::SignalDao;
pub use stats::StatsDao;

/// DAO 错误类型
#[derive(Debug, thiserror::Error)]
pub enum DaoError {
    #[error("Database error: {0}")]
    Database(#[from] sqlx::Error),

    #[error("Record not found: {0}")]
    NotFound(String),
}

impl From<DaoError> for crate::utils::error::AppError {
    fn from(err: DaoError) -> Self {
        match err {
            DaoError::Database(e) => crate::utils::error::AppError::Database(e.to_string()),
            DaoError::NotFound(msg) => crate::utils::error::AppError::NotFound(msg),
        }
    }
}

/// DAO Result 类型别名
pub type DaoResult<T> = std::result::Result<T, DaoError>;
