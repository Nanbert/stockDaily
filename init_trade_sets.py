#!/usr/bin/env python3
"""
为现有交易数据初始化完整交易（TradeSet）
将历史交易按股票分组，自动识别交易周期
"""
import sqlite3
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


def init_trade_sets():
    """初始化完整交易"""
    db_path = get_db_path()
    print(f"使用数据库: {db_path}")

    conn = sqlite3.connect(db_path)
    cursor = conn.cursor()

    try:
        # 1. 检查trade_sets表是否存在
        cursor.execute("SELECT name FROM sqlite_master WHERE type='table' AND name='trade_sets'")
        if not cursor.fetchone():
            print("创建trade_sets表...")
            cursor.execute("""
                CREATE TABLE trade_sets (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    stock_code TEXT NOT NULL,
                    stock_name TEXT NOT NULL,
                    start_date TEXT NOT NULL,
                    end_date TEXT,
                    status TEXT NOT NULL DEFAULT 'OPEN',
                    current_quantity REAL NOT NULL DEFAULT 0,
                    avg_cost REAL NOT NULL DEFAULT 0,
                    total_buy_quantity REAL NOT NULL DEFAULT 0,
                    total_sell_quantity REAL NOT NULL DEFAULT 0,
                    total_buy_amount REAL NOT NULL DEFAULT 0,
                    total_sell_amount REAL NOT NULL DEFAULT 0,
                    total_commission REAL NOT NULL DEFAULT 0,
                    total_stamp_tax REAL NOT NULL DEFAULT 0,
                    net_profit REAL NOT NULL DEFAULT 0,
                    profit_rate REAL NOT NULL DEFAULT 0,
                    total_t_pnl REAL NOT NULL DEFAULT 0,
                    t_count INTEGER NOT NULL DEFAULT 0,
                    t_success_count INTEGER NOT NULL DEFAULT 0,
                    buy_count INTEGER NOT NULL DEFAULT 0,
                    sell_count INTEGER NOT NULL DEFAULT 0,
                    hold_days INTEGER NOT NULL DEFAULT 0,
                    notes TEXT,
                    created_at TEXT DEFAULT CURRENT_TIMESTAMP,
                    updated_at TEXT DEFAULT CURRENT_TIMESTAMP,
                    closed_at TEXT
                )
            """)

        # 2. 检查trade_set_operations表
        cursor.execute("SELECT name FROM sqlite_master WHERE type='table' AND name='trade_set_operations'")
        if not cursor.fetchone():
            print("创建trade_set_operations表...")
            cursor.execute("""
                CREATE TABLE trade_set_operations (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    trade_set_id INTEGER NOT NULL,
                    original_trade_id INTEGER NOT NULL,
                    trade_type TEXT NOT NULL CHECK(trade_type IN ('BUY', 'SELL')),
                    trade_category TEXT NOT NULL CHECK(trade_category IN ('INIT', 'ADD', 'REDUCE', 'T_BUY', 'T_SELL', 'CLOSE')),
                    trade_date TEXT NOT NULL,
                    quantity REAL NOT NULL,
                    price REAL NOT NULL,
                    amount REAL NOT NULL,
                    t_pnl REAL,
                    t_pair_id INTEGER,
                    created_at TEXT DEFAULT CURRENT_TIMESTAMP
                )
            """)

        # 3. 清空旧数据（重新初始化）
        print("清空旧的完整交易数据...")
        cursor.execute("DELETE FROM trade_set_operations")
        cursor.execute("DELETE FROM trade_sets")
        cursor.execute("UPDATE trades SET trade_set_id = NULL, trade_category = NULL")

        # 4. 获取所有股票的交易记录
        cursor.execute("""
            SELECT DISTINCT stock_code, stock_name FROM trades ORDER BY stock_code
        """)
        stocks = cursor.fetchall()
        print(f"找到 {len(stocks)} 只股票的交易记录")

        total_processed = 0

        for stock_code, stock_name in stocks:
            print(f"\n处理: {stock_name} ({stock_code})")

            # 获取该股票的所有交易，按时间排序
            cursor.execute("""
                SELECT id, trade_type, trade_date, quantity, price, amount, commission, stamp_tax, transfer_fee
                FROM trades WHERE stock_code = ?
                ORDER BY trade_date ASC, id ASC
            """, (stock_code,))
            trades = cursor.fetchall()

            if not trades:
                continue

            # 识别交易周期
            cycles = identify_trade_cycles(trades)
            print(f"  识别到 {len(cycles)} 个交易周期")

            for cycle in cycles:
                set_id = create_trade_set(
                    cursor, stock_code, stock_name, cycle['trades'],
                    cycle['is_closed'], cycle['start_date'], cycle['end_date']
                )
                # 更新交易的trade_set_id
                for trade in cycle['trades']:
                    cursor.execute(
                        "UPDATE trades SET trade_set_id = ? WHERE id = ?",
                        (set_id, trade[0])
                    )
                total_processed += 1

        conn.commit()
        print(f"\n初始化完成! 共创建 {total_processed} 个完整交易")

    except Exception as e:
        conn.rollback()
        raise e
    finally:
        conn.close()


def identify_trade_cycles(trades):
    """识别交易周期"""
    cycles = []
    current_cycle = {
        'trades': [],
        'quantity': 0,
        'start_date': None,
        'end_date': None,
        'is_closed': False
    }

    for trade in trades:
        trade_id, trade_type, trade_date, quantity, price, amount, commission, stamp_tax, transfer_fee = trade

        if current_cycle['quantity'] == 0 and trade_type == 'BUY':
            # 新周期开始
            current_cycle['start_date'] = trade_date

        if trade_type == 'BUY':
            current_cycle['quantity'] += quantity
        else:
            current_cycle['quantity'] -= quantity

        current_cycle['trades'].append(trade)

        # 检查是否平仓
        if current_cycle['quantity'] <= 0 and len(current_cycle['trades']) > 0:
            current_cycle['end_date'] = trade_date
            current_cycle['is_closed'] = True
            cycles.append(current_cycle.copy())

            # 重置
            current_cycle = {
                'trades': [],
                'quantity': 0,
                'start_date': None,
                'end_date': None,
                'is_closed': False
            }

    # 处理未完成的周期
    if len(current_cycle['trades']) > 0:
        cycles.append(current_cycle)

    return cycles


def calculate_fees(trade_type, amount):
    """按费率自动计算费用"""
    commission = amount * 0.0003    # 佣金 0.03%
    transfer_fee = amount * 0.00001  # 过户费 0.001%
    stamp_tax = amount * 0.0005 if trade_type == 'SELL' else 0.0  # 印花税 0.05%，仅卖出
    return commission, stamp_tax, transfer_fee

def create_trade_set(cursor, stock_code, stock_name, trades, is_closed, start_date, end_date):
    """创建完整交易记录（包含LIFO做T配对算法）"""
    now = datetime.now().isoformat()

    # 先更新原始交易数据的费用（如果为0则自动计算）
    for trade in trades:
        trade_id, trade_type, trade_date, quantity, price, amount, commission, stamp_tax, transfer_fee = trade
        if commission == 0 and stamp_tax == 0 and transfer_fee == 0:
            new_commission, new_stamp_tax, new_transfer_fee = calculate_fees(trade_type, amount)
            cursor.execute(
                "UPDATE trades SET commission = ?, stamp_tax = ?, transfer_fee = ? WHERE id = ?",
                (new_commission, new_stamp_tax, new_transfer_fee, trade_id)
            )

    # 重新读取带有正确费用的交易数据
    cursor.execute("SELECT id, trade_type, trade_date, quantity, price, amount, commission, stamp_tax, transfer_fee FROM trades WHERE id IN ({})".format(
        ','.join(['?' for _ in trades])), [t[0] for t in trades])
    trades = cursor.fetchall()

    buy_trades = [t for t in trades if t[1] == 'BUY']
    sell_trades = [t for t in trades if t[1] == 'SELL']

    total_buy_qty = sum(t[3] for t in buy_trades)
    total_sell_qty = sum(t[3] for t in sell_trades)
    total_buy_amount = sum(t[5] for t in buy_trades)
    total_sell_amount = sum(t[5] for t in sell_trades)
    total_commission = sum(t[6] for t in trades)
    total_stamp_tax = sum(t[7] for t in trades)
    total_transfer_fee = sum(t[8] for t in trades)

    net_profit = total_sell_amount - total_buy_amount - total_commission - total_stamp_tax - total_transfer_fee
    profit_rate = net_profit / total_buy_amount if total_buy_amount > 0 else 0

    current_qty = total_buy_qty - total_sell_qty

    # 计算平均成本：只计算底仓部分（INIT + ADD）
    hold_days = 0
    if is_closed and start_date and end_date:
        start = datetime.strptime(start_date, '%Y-%m-%d')
        end = datetime.strptime(end_date, '%Y-%m-%d')
        hold_days = (end - start).days

    cursor.execute("""
        INSERT INTO trade_sets (
            stock_code, stock_name, start_date, end_date, status,
            current_quantity, avg_cost,
            total_buy_quantity, total_sell_quantity,
            total_buy_amount, total_sell_amount,
            total_commission, total_stamp_tax,
            net_profit, profit_rate,
            buy_count, sell_count, hold_days,
            created_at, updated_at, closed_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    """, (
        stock_code, stock_name, start_date, end_date if is_closed else None,
        'CLOSED' if is_closed else 'OPEN',
        current_qty, 0,  # avg_cost稍后更新
        total_buy_qty, total_sell_qty,
        total_buy_amount, total_sell_amount,
        total_commission, total_stamp_tax,
        net_profit, profit_rate,
        len(buy_trades), len(sell_trades), hold_days,
        now, now, end_date if is_closed else None
    ))

    set_id = cursor.lastrowid

    # ==================== LIFO配对算法 ====================
    unpaired_buys = []  # 未配对的买入池
    buy_op_map = {}     # 买入操作引用
    t_count = 0
    t_success_count = 0
    total_t_pnl = 0.0
    operations = []
    t_pairs = []  # 记录做T配对：(buy_id, sell_id, quantity, buy_price, sell_price, t_pnl)

    for trade_idx, trade in enumerate(trades):
        trade_id, trade_type, trade_date, quantity, price, amount, commission, stamp_tax, transfer_fee = trade

        if trade_type == 'BUY':
            # 确定买入分类
            if not unpaired_buys:
                category = 'INIT'
            else:
                category = 'ADD'

            buy_op = {
                'trade_set_id': set_id,
                'original_trade_id': trade_id,
                'trade_type': 'BUY',
                'trade_category': category,
                'trade_date': trade_date,
                'quantity': quantity,
                'price': price,
                'amount': amount,
                'commission': commission,
                'stamp_tax': stamp_tax,
                'transfer_fee': transfer_fee,
                't_pnl': None,
                'unpaired': quantity  # 记录未配对数量
            }
            operations.append(buy_op)
            buy_op_map[trade_id] = buy_op

            # 加入未配对池
            unpaired_buys.append({
                'id': trade_id,
                'quantity': quantity,
                'price': price,
                'unpaired': quantity,
                'date': trade_date
            })
        else:
            # 卖出：LIFO配对
            remaining_sell = quantity
            sell_t_pnl = 0.0
            sell_date = trade_date

            while remaining_sell > 0 and unpaired_buys:
                last_buy = unpaired_buys[-1]
                available = last_buy['unpaired']
                matched = min(available, remaining_sell)

                # 计算这笔配对的盈亏
                t_pnl = (price - last_buy['price']) * matched
                sell_t_pnl += t_pnl
                total_t_pnl += t_pnl
                t_count += 1
                if t_pnl > 0:
                    t_success_count += 1

                # 记录配对关系
                t_pairs.append({
                    'buy_id': last_buy['id'],
                    'buy_date': last_buy['date'],
                    'buy_price': last_buy['price'],
                    'sell_id': trade_id,
                    'sell_date': sell_date,
                    'sell_price': price,
                    'quantity': matched,
                    't_pnl': t_pnl
                })

                if matched >= available:
                    # 买入完全配对，从池移除，分类改为T_BUY
                    unpaired_buys.pop()
                    if last_buy['id'] in buy_op_map:
                        buy_op_map[last_buy['id']]['trade_category'] = 'T_BUY'
                        buy_op_map[last_buy['id']]['t_pnl'] = t_pnl
                        buy_op_map[last_buy['id']]['unpaired'] = 0
                else:
                    # 部分配对，更新剩余数量（保留分类为ADD/INIT）
                    last_buy['unpaired'] -= matched
                    if last_buy['id'] in buy_op_map:
                        buy_op_map[last_buy['id']]['unpaired'] = last_buy['unpaired']

                remaining_sell -= matched

            # 确定卖出分类：不再有减仓概念，全部是T_SELL或CLOSE
            if is_closed and trade == trades[-1]:
                sell_category = 'CLOSE'
            else:
                # 所有卖出都配对成T_SELL，不再有减仓概念
                sell_category = 'T_SELL'

            operations.append({
                'trade_set_id': set_id,
                'original_trade_id': trade_id,
                'trade_type': 'SELL',
                'trade_category': sell_category,
                'trade_date': trade_date,
                'quantity': quantity,
                'price': price,
                'amount': amount,
                'commission': commission,
                'stamp_tax': stamp_tax,
                'transfer_fee': transfer_fee,
                't_pnl': sell_t_pnl if sell_t_pnl != 0 else None
            })

    # 计算底仓平均成本（只计算INIT和ADD未配对部分）
    hold_cost_amount = 0.0
    hold_quantity = 0.0
    add_count = 0
    for op in operations:
        if op['trade_type'] == 'BUY' and op['trade_category'] in ['INIT', 'ADD']:
            hold_cost_amount += op['price'] * op['unpaired']
            hold_quantity += op['unpaired']
            if op['trade_category'] == 'ADD':
                add_count += 1

    avg_cost = hold_cost_amount / hold_quantity if hold_quantity > 0 else 0

    # 计算总过户费
    total_transfer_fee = sum(t[7] for t in trades)  # t[7] = transfer_fee

    # 更新trade_sets的平均成本、做T统计和过户费
    cursor.execute("""
        UPDATE trade_sets SET avg_cost = ?, total_t_pnl = ?, t_count = ?, t_success_count = ?, total_transfer_fee = ? WHERE id = ?
    """, (avg_cost, total_t_pnl, t_count, t_success_count, total_transfer_fee, set_id))

    # 插入所有操作明细
    for op in operations:
        # 对于底仓（INIT/ADD），显示剩余未配对的数量，而不是原始数量
        display_quantity = op['quantity']
        if op['trade_category'] in ['INIT', 'ADD'] and 'unpaired' in op:
            display_quantity = op['unpaired']

        # 按数量分摊费用
        original_qty = op['quantity']
        ratio = display_quantity / original_qty if original_qty > 0 else 1.0

        cursor.execute("""
            INSERT INTO trade_set_operations (
                trade_set_id, original_trade_id, trade_type, trade_category,
                trade_date, quantity, price, amount,
                commission, stamp_tax, transfer_fee, t_pnl, created_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        """, (
            op['trade_set_id'], op['original_trade_id'],
            op['trade_type'], op['trade_category'],
            op['trade_date'], display_quantity, op['price'],
            display_quantity * op['price'],
            op.get('commission', 0) * ratio,
            op.get('stamp_tax', 0) * ratio,
            op.get('transfer_fee', 0) * ratio,
            op['t_pnl'], now
        ))

    return set_id


if __name__ == '__main__':
    print("=" * 50)
    print("完整交易初始化脚本")
    print("=" * 50)
    init_trade_sets()
    print("\n初始化完成!")
