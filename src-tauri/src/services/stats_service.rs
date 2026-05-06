use crate::db::models::{BasicStats, EquityPoint};
use crate::utils::error::Result;
use sqlx::SqlitePool;

pub async fn get_basic_stats(
    pool: &SqlitePool,
    _start_date: Option<String>,
    _end_date: Option<String>,
) -> Result<BasicStats> {
    let row: (i64, i64, i64, f64, f64, f64) = sqlx::query_as(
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

    let sell_count = row.1 + row.2;
    let win_rate = if sell_count > 0 {
        row.1 as f64 / sell_count as f64
    } else {
        0.0
    };

    let avg_pnl = if sell_count > 0 {
        row.3 / sell_count as f64
    } else {
        0.0
    };

    Ok(BasicStats {
        total_trades: row.0,
        win_trades: row.1,
        lose_trades: row.2,
        win_rate,
        total_pnl: row.3,
        avg_pnl,
        max_profit: row.4,
        max_loss: row.5,
    })
}

pub async fn get_monthly_pnl(pool: &SqlitePool) -> Result<Vec<(String, f64)>> {
    let results: Vec<(String, f64)> = sqlx::query_as(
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

pub async fn get_equity_curve(
    pool: &SqlitePool,
    _start_date: Option<String>,
    _end_date: Option<String>,
) -> Result<Vec<EquityPoint>> {
    let daily_pnl: Vec<(String, f64)> = sqlx::query_as(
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

    let mut cumulative = 0.0;
    let mut curve = Vec::new();

    for (date, pnl) in daily_pnl {
        cumulative += pnl;
        curve.push(EquityPoint {
            date,
            equity: cumulative,
        });
    }

    Ok(curve)
}
