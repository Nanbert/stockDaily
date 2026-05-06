#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
配置文件
"""
import os

# 项目根目录
PROJECT_ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

# SQLite 数据库路径（与 Tauri 应用共用）
DB_PATH = os.path.expanduser("~/.local/share/com.stockdaily.app/stock_daily.db")

# 备用数据库路径（如果上面的不存在，可用于测试）
BACKUP_DB_PATH = os.path.join(PROJECT_ROOT, "test_db.db")

# AKShare 配置
AKSHARE_TIMEOUT = 30  # 超时时间（秒）

# 信号扫描配置
SIGNAL_CONFIG = {
    # MACD 参数
    'macd_fast': 12,
    'macd_slow': 26,
    'macd_signal': 9,

    # RSI 参数
    'rsi_period': 14,
    'rsi_overbought': 70,
    'rsi_oversold': 30,

    # 均线参数
    'ma_periods': [5, 10, 20, 60],
}

# 日志配置
LOG_CONFIG = {
    'version': 1,
    'disable_existing_loggers': False,
    'formatters': {
        'standard': {
            'format': '%(asctime)s - %(levelname)s - %(message)s'
        },
    },
    'handlers': {
        'default': {
            'level': 'INFO',
            'formatter': 'standard',
            'class': 'logging.StreamHandler',
        },
        'file': {
            'level': 'INFO',
            'formatter': 'standard',
            'class': 'logging.FileHandler',
            'filename': os.path.join(PROJECT_ROOT, 'python', 'fetch.log'),
            'mode': 'a',
        },
    },
    'loggers': {
        '': {
            'handlers': ['default', 'file'],
            'level': 'INFO',
            'propagate': True
        }
    }
}
