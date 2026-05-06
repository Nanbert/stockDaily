#!/bin/bash
# -*- coding: utf-8 -*-
"""
一键运行爬虫脚本
用法:
  ./run_fetch.sh --prices    # 更新价格
  ./run_fetch.sh --signals   # 扫描信号
  ./run_fetch.sh --daily     # 每日任务
"""

set -e

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
VENV_DIR="$SCRIPT_DIR/venv"

# 检查虚拟环境
if [ ! -d "$VENV_DIR" ]; then
    echo "错误: 未找到虚拟环境 $VENV_DIR"
    echo "请先运行: cd $SCRIPT_DIR && python -m venv venv && source venv/bin/activate && pip install -r requirements.txt"
    exit 1
fi

# 激活虚拟环境
source "$VENV_DIR/bin/activate"

# 运行脚本
python "$SCRIPT_DIR/fetch_data.py" "$@"
