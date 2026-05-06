use crate::services::stock_data_service::fetch_latest_price;
use crate::db::get_db_pool;
use crate::db::models::TradeStatus;
use crate::utils::error::Result;

/// 刷新所有持仓股票的价格并更新到数据库
/// 返回：成功更新的股票数量
pub async fn refresh_all_position_prices() -> Result<usize> {
    let pool = get_db_pool()?;

    // 获取所有持仓股票
    let positions: Vec<(String, String)> = sqlx::query_as(
        "SELECT stock_code, stock_name FROM positions ORDER BY created_at"
    )
    .fetch_all(pool)
    .await
    ?;

    let mut updated_count = 0;

    for (stock_code, _stock_name) in positions {
        match fetch_latest_price(&stock_code).await {
            Ok(latest_price) if latest_price > 0.0 => {
                // 更新 positions 表
                sqlx::query(
                    "UPDATE positions SET current_price = ?, updated_at = CURRENT_TIMESTAMP WHERE stock_code = ?"
                )
                .bind(latest_price)
                .bind(&stock_code)
                .execute(pool)
                .await
                ?;

                // 更新 trade_sets 表
                sqlx::query(
                    "UPDATE trade_sets SET current_price = ?, updated_at = CURRENT_TIMESTAMP WHERE stock_code = ? AND status = ?"
                )
                .bind(latest_price)
                .bind(&stock_code)
                .bind(TradeStatus::Open)
                .execute(pool)
                .await
                ?;

                updated_count += 1;
            }
            Err(e) => {
                tracing::warn!("获取价格失败 {}: {}", stock_code, e);
            }
            _ => {}
        }
    }

    Ok(updated_count)
}
