use crate::db::models::Position;
use crate::db::get_db_pool;
use crate::services::position_service;
use crate::utils::error::Result;

#[tauri::command]
pub async fn get_positions() -> Result<Vec<Position>> {
    let pool = get_db_pool()?;
    position_service::get_positions(pool).await
}

#[tauri::command]
pub async fn get_position_by_code(stock_code: String) -> Result<Position> {
    let pool = get_db_pool()?;
    position_service::get_position_by_code(pool, &stock_code).await
}

#[tauri::command]
pub async fn update_position_price(stock_code: String, current_price: f64) -> Result<Position> {
    let pool = get_db_pool()?;
    position_service::update_position_price(pool, &stock_code, current_price).await
}
