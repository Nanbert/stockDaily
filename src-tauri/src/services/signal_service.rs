use crate::db::dao::SignalDao;
use crate::db::models::{CreateSignalDto, RiskAlert, SignalType, StockSignal};
use crate::utils::error::Result;
use sqlx::SqlitePool;
use chrono::Local;

pub async fn create_signal(pool: &SqlitePool, dto: CreateSignalDto) -> Result<StockSignal> {
    let signal = SignalDao::create(pool, dto).await?;
    Ok(signal)
}

pub async fn get_signals(
    pool: &SqlitePool,
    stock_code: Option<String>,
    _start_date: Option<String>,
    _end_date: Option<String>,
    _category: Option<String>,
) -> Result<Vec<StockSignal>> {
    let signals = SignalDao::list(pool, stock_code.as_deref()).await?;
    Ok(signals)
}

pub async fn delete_signal(pool: &SqlitePool, signal_id: i64) -> Result<()> {
    SignalDao::delete(pool, signal_id).await?;
    Ok(())
}

pub async fn calculate_risk_score(pool: &SqlitePool, stock_code: &str) -> Result<RiskAlert> {
    let signals = SignalDao::get_signals_for_risk_calc(pool, stock_code).await?;

    let mut cumulative_risk = 0.0;
    let mut positive_count = 0;
    let mut negative_count = 0;

    let today = Local::now().date_naive();

    for (risk_score, signal_type, signal_date) in signals {
        let signal_date_naive = chrono::NaiveDate::parse_from_str(&signal_date, "%Y-%m-%d")
            .unwrap_or_else(|_| today);
        let days_ago = (today - signal_date_naive).num_days() as f64;

        let decay = (-days_ago / 30.0).exp();
        cumulative_risk += risk_score * decay;

        match signal_type {
            SignalType::Positive => positive_count += 1,
            SignalType::Negative => negative_count += 1,
            SignalType::Neutral => {}
        }
    }

    let risk_level = match cumulative_risk {
        r if r < 10.0 => "LOW",
        r if r < 25.0 => "MEDIUM",
        r if r < 50.0 => "HIGH",
        _ => "CRITICAL",
    };

    let today_str = today.format("%Y-%m-%d").to_string();
    let now = Local::now().to_rfc3339();

    let mut tx = pool.begin().await?;

    let existing_id = SignalDao::get_today_alert_tx(&mut tx, stock_code, &today_str).await?;

    let alert = if let Some(id) = existing_id {
        SignalDao::update_risk_alert_tx(
            &mut tx,
            id,
            cumulative_risk,
            risk_level,
            positive_count,
            negative_count,
        ).await?;

        SignalDao::get_risk_alert_by_id_tx(&mut tx, id).await?
    } else {
        let id = SignalDao::create_risk_alert_tx(
            &mut tx,
            stock_code,
            &today_str,
            cumulative_risk,
            risk_level,
            positive_count,
            negative_count,
            &now,
        ).await?;

        SignalDao::get_risk_alert_by_id_tx(&mut tx, id).await?
    };

    tx.commit().await?;

    Ok(alert)
}

pub async fn get_risk_alerts(pool: &SqlitePool) -> Result<Vec<RiskAlert>> {
    let alerts = SignalDao::get_risk_alerts(pool).await?;
    Ok(alerts)
}

pub async fn acknowledge_alert(pool: &SqlitePool, alert_id: i64) -> Result<()> {
    SignalDao::acknowledge_alert(pool, alert_id).await?;
    Ok(())
}
