use crate::db::models::{FeeConfig, SystemConfig, UpdateFeeConfigDto};
use crate::utils::error::Result;
use chrono::Local;
use sqlx::{SqlitePool, SqliteConnection};

/// 获取费率配置
pub async fn get_fee_config(pool: &SqlitePool) -> Result<FeeConfig> {
    let configs = sqlx::query_as::<_, SystemConfig>(
        "SELECT * FROM system_config WHERE config_key IN ('commission_rate', 'stamp_tax_rate', 'transfer_fee_rate', 'min_commission')"
    )
    .fetch_all(pool)
    .await?;

    let mut fee_config = FeeConfig::default();

    for config in configs {
        match config.config_key.as_str() {
            "commission_rate" => fee_config.commission_rate = config.config_value.parse().unwrap_or(0.0003),
            "stamp_tax_rate" => fee_config.stamp_tax_rate = config.config_value.parse().unwrap_or(0.0005),
            "transfer_fee_rate" => fee_config.transfer_fee_rate = config.config_value.parse().unwrap_or(0.00001),
            "min_commission" => fee_config.min_commission = config.config_value.parse().unwrap_or(5.0),
            _ => {}
        }
    }

    Ok(fee_config)
}

/// 获取费率配置（支持事务）
pub async fn get_fee_config_tx(tx: &mut SqliteConnection) -> Result<FeeConfig> {
    let configs = sqlx::query_as::<_, SystemConfig>(
        "SELECT * FROM system_config WHERE config_key IN ('commission_rate', 'stamp_tax_rate', 'transfer_fee_rate', 'min_commission')"
    )
    .fetch_all(&mut *tx)
    .await?;

    let mut fee_config = FeeConfig::default();

    for config in configs {
        match config.config_key.as_str() {
            "commission_rate" => fee_config.commission_rate = config.config_value.parse().unwrap_or(0.0003),
            "stamp_tax_rate" => fee_config.stamp_tax_rate = config.config_value.parse().unwrap_or(0.0005),
            "transfer_fee_rate" => fee_config.transfer_fee_rate = config.config_value.parse().unwrap_or(0.00001),
            "min_commission" => fee_config.min_commission = config.config_value.parse().unwrap_or(5.0),
            _ => {}
        }
    }

    Ok(fee_config)
}

/// 更新费率配置
pub async fn update_fee_config(pool: &SqlitePool, dto: UpdateFeeConfigDto) -> Result<FeeConfig> {
    let mut tx = pool.begin().await?;
    let now = Local::now().to_rfc3339();

    // 逐个更新配置
    sqlx::query(
        "UPDATE system_config SET config_value = ?, updated_at = ? WHERE config_key = ?"
    )
    .bind(dto.commission_rate.to_string())
    .bind(&now)
    .bind("commission_rate")
    .execute(&mut *tx)
    .await?;

    sqlx::query(
        "UPDATE system_config SET config_value = ?, updated_at = ? WHERE config_key = ?"
    )
    .bind(dto.stamp_tax_rate.to_string())
    .bind(&now)
    .bind("stamp_tax_rate")
    .execute(&mut *tx)
    .await?;

    sqlx::query(
        "UPDATE system_config SET config_value = ?, updated_at = ? WHERE config_key = ?"
    )
    .bind(dto.transfer_fee_rate.to_string())
    .bind(&now)
    .bind("transfer_fee_rate")
    .execute(&mut *tx)
    .await?;

    sqlx::query(
        "UPDATE system_config SET config_value = ?, updated_at = ? WHERE config_key = ?"
    )
    .bind(dto.min_commission.to_string())
    .bind(&now)
    .bind("min_commission")
    .execute(&mut *tx)
    .await?;

    tx.commit().await?;

    get_fee_config(pool).await
}
