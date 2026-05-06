use crate::db::models::{Position, TradeStatus};
use crate::db::queries;
use crate::utils::error::{AppError, Result};
use sqlx::{SqlitePool, SqliteConnection};
use chrono::Local;

/// 从 trade_sets 表获取持仓（进行中的完整交易）
pub async fn get_positions(pool: &SqlitePool) -> Result<Vec<Position>> {
    let positions = sqlx::query_as::<_, Position>(queries::SQL_GET_ALL_POSITIONS)
        .bind(TradeStatus::Open)
        .fetch_all(pool)
        .await?;
    Ok(positions)
}

pub async fn get_position_by_code(pool: &SqlitePool, stock_code: &str) -> Result<Position> {
    sqlx::query_as::<_, Position>(queries::SQL_GET_POSITION_BY_STOCK)
        .bind(stock_code)
        .bind(TradeStatus::Open)
        .fetch_optional(pool)
        .await?
        .ok_or_else(|| AppError::NotFound(format!("Position {} not found", stock_code)))
}

pub async fn update_position_price(
    pool: &SqlitePool,
    stock_code: &str,
    current_price: f64,
) -> Result<Position> {
    let now = Local::now().to_rfc3339();

    sqlx::query(
        "UPDATE trade_sets SET current_price = ?, updated_at = ? WHERE stock_code = ? AND status = ?"
    )
    .bind(current_price)
    .bind(&now)
    .bind(stock_code)
    .bind(TradeStatus::Open)
    .execute(pool)
    .await?;

    get_position_by_code(pool, stock_code).await
}

/// 更新做T统计（现在直接更新 trade_sets 表）
pub async fn update_position_t_stats_tx(
    tx: &mut SqliteConnection,
    stock_code: &str,
    t_pnl: f64,
    success: bool,
) -> Result<()> {
    let now = Local::now().to_rfc3339();
    let success_inc = if success { 1 } else { 0 };

    sqlx::query(
        r#"
        UPDATE trade_sets SET
            total_t_pnl = total_t_pnl + ?,
            t_count = t_count + 1,
            t_success_count = t_success_count + ?,
            updated_at = ?
        WHERE stock_code = ? AND status = ?
        "#
    )
    .bind(t_pnl)
    .bind(success_inc)
    .bind(&now)
    .bind(stock_code)
    .bind(TradeStatus::Open)
    .execute(tx)
    .await?;

    Ok(())
}
