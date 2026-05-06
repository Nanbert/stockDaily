//! Signal 表数据访问对象

use crate::db::models::{CreateSignalDto, RiskAlert, SignalType, StockSignal};
use super::DaoResult;
use sqlx::{SqlitePool, SqliteConnection};
use chrono::Local;

/// Signal 数据访问对象
pub struct SignalDao;

impl SignalDao {
    /// 创建新信号
    pub async fn create(
        pool: &SqlitePool,
        dto: CreateSignalDto,
    ) -> DaoResult<StockSignal> {
        let now = Local::now().to_rfc3339();

        let id = sqlx::query(
            r#"
            INSERT INTO stock_signals (
                stock_code, signal_date, signal_category, signal_type,
                signal_name, importance, old_value, new_value,
                description, risk_score, is_auto_detected, created_at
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

    /// 获取所有信号（支持按股票筛选）
    pub async fn list(
        pool: &SqlitePool,
        stock_code: Option<&str>,
    ) -> DaoResult<Vec<StockSignal>> {
        let sql = if stock_code.is_some() {
            "SELECT * FROM stock_signals WHERE stock_code = ? ORDER BY signal_date DESC LIMIT 50"
        } else {
            "SELECT * FROM stock_signals ORDER BY signal_date DESC LIMIT 50"
        };

        let mut query = sqlx::query_as::<_, StockSignal>(sql);
        if let Some(sc) = stock_code {
            query = query.bind(sc);
        }

        let signals = query.fetch_all(pool).await?;
        Ok(signals)
    }

    /// 删除信号
    pub async fn delete(pool: &SqlitePool, id: i64) -> DaoResult<()> {
        sqlx::query("DELETE FROM stock_signals WHERE id = ?")
            .bind(id)
            .execute(pool)
            .await?;

        Ok(())
    }

    /// 获取最近的信号用于风险评分计算
    pub async fn get_signals_for_risk_calc(
        pool: &SqlitePool,
        stock_code: &str,
    ) -> DaoResult<Vec<(f64, SignalType, String)>> {
        let signals = sqlx::query_as(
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

        Ok(signals)
    }

    /// 获取风险预警列表
    pub async fn get_risk_alerts(pool: &SqlitePool) -> DaoResult<Vec<RiskAlert>> {
        let alerts = sqlx::query_as::<_, RiskAlert>(
            "SELECT * FROM risk_alerts ORDER BY alert_date DESC LIMIT 20"
        )
        .fetch_all(pool)
        .await?;

        Ok(alerts)
    }

    /// 确认风险预警
    pub async fn acknowledge_alert(pool: &SqlitePool, alert_id: i64) -> DaoResult<()> {
        sqlx::query(
            "UPDATE risk_alerts SET is_acknowledged = 1 WHERE id = ?"
        )
        .bind(alert_id)
        .execute(pool)
        .await?;

        Ok(())
    }

    /// 检查今天是否已有风险预警（使用事务）
    pub async fn get_today_alert_tx(
        tx: &mut SqliteConnection,
        stock_code: &str,
        today: &str,
    ) -> DaoResult<Option<i64>> {
        let result: Option<(i64,)> = sqlx::query_as(
            "SELECT id FROM risk_alerts WHERE stock_code = ? AND alert_date = ?"
        )
        .bind(stock_code)
        .bind(today)
        .fetch_optional(&mut *tx)
        .await?;

        Ok(result.map(|r| r.0))
    }

    /// 更新风险预警（使用事务）
    pub async fn update_risk_alert_tx(
        tx: &mut SqliteConnection,
        id: i64,
        cumulative_risk: f64,
        risk_level: &str,
        positive_count: i64,
        negative_count: i64,
    ) -> DaoResult<()> {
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
        .execute(&mut *tx)
        .await?;

        Ok(())
    }

    /// 创建风险预警（使用事务）
    pub async fn create_risk_alert_tx(
        tx: &mut SqliteConnection,
        stock_code: &str,
        today: &str,
        cumulative_risk: f64,
        risk_level: &str,
        positive_count: i64,
        negative_count: i64,
        now: &str,
    ) -> DaoResult<i64> {
        let id = sqlx::query(
            r#"
            INSERT INTO risk_alerts (
                stock_code, alert_date, cumulative_risk, risk_level,
                positive_count, negative_count, is_acknowledged, created_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
            "#
        )
        .bind(stock_code)
        .bind(today)
        .bind(cumulative_risk)
        .bind(risk_level)
        .bind(positive_count)
        .bind(negative_count)
        .bind(false)
        .bind(now)
        .execute(&mut *tx)
        .await?
        .last_insert_rowid();

        Ok(id)
    }

    /// 根据 ID 获取风险预警（使用事务）
    pub async fn get_risk_alert_by_id_tx(
        tx: &mut SqliteConnection,
        id: i64,
    ) -> DaoResult<RiskAlert> {
        let alert = sqlx::query_as::<_, RiskAlert>("SELECT * FROM risk_alerts WHERE id = ?")
            .bind(id)
            .fetch_one(&mut *tx)
            .await?;

        Ok(alert)
    }
}
