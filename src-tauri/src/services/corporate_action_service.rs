use crate::db::get_db_pool;
use crate::db::models::{CorporateAction, CorporateActionType, CreateCorporateActionDto, TradeSet, TradeStatus};
use crate::utils::error::{AppError, Result};
use chrono::Local;

pub struct CorporateActionService;

impl CorporateActionService {
    /// 添加公司行为并重算持仓成本（事务）
    pub async fn add_action_and_adjust_position(dto: CreateCorporateActionDto) -> Result<CorporateAction> {
        dto.validate()?;
        let ratio_number = dto.parse_ratio()?;

        let pool = get_db_pool()?;

        // 验证 trade_set 存在且未平仓
        let trade_set = sqlx::query_as::<_, TradeSet>(
            "SELECT * FROM trade_sets WHERE id = ?"
        )
        .bind(dto.trade_set_id)
        .fetch_one(pool)
        .await
        .map_err(|_| AppError::NotFound(format!("交易集 {} 不存在", dto.trade_set_id)))?;

        if trade_set.status != TradeStatus::Open {
            return Err(AppError::Validation("已平仓的持仓不允许录入公司行为".to_string()));
        }

        let mut tx = pool.begin().await?;

        // 插入公司行为记录
        let now = Local::now().to_rfc3339();
        let action_id = sqlx::query(
            r#"
            INSERT INTO corporate_actions (trade_set_id, action_date, action_type, ratio_text, ratio_number, note, created_at)
            VALUES (?, ?, ?, ?, ?, ?, ?)
            "#
        )
        .bind(dto.trade_set_id)
        .bind(&dto.action_date)
        .bind(&dto.action_type)
        .bind(&dto.ratio_text)
        .bind(ratio_number)
        .bind(&dto.note)
        .bind(&now)
        .execute(&mut *tx)
        .await?
        .last_insert_rowid();

        // 根据类型调整 avg_cost 和 current_quantity
        match dto.action_type {
            CorporateActionType::Bonus | CorporateActionType::Conversion => {
                let new_quantity = trade_set.current_quantity * (1.0 + ratio_number);
                let new_avg_cost = if new_quantity > 0.0 {
                    (trade_set.avg_cost * trade_set.current_quantity) / new_quantity
                } else {
                    trade_set.avg_cost
                };

                sqlx::query(
                    "UPDATE trade_sets SET current_quantity = ?, avg_cost = ?, updated_at = ? WHERE id = ?"
                )
                .bind(new_quantity)
                .bind(new_avg_cost)
                .bind(&now)
                .bind(dto.trade_set_id)
                .execute(&mut *tx)
                .await?;
            }
            CorporateActionType::Dividend => {
                let new_avg_cost = trade_set.avg_cost - ratio_number;

                sqlx::query(
                    "UPDATE trade_sets SET avg_cost = ?, updated_at = ? WHERE id = ?"
                )
                .bind(new_avg_cost)
                .bind(&now)
                .bind(dto.trade_set_id)
                .execute(&mut *tx)
                .await?;
            }
        }

        tx.commit().await?;

        let action = sqlx::query_as::<_, CorporateAction>(
            "SELECT * FROM corporate_actions WHERE id = ?"
        )
        .bind(action_id)
        .fetch_one(pool)
        .await?;

        Ok(action)
    }

    /// 删除公司行为并反向回退持仓成本（事务）
    pub async fn delete_action_and_revert(action_id: i64) -> Result<()> {
        let pool = get_db_pool()?;

        let action = sqlx::query_as::<_, CorporateAction>(
            "SELECT * FROM corporate_actions WHERE id = ?"
        )
        .bind(action_id)
        .fetch_one(pool)
        .await
        .map_err(|_| AppError::NotFound(format!("公司行为 {} 不存在", action_id)))?;

        let mut tx = pool.begin().await?;

        match action.action_type {
            CorporateActionType::Bonus | CorporateActionType::Conversion => {
                let trade_set = sqlx::query_as::<_, TradeSet>(
                    "SELECT * FROM trade_sets WHERE id = ?"
                )
                .bind(action.trade_set_id)
                .fetch_one(&mut *tx)
                .await?;

                let reverted_quantity = trade_set.current_quantity / (1.0 + action.ratio_number);
                let reverted_avg_cost = if reverted_quantity > 0.0 {
                    trade_set.avg_cost * trade_set.current_quantity / reverted_quantity
                } else {
                    trade_set.avg_cost
                };

                let now = Local::now().to_rfc3339();
                sqlx::query(
                    "UPDATE trade_sets SET current_quantity = ?, avg_cost = ?, updated_at = ? WHERE id = ?"
                )
                .bind(reverted_quantity)
                .bind(reverted_avg_cost)
                .bind(&now)
                .bind(action.trade_set_id)
                .execute(&mut *tx)
                .await?;
            }
            CorporateActionType::Dividend => {
                let trade_set = sqlx::query_as::<_, TradeSet>(
                    "SELECT * FROM trade_sets WHERE id = ?"
                )
                .bind(action.trade_set_id)
                .fetch_one(&mut *tx)
                .await?;

                let now = Local::now().to_rfc3339();
                sqlx::query(
                    "UPDATE trade_sets SET avg_cost = ?, updated_at = ? WHERE id = ?"
                )
                .bind(trade_set.avg_cost + action.ratio_number)
                .bind(&now)
                .bind(action.trade_set_id)
                .execute(&mut *tx)
                .await?;
            }
        }

        sqlx::query("DELETE FROM corporate_actions WHERE id = ?")
            .bind(action_id)
            .execute(&mut *tx)
            .await?;

        tx.commit().await?;

        Ok(())
    }

    /// 获取某交易集的所有公司行为记录
    pub async fn get_actions_by_trade_set(trade_set_id: i64) -> Result<Vec<CorporateAction>> {
        let pool = get_db_pool()?;

        let actions = sqlx::query_as::<_, CorporateAction>(
            "SELECT * FROM corporate_actions WHERE trade_set_id = ? ORDER BY action_date ASC"
        )
        .bind(trade_set_id)
        .fetch_all(pool)
        .await?;

        Ok(actions)
    }
}