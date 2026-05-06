#!/usr/bin/env python3
"""
迁移脚本：为历史交易数据初始化交易周期
识别每个股票的完整交易周期（建仓 -> 平仓），并创建closed_trades记录
"""

import sqlite3
import os
from pathlib import Path
from datetime import datetime

def get_db_path():
    """获取数据库路径"""
    # 尝试用户数据目录
    app_data_dir = Path.home() / ".local" / "share" / "com.stockdaily.app"
    if app_data_dir.exists():
        db_path = app_data_dir / "stock_daily.db"
        if db_path.exists():
            return str(db_path)

    # 尝试项目目录
    project_db = Path(__file__).parent / "test_db.db"
    if project_db.exists():
        return str(project_db)

    raise FileNotFoundError("数据库文件未找到")

def init_trade_cycles():
    """初始化交易周期"""
    db_path = get_db_path()
    print(f"使用数据库: {db_path}")

    conn = sqlite3.connect(db_path)
    cursor = conn.cursor()

    try:
        # 检查是否已经有trade_cycles表
        cursor.execute("SELECT name FROM sqlite_master WHERE type='table' AND name='trade_cycles'")
        if not cursor.fetchone():
            print("trade_cycles表不存在，请先运行数据库迁移")
            return

        # 检查是否有交易记录
        cursor.execute("SELECT COUNT(*) FROM trades")
        count = cursor.fetchone()[0]
        print(f"找到 {count} 条交易记录")

        # 按股票分组
        cursor.execute("""
            SELECT DISTINCT stock_code, stock_name
            FROM trades
            ORDER BY stock_code
        """)
        stocks = cursor.fetchall()
        print(f"找到 {len(stocks)} 只股票")

        total_closed = 0
        total_open = 0

        for stock_code, stock_name in stocks:
            print(f"\n处理股票: {stock_name} ({stock_code})")

            # 获取该股票的所有交易，按日期排序
            cursor.execute("""
                SELECT id, trade_type, trade_date, quantity, price, amount
                FROM trades
                WHERE stock_code = ?
                ORDER BY trade_date ASC, id ASC
            """, (stock_code,))

            trades = cursor.fetchall()

            if not trades:
                continue

            # 识别交易周期
            cycles = identify_cycles(trades)
            print(f"  识别到 {len(cycles)} 个交易周期")

            # 处理每个周期
            for cycle in cycles:
                if cycle['is_closed']:
                    create_closed_trade(cursor, stock_code, stock_name, cycle)
                    total_closed += 1
                else:
                    create_open_cycle(cursor, stock_code, stock_name, cycle)
                    total_open += 1

        conn.commit()
        print(f"\n迁移完成:")
        print(f"  - 已平仓周期: {total_closed}")
        print(f"  - 进行中周期: {total_open}")

    except Exception as e:
        conn.rollback()
        print(f"错误: {e}")
        raise
    finally:
        conn.close()

def identify_cycles(trades):
    """识别交易周期"""
    cycles = []
    current_cycle = {
        'trades': [],
        'total_buy': 0,
        'total_sell': 0,
        'current_qty': 0,
        'start_date': None,
        'end_date': None,
        'is_closed': False
    }

    for trade in trades:
        trade_id, trade_type, trade_date, quantity, price, amount = trade

        if current_cycle['current_qty'] == 0 and trade_type == 'BUY':
            # 新周期开始
            current_cycle['start_date'] = trade_date

        if trade_type == 'BUY':
            current_cycle['current_qty'] += quantity
            current_cycle['total_buy'] += quantity
        else:  # SELL
            current_cycle['current_qty'] -= quantity
            current_cycle['total_sell'] += quantity

        current_cycle['trades'].append(trade)

        # 检查是否平仓
        if current_cycle['current_qty'] <= 0 and current_cycle['total_buy'] > 0:
            current_cycle['end_date'] = trade_date
            current_cycle['is_closed'] = True
            cycles.append(current_cycle.copy())

            # 重置
            current_cycle = {
                'trades': [],
                'total_buy': 0,
                'total_sell': 0,
                'current_qty': 0,
                'start_date': None,
                'end_date': None,
                'is_closed': False
            }

    # 处理未完成的周期
    if len(current_cycle['trades']) > 0:
        cycles.append(current_cycle)

    return cycles

def create_closed_trade(cursor, stock_code, stock_name, cycle):
    """创建已平仓交易历史"""
    trades = cycle['trades']

    # 计算统计数据
    total_buy_amount = sum(t[5] for t in trades if t[1] == 'BUY')
    total_sell_amount = sum(t[5] for t in trades if t[1] == 'SELL')

    # 计算手续费和印花税
    total_commission = 0
    total_stamp_tax = 0

    # 获取原始交易的费用
    trade_ids = [t[0] for t in trades]
    placeholders = ','.join('?' * len(trade_ids))
    cursor.execute(f"""
        SELECT SUM(commission), SUM(stamp_tax)
        FROM trades WHERE id IN ({placeholders})
    """, trade_ids)
    fees = cursor.fetchone()
    if fees:
        total_commission = fees[0] or 0
        total_stamp_tax = fees[1] or 0

    # 持仓天数
    from datetime import datetime
    start_date = datetime.strptime(cycle['start_date'], '%Y-%m-%d')
    end_date = datetime.strptime(cycle['end_date'], '%Y-%m-%d')
    hold_days = (end_date - start_date).days

    net_profit = total_sell_amount - total_buy_amount - total_commission - total_stamp_tax
    profit_rate = net_profit / total_buy_amount if total_buy_amount > 0 else 0

    buy_count = sum(1 for t in trades if t[1] == 'BUY')
    sell_count = sum(1 for t in trades if t[1] == 'SELL')

    # 插入closed_trades
    cursor.execute("""
        INSERT INTO closed_trades (
            stock_code, stock_name, start_date, end_date, hold_days,
            total_buy_quantity, total_sell_quantity,
            total_buy_amount, total_sell_amount,
            total_commission, total_stamp_tax,
            net_profit, profit_rate,
            total_t_pnl, t_count, t_success_count,
            buy_count, sell_count, closed_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, 0, ?, ?, ?)
    """, (
        stock_code, stock_name, cycle['start_date'], cycle['end_date'], hold_days,
        cycle['total_buy'], cycle['total_sell'],
        total_buy_amount, total_sell_amount,
        total_commission, total_stamp_tax,
        net_profit, profit_rate,
        buy_count, sell_count, datetime.now().isoformat()
    ))

    closed_trade_id = cursor.lastrowid

    # 更新trades表的closed_trade_id
    for trade_id in trade_ids:
        cursor.execute(
            "UPDATE trades SET closed_trade_id = ? WHERE id = ?",
            (closed_trade_id, trade_id)
        )

    # 插入closed_trade_details
    for trade in trades:
        trade_id, trade_type, trade_date, quantity, price, amount = trade
        category = 'INIT' if trade_type == 'BUY' else 'CLOSE'
        cursor.execute("""
            INSERT INTO closed_trade_details (
                closed_trade_id, original_trade_id,
                trade_type, trade_category,
                trade_date, quantity, price, amount, created_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
        """, (
            closed_trade_id, trade_id, trade_type, category,
            trade_date, quantity, price, amount, datetime.now().isoformat()
        ))

    print(f"    已平仓: {cycle['start_date']} ~ {cycle['end_date']}, "
          f"{buy_count}买/{sell_count}卖, 盈亏: {net_profit:.2f}, 收益率: {profit_rate*100:.2f}%")

def create_open_cycle(cursor, stock_code, stock_name, cycle):
    """创建进行中交易周期"""
    trades = cycle['trades']
    start_date = cycle['start_date']

    total_buy_amount = sum(t[5] for t in trades if t[1] == 'BUY')

    # 计算平均成本
    total_qty = cycle['current_qty']
    avg_cost = total_buy_amount / total_qty if total_qty > 0 else 0

    # 插入trade_cycles
    cursor.execute("""
        INSERT INTO trade_cycles (
            stock_code, stock_name, start_date,
            current_quantity, avg_cost, total_investment,
            total_realized_pnl, total_t_pnl, t_count,
            created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, 0, 0, 0, ?, ?)
    """, (
        stock_code, stock_name, start_date,
        total_qty, avg_cost, total_buy_amount,
        datetime.now().isoformat(), datetime.now().isoformat()
    ))

    cycle_id = cursor.lastrowid

    # 更新trades表的trade_cycle_id
    trade_ids = [t[0] for t in trades]
    for trade_id in trade_ids:
        cursor.execute(
            "UPDATE trades SET trade_cycle_id = ? WHERE id = ?",
            (cycle_id, trade_id)
        )

    buy_count = sum(1 for t in trades if t[1] == 'BUY')
    sell_count = sum(1 for t in trades if t[1] == 'SELL')
    print(f"    进行中: 从{start_date}开始, 当前持仓{total_qty}, "
          f"{buy_count}买/{sell_count}卖")

if __name__ == '__main__':
    print("=" * 50)
    print("股票交易周期迁移脚本")
    print("=" * 50)
    init_trade_cycles()
    print("\n迁移完成！")
