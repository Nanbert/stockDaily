#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
AKShare 数据获取脚本
功能：
1. 拉取持仓股票的实时价格
2. 自动扫描技术指标并生成信号
"""
import sys
import logging
import logging.config
import argparse
from datetime import date, datetime, timedelta
from typing import Dict, List, Tuple

# 导入配置
from config import LOG_CONFIG

# 配置日志
logging.config.dictConfig(LOG_CONFIG)
logger = logging.getLogger(__name__)

# 尝试导入 AKShare
try:
    import akshare as ak
    HAS_AKSHARE = True
    logger.info(f"AKShare 导入成功")
except ImportError:
    HAS_AKSHARE = False
    logger.warning("AKShare 未安装，请运行: pip install akshare")

try:
    import pandas as pd
    import numpy as np
    HAS_PANDAS = True
except ImportError:
    HAS_PANDAS = False
    logger.warning("Pandas 未安装")

from db_utils import StockDB


def format_stock_code(code: str) -> str:
    """格式化股票代码，确保 AKShare 能正确识别

    A股代码转换规则：
    - 6 开头 -> sh + code (上海)
    - 0/3 开头 -> sz + code (深圳)
    - 688 开头 -> sh + code (科创板)
    """
    code = code.strip()
    if len(code) != 6:
        return code

    if code.startswith(('6', '9')):
        return f"sh{code}"
    elif code.startswith(('0', '3')):
        return f"sz{code}"
    return code


def fetch_daily_quotes() -> Dict[str, float]:
    """获取 A 股实时行情"""
    if not HAS_AKSHARE:
        logger.error("未安装 AKShare，无法获取行情")
        return {}

    try:
        logger.info("正在获取 A 股实时行情...")
        # 获取所有 A 股行情
        df = ak.stock_zh_a_spot_em()

        # 构建代码 -> 价格映射
        price_map = {}
        for _, row in df.iterrows():
            code = row['代码']
            price = row['最新价']
            if isinstance(price, (int, float)) and price > 0:
                price_map[code] = float(price)

        logger.info(f"成功获取 {len(price_map)} 只股票的行情数据")
        return price_map
    except Exception as e:
        logger.error(f"获取行情失败: {e}")
        return {}


def calculate_technical_indicators(stock_code: str, days: int = 120) -> Dict[str, any]:
    """计算技术指标"""
    if not HAS_AKSHARE or not HAS_PANDAS:
        return {}

    try:
        # 获取日K数据
        df = ak.stock_zh_a_hist(
            symbol=stock_code,
            period="daily",
            start_date=(date.today() - timedelta(days=days)).strftime("%Y%m%d"),
            end_date=date.today().strftime("%Y%m%d"),
            adjust="qfq"
        )

        if len(df) < 60:
            logger.warning(f"{stock_code} 数据不足，跳过指标计算")
            return {}

        df = df.sort_values('日期')

        # 计算 MACD
        exp1 = df['收盘'].ewm(span=12, adjust=False).mean()
        exp2 = df['收盘'].ewm(span=26, adjust=False).mean()
        macd = exp1 - exp2
        macd_signal = macd.ewm(span=9, adjust=False).mean()

        # 计算 RSI
        delta = df['收盘'].diff()
        gain = delta.where(delta > 0, 0)
        loss = -delta.where(delta < 0, 0)
        avg_gain = gain.rolling(window=14).mean()
        avg_loss = loss.rolling(window=14).mean()
        rs = avg_gain / avg_loss
        rsi = 100 - (100 / (1 + rs))

        # 计算均线
        ma5 = df['收盘'].rolling(window=5).mean()
        ma10 = df['收盘'].rolling(window=10).mean()
        ma20 = df['收盘'].rolling(window=20).mean()
        ma60 = df['收盘'].rolling(window=60).mean()

        return {
            'price': df['收盘'].iloc[-1],
            'macd': macd.iloc[-1],
            'macd_signal': macd_signal.iloc[-1],
            'macd_prev': macd.iloc[-2] if len(macd) > 1 else None,
            'macd_signal_prev': macd_signal.iloc[-2] if len(macd_signal) > 1 else None,
            'rsi': rsi.iloc[-1],
            'ma5': ma5.iloc[-1],
            'ma10': ma10.iloc[-1],
            'ma20': ma20.iloc[-1],
            'ma60': ma60.iloc[-1],
            'volume': df['成交量'].iloc[-1],
            'volume_avg': df['成交量'].rolling(window=10).mean().iloc[-1],
        }
    except Exception as e:
        logger.error(f"计算 {stock_code} 技术指标失败: {e}")
        return {}


def detect_signals(stock_code: str, indicators: Dict[str, any]) -> List[Dict]:
    """检测技术信号"""
    signals = []
    today = date.today().strftime("%Y-%m-%d")

    if not indicators:
        return signals

    # MACD 金叉
    if (indicators.get('macd') and indicators.get('macd_signal') and
        indicators.get('macd_prev') and indicators.get('macd_signal_prev')):
        if (indicators['macd_prev'] <= indicators['macd_signal_prev'] and
            indicators['macd'] > indicators['macd_signal']):
            signals.append({
                'stock_code': stock_code,
                'signal_date': today,
                'signal_category': 'TECH',
                'signal_type': 'POSITIVE',
                'signal_name': 'MACD金叉',
                'importance': 3,
                'risk_score': -8,
                'description': '日线级别MACD出现金叉信号，DIF上穿DEA',
            })

        # MACD 死叉
        if (indicators['macd_prev'] >= indicators['macd_signal_prev'] and
            indicators['macd'] < indicators['macd_signal']):
            signals.append({
                'stock_code': stock_code,
                'signal_date': today,
                'signal_category': 'TECH',
                'signal_type': 'NEGATIVE',
                'signal_name': 'MACD死叉',
                'importance': 3,
                'risk_score': 8,
                'description': '日线级别MACD出现死叉信号，DIF下穿DEA',
            })

    # RSI 超卖
    if indicators.get('rsi') and indicators['rsi'] < 30:
        signals.append({
            'stock_code': stock_code,
            'signal_date': today,
            'signal_category': 'TECH',
            'signal_type': 'POSITIVE',
            'signal_name': 'RSI超卖',
            'importance': 2,
            'risk_score': -5,
            'description': f'RSI({14})={indicators["rsi"]:.1f}，进入超卖区间',
        })

    # RSI 超买
    if indicators.get('rsi') and indicators['rsi'] > 70:
        signals.append({
            'stock_code': stock_code,
            'signal_date': today,
            'signal_category': 'TECH',
            'signal_type': 'NEGATIVE',
            'signal_name': 'RSI超买',
            'importance': 2,
            'risk_score': 5,
            'description': f'RSI({14})={indicators["rsi"]:.1f}，进入超买区间',
        })

    # 均线多头排列
    if all(indicators.get(k) for k in ['ma5', 'ma10', 'ma20', 'ma60']):
        if indicators['ma5'] > indicators['ma10'] > indicators['ma20'] > indicators['ma60']:
            signals.append({
                'stock_code': stock_code,
                'signal_date': today,
                'signal_category': 'TECH',
                'signal_type': 'POSITIVE',
                'signal_name': '均线多头排列',
                'importance': 4,
                'risk_score': -12,
                'description': 'MA5 > MA10 > MA20 > MA60，均线多头排列',
            })

        # 均线空头排列
        if indicators['ma5'] < indicators['ma10'] < indicators['ma20'] < indicators['ma60']:
            signals.append({
                'stock_code': stock_code,
                'signal_date': today,
                'signal_category': 'TECH',
                'signal_type': 'NEGATIVE',
                'signal_name': '均线空头排列',
                'importance': 4,
                'risk_score': 12,
                'description': 'MA5 < MA10 < MA20 < MA60，均线空头排列',
            })

    # 成交量异常放大
    if indicators.get('volume') and indicators.get('volume_avg') and indicators['volume_avg'] > 0:
        volume_ratio = indicators['volume'] / indicators['volume_avg']
        if volume_ratio > 2:
            signals.append({
                'stock_code': stock_code,
                'signal_date': today,
                'signal_category': 'TECH',
                'signal_type': 'NEUTRAL',
                'signal_name': '成交量放大',
                'importance': 2,
                'risk_score': 0,
                'description': f'当日成交量是10日均量的{volume_ratio:.1f}倍，需结合价格方向判断',
            })

    return signals


def command_update_prices():
    """更新持仓股票价格"""
    logger.info("=" * 50)
    logger.info("开始更新持仓股票价格")

    with StockDB() as db:
        positions = db.get_positions()
        stock_codes = [p['stock_code'] for p in positions]

        if not stock_codes:
            logger.info("没有持仓股票，跳过价格更新")
            return

        logger.info(f"共 {len(stock_codes)} 只持仓股票")

        # 获取行情
        price_map = fetch_daily_quotes()

        if not price_map:
            logger.error("获取行情数据失败")
            return

        # 更新价格
        update_map = {}
        for code in stock_codes:
            if code in price_map:
                update_map[code] = price_map[code]
            else:
                # 尝试带前缀查找
                prefixed = format_stock_code(code)
                if prefixed[2:] in price_map:
                    update_map[code] = price_map[prefixed[2:]]

        result = db.batch_update_prices(update_map)
        logger.info(f"价格更新完成: 成功 {result['success']} 只，失败 {result['failed']} 只")


def command_scan_signals():
    """扫描技术信号"""
    logger.info("=" * 50)
    logger.info("开始扫描技术信号")

    with StockDB() as db:
        positions = db.get_positions()

        if not positions:
            logger.info("没有持仓股票，跳过信号扫描")
            return

        total_signals = 0
        for pos in positions:
            stock_code = pos['stock_code']
            logger.info(f"扫描 {stock_code}...")

            indicators = calculate_technical_indicators(stock_code)
            signals = detect_signals(stock_code, indicators)

            for sig in signals:
                sig_id = db.insert_signal(**sig)
                if sig_id:
                    logger.info(f"  ✓ 检测到新信号: {sig['signal_name']}")
                    total_signals += 1

        logger.info(f"信号扫描完成，共发现 {total_signals} 个新信号")

        # 重新计算风险评分
        for pos in positions:
            db.upsert_risk_alert(pos['stock_code'])
        logger.info("风险评分已更新")


def command_daily():
    """执行每日任务：更新价格 + 扫描信号"""
    logger.info("=" * 50)
    logger.info(f"执行每日任务 - {datetime.now().strftime('%Y-%m-%d %H:%M:%S')}")

    command_update_prices()
    command_scan_signals()

    logger.info("每日任务执行完成")


def main():
    parser = argparse.ArgumentParser(description='股票数据获取脚本')
    parser.add_argument('--prices', action='store_true', help='更新持仓股票价格')
    parser.add_argument('--signals', action='store_true', help='扫描技术信号')
    parser.add_argument('--daily', action='store_true', help='执行每日任务（价格+信号）')

    args = parser.parse_args()

    if not any(vars(args).values()):
        parser.print_help()
        sys.exit(1)

    if args.prices:
        command_update_prices()

    if args.signals:
        command_scan_signals()

    if args.daily:
        command_daily()


if __name__ == '__main__':
    main()
