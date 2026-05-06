#!/usr/bin/env python3
"""
临时脚本：重新计算所有完整交易的做T配对和净收益
修复以下问题：
1. 做T净收益扣除所有费用（佣金、印花税、过户费）
2. 正确更新trade_set_operations中的t_pnl字段
"""

import sqlite3
from datetime import datetime


def find_db_path():
    """查找数据库文件"""
    import os
    # 优先使用用户目录下的数据库
    home = os.path.expanduser("~")
    possible_paths = [
        os.path.join(home, ".local", "share", "com.stockdaily.app", "stock_daily.db"),
        os.path.join(home, "Library", "Application Support", "com.stockdaily.app", "stock_daily.db"),
        os.path.join(os.getcwd(), "test_db.db"),
    ]
    for path in possible_paths:
        if os.path.exists(path):
            return path
    raise FileNotFoundError("未找到数据库文件")


def recalculate_set(cursor, set_id):
    """重新计算单个完整交易的做T配对"""
    # 1. 清理旧数据
    cursor.execute("DELETE FROM t_trade_pairs WHERE trade_set_id = ?", (set_id,))
    cursor.execute("DELETE FROM trade_set_operations WHERE trade_set_id = ?", (set_id,))
    cursor.execute("""
        UPDATE trades
        SET trade_category = NULL,
            paired_quantity = 0,
            unpaired_quantity = quantity,
            is_t_trade = 0,
            t_pair_id = NULL
        WHERE trade_set_id = ?
    """, (set_id,))

    # 2. 获取该交易集的所有交易，按日期排序
    cursor.execute("""
        SELECT id, stock_code, trade_type, trade_date, quantity, price,
               amount, commission, stamp_tax, transfer_fee
        FROM trades
        WHERE trade_set_id = ?
        ORDER BY trade_date ASC, id ASC
    """, (set_id,))
    trades = cursor.fetchall()

    columns = ['id', 'stock_code', 'trade_type', 'trade_date', 'quantity', 'price',
               'amount', 'commission', 'stamp_tax', 'transfer_fee']

    unpaired_buys = []  # 存储未配对的买入记录

    for trade in trades:
        trade_dict = dict(zip(columns, trade))
        trade_id = trade_dict['id']
        trade_type = trade_dict['trade_type']
        quantity = trade_dict['quantity']
        price = trade_dict['price']
        commission = trade_dict['commission']
        stamp_tax = trade_dict['stamp_tax']
        transfer_fee = trade_dict['transfer_fee']
        trade_date = trade_dict['trade_date']

        if trade_type == 'BUY':
            # 买入交易
            category = 'INIT' if not unpaired_buys else 'ADD'

            cursor.execute("""
                UPDATE trades
                SET trade_category = ?, unpaired_quantity = quantity
                WHERE id = ?
            """, (category, trade_id))

            # 添加操作记录
            cursor.execute("""
                INSERT INTO trade_set_operations (
                    trade_set_id, original_trade_id, trade_type, trade_category,
                    trade_date, quantity, price, amount,
                    commission, stamp_tax, transfer_fee, created_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """, (
                set_id, trade_id, 'BUY', category, trade_date,
                quantity, price, quantity * price,
                commission, 0.0, transfer_fee,
                datetime.now().isoformat()
            ))

            unpaired_buys.append({
                'id': trade_id,
                'quantity': quantity,
                'price': price,
                'commission': commission,
                'transfer_fee': transfer_fee,
                'trade_date': trade_date,
                'unpaired': quantity,
            })

        else:
            # 卖出交易
            remaining_sell = quantity
            total_paired = 0.0
            total_t_pnl = 0.0
            now = datetime.now().isoformat()

            while remaining_sell > 0.0001 and unpaired_buys:
                last_buy = unpaired_buys.pop()
                available = last_buy['unpaired']
                matched = min(available, remaining_sell)

                if matched < 0.0001:
                    break

                # 按比例计算配对部分的费用
                buy_ratio = matched / last_buy['quantity']
                sell_ratio = matched / quantity

                # 计算扣除费用后的净收益
                gross_pnl = (price - last_buy['price']) * matched
                buy_fee = (last_buy['commission'] + last_buy['transfer_fee']) * buy_ratio
                sell_fee = (commission + stamp_tax + transfer_fee) * sell_ratio
                net_t_pnl = gross_pnl - buy_fee - sell_fee

                # 插入配对记录
                cursor.execute("""
                    INSERT INTO t_trade_pairs (
                        stock_code, t_date, buy_trade_id, sell_trade_id,
                        t_quantity, t_pnl, t_cost, trade_set_id, created_at
                    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
                """, (
                    trade_dict['stock_code'], trade_date,
                    last_buy['id'], trade_id,
                    matched, net_t_pnl,
                    abs((price - last_buy['price']) / last_buy['price']) if last_buy['price'] > 0 else 0.0,
                    set_id, now
                ))
                pair_id = cursor.lastrowid

                total_paired += matched
                total_t_pnl += net_t_pnl

                if abs(matched - available) < 0.0001:
                    # 全部配对：更新为 T_BUY
                    cursor.execute("""
                        UPDATE trades
                        SET trade_category = 'T_BUY',
                            paired_quantity = quantity,
                            unpaired_quantity = 0,
                            is_t_trade = 1,
                            t_pair_id = ?
                        WHERE id = ?
                    """, (pair_id, last_buy['id']))

                    # 更新操作记录
                    cursor.execute("""
                        UPDATE trade_set_operations
                        SET trade_category = 'T_BUY', t_pnl = ?
                        WHERE original_trade_id = ? AND trade_set_id = ?
                    """, (net_t_pnl, last_buy['id'], set_id))
                else:
                    # 部分配对
                    cursor.execute("""
                        UPDATE trades
                        SET paired_quantity = paired_quantity + ?,
                            unpaired_quantity = ?
                        WHERE id = ?
                    """, (matched, available - matched, last_buy['id']))

                    # 原操作记录保留未配对部分
                    cursor.execute("""
                        UPDATE trade_set_operations
                        SET quantity = ?, amount = ?
                        WHERE original_trade_id = ? AND trade_set_id = ?
                    """, (
                        available - matched,
                        (available - matched) * last_buy['price'],
                        last_buy['id'],
                        set_id
                    ))

                    # 为配对部分插入新的 T_BUY 操作记录
                    cursor.execute("""
                        INSERT INTO trade_set_operations (
                            trade_set_id, original_trade_id, trade_type, trade_category,
                            trade_date, quantity, price, amount,
                            commission, stamp_tax, transfer_fee, t_pnl, created_at
                        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                    """, (
                        set_id, last_buy['id'], 'BUY', 'T_BUY',
                        last_buy['trade_date'],
                        matched, last_buy['price'], matched * last_buy['price'],
                        last_buy['commission'] * buy_ratio,
                        0.0,
                        last_buy['transfer_fee'] * buy_ratio,
                        net_t_pnl,
                        now
                    ))

                    # 剩余部分放回unpaired_buys
                    last_buy['unpaired'] = available - matched
                    unpaired_buys.append(last_buy)

                remaining_sell -= matched

            # 确定卖出操作的类别
            total_unpaired = sum(b['unpaired'] for b in unpaired_buys)
            if total_unpaired <= 0.0001 or (not unpaired_buys and remaining_sell <= 0.0001):
                category = 'CLOSE'
            else:
                category = 'T_SELL'

            # 更新卖出交易记录
            cursor.execute("""
                UPDATE trades
                SET trade_category = ?,
                    paired_quantity = ?,
                    unpaired_quantity = ?,
                    is_t_trade = ?
                WHERE id = ?
            """, (
                category,
                total_paired,
                remaining_sell,
                1 if total_paired > 0.0001 else 0,
                trade_id
            ))

            # 为卖出操作添加操作记录
            if total_paired > 0.0001:
                cursor.execute("""
                    INSERT INTO trade_set_operations (
                        trade_set_id, original_trade_id, trade_type, trade_category,
                        trade_date, quantity, price, amount,
                        commission, stamp_tax, transfer_fee, t_pnl, created_at
                    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """, (
                    set_id, trade_id, 'SELL', category, trade_date,
                    total_paired, price, total_paired * price,
                    commission * (total_paired / quantity),
                    stamp_tax * (total_paired / quantity),
                    transfer_fee * (total_paired / quantity),
                    total_t_pnl,
                    now
                ))

    # 更新交易集统计数据
    update_set_stats(cursor, set_id)


def update_set_stats(cursor, set_id):
    """更新交易集的统计数据"""
    # 计算交易数量
    cursor.execute("SELECT COUNT(*) FROM trades WHERE trade_set_id = ?", (set_id,))
    total_trades = cursor.fetchone()[0]

    cursor.execute("SELECT COUNT(*) FROM trades WHERE trade_set_id = ? AND trade_type = 'BUY'", (set_id,))
    buy_count = cursor.fetchone()[0]

    cursor.execute("SELECT COUNT(*) FROM trades WHERE trade_set_id = ? AND trade_type = 'SELL'", (set_id,))
    sell_count = cursor.fetchone()[0]

    # 计算总数量和金额
    cursor.execute("""
        SELECT
            COALESCE(SUM(CASE WHEN trade_type = 'BUY' THEN quantity ELSE 0 END), 0),
            COALESCE(SUM(CASE WHEN trade_type = 'SELL' THEN quantity ELSE 0 END), 0),
            COALESCE(SUM(CASE WHEN trade_type = 'BUY' THEN amount ELSE 0 END), 0),
            COALESCE(SUM(CASE WHEN trade_type = 'SELL' THEN amount ELSE 0 END), 0),
            COALESCE(SUM(commission), 0),
            COALESCE(SUM(stamp_tax), 0),
            COALESCE(SUM(transfer_fee), 0)
        FROM trades
        WHERE trade_set_id = ?
    """, (set_id,))
    row = cursor.fetchone()
    total_buy_qty, total_sell_qty, total_buy_amount, total_sell_amount, total_commission, total_stamp_tax, total_transfer_fee = row

    current_qty = total_buy_qty - total_sell_qty

    # 计算平均成本
    cursor.execute("""
        SELECT unpaired_quantity, price
        FROM trades
        WHERE trade_set_id = ? AND trade_type = 'BUY' AND unpaired_quantity > 0.0001
    """, (set_id,))
    unpaired_buys = cursor.fetchall()

    if unpaired_buys:
        total_unpaired_value = sum(qty * price for qty, price in unpaired_buys)
        total_unpaired_qty = sum(qty for qty, price in unpaired_buys)
        avg_cost = total_unpaired_value / total_unpaired_qty if total_unpaired_qty > 0 else 0.0
    else:
        avg_cost = 0.0

    # 做T相关统计
    cursor.execute("SELECT COALESCE(SUM(t_pnl), 0) FROM t_trade_pairs WHERE trade_set_id = ?", (set_id,))
    total_t_pnl = cursor.fetchone()[0]

    cursor.execute("SELECT COUNT(*) FROM t_trade_pairs WHERE trade_set_id = ?", (set_id,))
    t_count = cursor.fetchone()[0]

    cursor.execute("SELECT COUNT(*) FROM t_trade_pairs WHERE trade_set_id = ? AND t_pnl > 0", (set_id,))
    t_success_count = cursor.fetchone()[0]

    # 净盈亏和收益率
    net_profit = total_sell_amount - total_buy_amount - total_commission - total_stamp_tax - total_transfer_fee
    profit_rate = net_profit / total_buy_amount if total_buy_amount > 0 else 0.0

    now = datetime.now().isoformat()

    cursor.execute("""
        UPDATE trade_sets
        SET current_quantity = ?,
            avg_cost = ?,
            total_buy_quantity = ?,
            total_sell_quantity = ?,
            total_buy_amount = ?,
            total_sell_amount = ?,
            total_commission = ?,
            total_stamp_tax = ?,
            total_transfer_fee = ?,
            net_profit = ?,
            profit_rate = ?,
            total_t_pnl = ?,
            t_count = ?,
            t_success_count = ?,
            buy_count = ?,
            sell_count = ?,
            updated_at = ?
        WHERE id = ?
    """, (
        current_qty, avg_cost,
        total_buy_qty, total_sell_qty,
        total_buy_amount, total_sell_amount,
        total_commission, total_stamp_tax, total_transfer_fee,
        net_profit, profit_rate,
        total_t_pnl, t_count, t_success_count,
        buy_count, sell_count,
        now, set_id
    ))


def main():
    db_path = find_db_path()
    print(f"使用数据库: {db_path}")

    conn = sqlite3.connect(db_path)
    cursor = conn.cursor()

    try:
        # 获取所有交易集
        cursor.execute("SELECT id FROM trade_sets ORDER BY id")
        set_ids = [row[0] for row in cursor.fetchall()]

        print(f"找到 {len(set_ids)} 个完整交易")

        for idx, set_id in enumerate(set_ids, 1):
            print(f"正在处理交易集 {idx}/{len(set_ids)}: ID={set_id}")
            recalculate_set(cursor, set_id)

        conn.commit()
        print("\n✅ 所有交易集重新计算完成！")

    except Exception as e:
        conn.rollback()
        print(f"\n❌ 错误: {e}")
        raise
    finally:
        conn.close()


if __name__ == '__main__':
    main()
