use crate::db::models::{FeeConfig, UpdateFeeConfigDto};
use crate::db::get_db_pool;
use crate::services::config_service;
use crate::utils::error::Result;

#[tauri::command]
pub async fn get_fee_config() -> Result<FeeConfig> {
    let pool = get_db_pool()?;
    config_service::get_fee_config(pool).await
}

#[tauri::command]
pub async fn update_fee_config(dto: UpdateFeeConfigDto) -> Result<FeeConfig> {
    let pool = get_db_pool()?;
    config_service::update_fee_config(pool, dto).await
}

#[tauri::command]
pub async fn get_bool_config(key: String, default: bool) -> Result<bool> {
    let pool = get_db_pool()?;
    config_service::get_bool_config(pool, &key, default).await
}

#[tauri::command]
pub async fn set_bool_config(key: String, value: bool) -> Result<()> {
    let pool = get_db_pool()?;
    config_service::set_bool_config(pool, &key, value).await
}
