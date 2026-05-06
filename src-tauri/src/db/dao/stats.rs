//! 统计数据访问对象

use super::DaoResult;
use sqlx::SqlitePool;

/// 统计数据访问对象
pub struct StatsDao;

impl StatsDao {
    /// 获取基本统计信息
    pub async fn get_basic_stats(pool: &SqlitePool) -> DaoResult<(i64, i64, i64, f64, f64, f64)> {
        let row = sqlx::query_as(
            r#"
            SELECT
                COUNT(*) as total_trades,
                COUNT(CASE WHEN trade_type = 'SELL' AND realized_pnl > 0 THEN 1 END) as win_trades,
                COUNT(CASE WHEN trade_type = 'SELL' AND realized_pnl <= 0 THEN 1 END) as lose_trades,
                COALESCE(SUM(CASE WHEN trade_type = 'SELL' THEN realized_pnl END), 0) as total_pnl,
                COALESCE(MAX(CASE WHEN trade_type = 'SELL' THEN realized_pnl END), 0) as max_profit,
                COALESCE(MIN(CASE WHEN trade_type = 'SELL' THEN realized_pnl END), 0) as max_loss
            FROM trades
            "#
        )
        .fetch_one(pool)
        .await?;

        Ok(row)
    }

    /// 获取月度盈亏统计
    pub async fn get_monthly_pnl(pool: &SqlitePool) -> DaoResult<Vec<(String, f64)>> {
        let results = sqlx::query_as(
            r#"
            SELECT
                SUBSTR(trade_date, 1, 7) as month,
                SUM(realized_pnl) as pnl
            FROM trades
            WHERE trade_type = 'SELL'
            GROUP BY SUBSTR(trade_date, 1, 7)
            ORDER BY month
            "#
        )
        .fetch_all(pool)
        .await?;

        Ok(results)
    }

    /// 获取每日盈亏用于权益曲线
    pub async fn get_daily_pnl(pool: &SqlitePool) -> DaoResult<Vec<(String, f64)>> {
        let daily_pnl = sqlx::query_as(
            r#"
            SELECT trade_date, SUM(realized_pnl) as daily_pnl
            FROM trades
            WHERE trade_type = 'SELL'
            GROUP BY trade_date
            ORDER BY trade_date
            "#
        )
        .fetch_all(pool)
        .await?;

        Ok(daily_pnl)
    }
}
