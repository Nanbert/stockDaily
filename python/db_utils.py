#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
数据库操作封装
与 Tauri 应用共用 SQLite 数据库
"""
import sqlite3
import json
import logging
from datetime import datetime, date
from typing import List, Dict, Any, Optional

from config import DB_PATH, BACKUP_DB_PATH

logger = logging.getLogger(__name__)


class StockDB:
    """股票数据库操作类"""

    def __init__(self, db_path: str = None):
        self.db_path = db_path or self._get_db_path()
        self.conn = None

    def _get_db_path(self) -> str:
        """获取数据库路径，优先使用正式库，否则用测试库"""
        import os
        if os.path.exists(os.path.dirname(DB_PATH)):
            return DB_PATH
        logger.warning(f"正式数据库目录不存在，使用测试库: {BACKUP_DB_PATH}")
        return BACKUP_DB_PATH

    def connect(self) -> sqlite3.Connection:
        """连接数据库"""
        if self.conn is None:
            self.conn = sqlite3.connect(self.db_path)
            self.conn.row_factory = sqlite3.Row
        return self.conn

    def close(self):
        """关闭数据库连接"""
        if self.conn:
            self.conn.close()
            self.conn = None

    def __enter__(self):
        self.connect()
        return self

    def __exit__(self, exc_type, exc_val, exc_tb):
        self.close()

    def get_positions(self) -> List[Dict[str, Any]]:
        """获取所有持仓股票"""
        cursor = self.connect().cursor()
        cursor.execute("SELECT * FROM positions ORDER BY stock_code")
        rows = cursor.fetchall()
        return [dict(row) for row in rows]

    def update_position_price(self, stock_code: str, current_price: float) -> bool:
        """更新持仓股票的现价"""
        try:
            now = datetime.now().strftime("%Y-%m-%d %H:%M:%S")
            cursor = self.connect().cursor()
            cursor.execute("""
                UPDATE positions
                SET current_price = ?, updated_at = ?
                WHERE stock_code = ?
            """, (current_price, now, stock_code))
            self.conn.commit()
            return cursor.rowcount > 0
        except Exception as e:
            logger.error(f"更新价格失败 {stock_code}: {e}")
            return False

    def insert_signal(
        self,
        stock_code: str,
        signal_date: str,
        signal_category: str,
        signal_type: str,
        signal_name: str,
        importance: int,
        risk_score: float,
        description: str = "",
        old_value: str = None,
        new_value: str = None,
        is_auto_detected: bool = True,
    ) -> int:
        """插入信号记录

        Args:
            signal_category: TECH / NEWS / FUNDAMENTAL / MACRO
            signal_type: POSITIVE / NEGATIVE / NEUTRAL
            importance: 1-5
            risk_score: 负数=利好（降低风险），正数=利空（增加风险）
        """
        try:
            now = datetime.now().strftime("%Y-%m-%d %H:%M:%S")
            cursor = self.connect().cursor()
            cursor.execute("""
                INSERT INTO stock_signals (
                    stock_code, signal_date, signal_category, signal_type,
                    signal_name, importance, old_value, new_value,
                    description, risk_score, is_auto_detected, created_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """, (
                stock_code, signal_date, signal_category, signal_type,
                signal_name, importance, old_value, new_value,
                description, risk_score, 1 if is_auto_detected else 0, now
            ))
            self.conn.commit()
            return cursor.lastrowid
        except Exception as e:
            logger.error(f"插入信号失败 {stock_code} {signal_name}: {e}")
            return 0

    def get_signals(self, stock_code: str = None, days: int = 30) -> List[Dict[str, Any]]:
        """获取近期信号"""
        cursor = self.connect().cursor()
        if stock_code:
            cursor.execute("""
                SELECT * FROM stock_signals
                WHERE stock_code = ?
                ORDER BY signal_date DESC LIMIT ?
            """, (stock_code, days))
        else:
            cursor.execute("""
                SELECT * FROM stock_signals
                ORDER BY signal_date DESC LIMIT ?
            """, (days,))
        rows = cursor.fetchall()
        return [dict(row) for row in rows]

    def calculate_risk_score(self, stock_code: str) -> Dict[str, Any]:
        """计算单只股票的累计风险评分（带时间衰减）"""
        cursor = self.connect().cursor()
        cursor.execute("""
            SELECT risk_score, signal_type, signal_date
            FROM stock_signals
            WHERE stock_code = ?
            ORDER BY signal_date DESC
            LIMIT 30
        """, (stock_code,))
        rows = cursor.fetchall()

        import math
        cumulative_risk = 0.0
        positive_count = 0
        negative_count = 0

        today = date.today()
        for row in rows:
            risk_score, signal_type, signal_date = row

            # 计算时间衰减: e^(-days / 30)
            try:
                signal_dt = datetime.strptime(signal_date, "%Y-%m-%d").date()
                days_ago = (today - signal_dt).days
                decay = math.exp(-days_ago / 30.0)
            except:
                decay = 1.0

            cumulative_risk += risk_score * decay

            if signal_type == "POSITIVE":
                positive_count += 1
            elif signal_type == "NEGATIVE":
                negative_count += 1

        # 确定风险等级
        if cumulative_risk < 10:
            risk_level = "LOW"
        elif cumulative_risk < 25:
            risk_level = "MEDIUM"
        elif cumulative_risk < 50:
            risk_level = "HIGH"
        else:
            risk_level = "CRITICAL"

        return {
            "stock_code": stock_code,
            "cumulative_risk": round(cumulative_risk, 2),
            "risk_level": risk_level,
            "positive_count": positive_count,
            "negative_count": negative_count,
        }

    def upsert_risk_alert(self, stock_code: str) -> bool:
        """更新或插入风险告警记录"""
        risk_data = self.calculate_risk_score(stock_code)
        today = date.today().strftime("%Y-%m-%d")
        now = datetime.now().strftime("%Y-%m-%d %H:%M:%S")

        try:
            cursor = self.connect().cursor()

            # 检查是否已存在今日记录
            cursor.execute("""
                SELECT id FROM risk_alerts
                WHERE stock_code = ? AND alert_date = ?
            """, (stock_code, today))
            existing = cursor.fetchone()

            if existing:
                cursor.execute("""
                    UPDATE risk_alerts
                    SET cumulative_risk = ?, risk_level = ?,
                        positive_count = ?, negative_count = ?,
                        alert_message = ?
                    WHERE id = ?
                """, (
                    risk_data["cumulative_risk"], risk_data["risk_level"],
                    risk_data["positive_count"], risk_data["negative_count"],
                    f"自动更新于 {now}", existing[0]
                ))
            else:
                cursor.execute("""
                    INSERT INTO risk_alerts (
                        stock_code, alert_date, cumulative_risk, risk_level,
                        positive_count, negative_count, alert_message,
                        is_acknowledged, created_at
                    ) VALUES (?, ?, ?, ?, ?, ?, ?, 0, ?)
                """, (
                    stock_code, today,
                    risk_data["cumulative_risk"], risk_data["risk_level"],
                    risk_data["positive_count"], risk_data["negative_count"],
                    f"自动生成于 {now}", now
                ))

            self.conn.commit()
            return True
        except Exception as e:
            logger.error(f"更新风险告警失败 {stock_code}: {e}")
            return False

    def batch_update_prices(self, price_map: Dict[str, float]) -> Dict[str, int]:
        """批量更新股票价格"""
        success = 0
        failed = 0
        for code, price in price_map.items():
            if self.update_position_price(code, price):
                success += 1
            else:
                failed += 1
        return {"success": success, "failed": failed}
