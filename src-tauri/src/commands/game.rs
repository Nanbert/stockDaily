//! 游戏化系统 Tauri 命令

use crate::db::models::{Badge, TRegret, TreeState};
use crate::db::get_db_pool;
use crate::services::game_service;
use crate::utils::error::Result;
use serde::{Deserialize, Serialize};
use specta::Type;

/// 获取持仓的投资树状态
#[tauri::command]
pub async fn get_position_tree_state(position_id: i64) -> Result<TreeState> {
    let pool = get_db_pool()?;
    game_service::get_position_tree_state(pool, position_id).await
}

/// 更新持仓的 game_state 字段
#[tauri::command]
pub async fn update_position_game_state(position_id: i64, game_state: String) -> Result<()> {
    let pool = get_db_pool()?;
    game_service::update_position_game_state(pool, position_id, &game_state).await
}

/// 获取所有徽章
#[tauri::command]
pub async fn get_all_badges() -> Result<Vec<Badge>> {
    let pool = get_db_pool()?;
    let badges = game_service::get_all_badges(pool).await?;
    Ok(badges)
}

/// 解锁徽章
#[tauri::command]
pub async fn unlock_badge(badge_key: String) -> Result<()> {
    let pool = get_db_pool()?;
    game_service::unlock_badge(pool, &badge_key).await?;
    Ok(())
}

/// 创建后悔记录
#[derive(Debug, Deserialize, Type)]
pub struct CreateRegretDto {
    pub stock_code: String,
    pub stock_name: String,
    pub position_id: Option<i64>,
    pub peak_profit: f64,
    pub peak_profit_rate: f64,
    pub final_profit: f64,
    pub regret_amount: f64,
    pub peak_time: String,
    pub sell_time: String,
}

#[tauri::command]
pub async fn create_t_regret(dto: CreateRegretDto) -> Result<i64> {
    let pool = get_db_pool()?;
    let id = game_service::create_regret(
        pool,
        &dto.stock_code,
        &dto.stock_name,
        dto.position_id,
        dto.peak_profit,
        dto.peak_profit_rate,
        dto.final_profit,
        dto.regret_amount,
        &dto.peak_time,
        &dto.sell_time,
    )
    .await?;

    Ok(id)
}

/// 获取某股票的历史后悔次数
#[tauri::command]
pub async fn get_regret_count(stock_code: String) -> Result<i64> {
    let pool = get_db_pool()?;
    let count = game_service::get_regret_count_for_stock(pool, &stock_code).await?;
    Ok(count)
}

/// 获取所有后悔记录
#[tauri::command]
pub async fn get_all_regrets() -> Result<Vec<TRegret>> {
    let pool = get_db_pool()?;
    let regrets = game_service::get_all_regrets(pool).await?;
    Ok(regrets)
}

/// 检查是否需要触发 T 仔提醒
#[derive(Debug, Serialize, Type)]
pub struct TReminderResult {
    pub level: i32,
    pub message: String,
}

#[tauri::command]
pub async fn check_t_reminder(
    stock_code: String,
    current_profit: f64,
    current_profit_rate: f64,
    peak_profit: f64,
    hold_minutes: i64,
) -> Result<TReminderResult> {
    let pool = get_db_pool()?;
    let regret_count = game_service::get_regret_count_for_stock(pool, &stock_code)
        .await
        .unwrap_or(0);

    let (level, message) = game_service::check_t_reminder(
        current_profit,
        current_profit_rate,
        peak_profit,
        hold_minutes,
        regret_count,
    );

    Ok(TReminderResult { level, message })
}

/// 重新计算所有徽章进度
#[tauri::command]
pub async fn recalculate_all_badges_progress() -> Result<()> {
    let pool = get_db_pool()?;
    game_service::recalculate_all_badges_progress(pool).await?;
    Ok(())
}

/// 获取已解锁但还未庆祝的徽章
#[tauri::command]
pub async fn get_newly_unlocked_badges() -> Result<Vec<Badge>> {
    let pool = get_db_pool()?;
    game_service::get_newly_unlocked_badges(pool).await
}

/// 标记徽章为已庆祝
#[tauri::command]
pub async fn mark_badges_celebrated(ids: Vec<i64>) -> Result<()> {
    let pool = get_db_pool()?;
    game_service::mark_badges_celebrated(pool, &ids).await
}
