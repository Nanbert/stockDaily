use crate::db::dao::PositionDao;
use crate::db::models::Position;
use crate::utils::error::{AppError, Result};
use sqlx::SqlitePool;

/// 从 trade_sets 表获取持仓（进行中的完整交易）
pub async fn get_positions(pool: &SqlitePool) -> Result<Vec<Position>> {
    let positions = PositionDao::list_all(pool).await?;
    Ok(positions)
}

pub async fn get_position_by_code(pool: &SqlitePool, stock_code: &str) -> Result<Position> {
    let position = PositionDao::get_by_stock(pool, stock_code).await?
        .ok_or_else(|| AppError::NotFound(format!("Position {} not found", stock_code)))?;
    Ok(position)
}

pub async fn update_position_price(
    pool: &SqlitePool,
    stock_code: &str,
    current_price: f64,
) -> Result<Position> {
    PositionDao::update_current_price(pool, stock_code, current_price).await?;
    get_position_by_code(pool, stock_code).await
}
