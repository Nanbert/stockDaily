use crate::db::models::{CreateSignalDto, RiskAlert, SignalType, StockSignal};
use crate::utils::error::Result;
use sqlx::SqlitePool;
use chrono::Local;

pub async fn create_signal(pool: &SqlitePool, dto: CreateSignalDto) -> Result<StockSignal> {
    let now = Local::now().to_rfc3339();

    let id = sqlx::query(
        r#"
        INSERT INTO stock_signals (
            stock_code, signal_date, signal_category, signal_type, signal_name,
            importance, old_value, new_value, description, risk_score,
            is_auto_detected, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        "#
    )
    .bind(&dto.stock_code)
    .bind(&dto.signal_date)
    .bind(&dto.signal_category)
    .bind(&dto.signal_type)
    .bind(&dto.signal_name)
    .bind(dto.importance)
    .bind(&dto.old_value)
    .bind(&dto.new_value)
    .bind(&dto.description)
    .bind(dto.risk_score)
    .bind(false)
    .bind(&now)
    .execute(pool)
    .await?
    .last_insert_rowid();

    let signal = sqlx::query_as::<_, StockSignal>("SELECT * FROM stock_signals WHERE id = ?")
        .bind(id)
        .fetch_one(pool)
        .await?;

    Ok(signal)
}

pub async fn get_signals(
    pool: &SqlitePool,
    stock_code: Option<String>,
    _start_date: Option<String>,
    _end_date: Option<String>,
    _category: Option<String>,
) -> Result<Vec<StockSignal>> {
    let mut sql = "SELECT * FROM stock_signals".to_string();
    if stock_code.is_some() {
        sql.push_str(" WHERE stock_code = ?");
    }
    sql.push_str(" ORDER BY signal_date DESC LIMIT 50");

    let mut query = sqlx::query_as::<_, StockSignal>(&sql);
    if let Some(sc) = &stock_code {
        query = query.bind(sc);
    }

    let signals = query.fetch_all(pool).await?;
    Ok(signals)
}

pub async fn delete_signal(pool: &SqlitePool, signal_id: i64) -> Result<()> {
    sqlx::query("DELETE FROM stock_signals WHERE id = ?")
        .bind(signal_id)
        .execute(pool)
        .await?;
    Ok(())
}

pub async fn calculate_risk_score(pool: &SqlitePool, stock_code: &str) -> Result<RiskAlert> {
    let signals: Vec<(f64, SignalType, String)> = sqlx::query_as(
        r#"
        SELECT risk_score, signal_type, signal_date
        FROM stock_signals
        WHERE stock_code = ?
        ORDER BY signal_date DESC
        LIMIT 30
        "#
    )
    .bind(stock_code)
    .fetch_all(pool)
    .await?;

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

    let existing: Option<(i64,)> = sqlx::query_as(
        "SELECT id FROM risk_alerts WHERE stock_code = ? AND alert_date = ?"
    )
    .bind(stock_code)
    .bind(&today_str)
    .fetch_optional(pool)
    .await?;

    if let Some((id,)) = existing {
        sqlx::query(
            r#"
            UPDATE risk_alerts SET
                cumulative_risk = ?, risk_level = ?,
                positive_count = ?, negative_count = ?
            WHERE id = ?
            "#
        )
        .bind(cumulative_risk)
        .bind(risk_level)
        .bind(positive_count)
        .bind(negative_count)
        .bind(id)
        .execute(pool)
        .await?;

        let alert = sqlx::query_as::<_, RiskAlert>("SELECT * FROM risk_alerts WHERE id = ?")
            .bind(id)
            .fetch_one(pool)
            .await?;
        Ok(alert)
    } else {
        let id = sqlx::query(
            r#"
            INSERT INTO risk_alerts (
                stock_code, alert_date, cumulative_risk, risk_level,
                positive_count, negative_count, is_acknowledged, created_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
            "#
        )
        .bind(stock_code)
        .bind(&today_str)
        .bind(cumulative_risk)
        .bind(risk_level)
        .bind(positive_count)
        .bind(negative_count)
        .bind(false)
        .bind(&now)
        .execute(pool)
        .await?
        .last_insert_rowid();

        let alert = sqlx::query_as::<_, RiskAlert>("SELECT * FROM risk_alerts WHERE id = ?")
            .bind(id)
            .fetch_one(pool)
            .await?;
        Ok(alert)
    }
}

pub async fn get_risk_alerts(pool: &SqlitePool) -> Result<Vec<RiskAlert>> {
    let alerts = sqlx::query_as::<_, RiskAlert>(
        "SELECT * FROM risk_alerts ORDER BY alert_date DESC LIMIT 20"
    )
    .fetch_all(pool)
    .await?;
    Ok(alerts)
}

pub async fn acknowledge_alert(pool: &SqlitePool, alert_id: i64) -> Result<()> {
    sqlx::query(
        "UPDATE risk_alerts SET is_acknowledged = 1 WHERE id = ?"
    )
    .bind(alert_id)
    .execute(pool)
    .await?;
    Ok(())
}
