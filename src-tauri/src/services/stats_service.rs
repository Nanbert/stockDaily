use crate::db::dao::StatsDao;
use crate::db::models::{BasicStats, EquityPoint};
use crate::utils::error::Result;
use sqlx::SqlitePool;

pub async fn get_basic_stats(
    pool: &SqlitePool,
    _start_date: Option<String>,
    _end_date: Option<String>,
) -> Result<BasicStats> {
    let row = StatsDao::get_basic_stats(pool).await?;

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
    let results = StatsDao::get_monthly_pnl(pool).await?;
    Ok(results)
}

pub async fn get_equity_curve(
    pool: &SqlitePool,
    _start_date: Option<String>,
    _end_date: Option<String>,
) -> Result<Vec<EquityPoint>> {
    let daily_pnl = StatsDao::get_daily_pnl(pool).await?;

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
