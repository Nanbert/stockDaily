# Python 数据爬虫目录

使用 AKShare 自动获取股票数据，与 Tauri 桌面应用共用 SQLite 数据库。

## 📁 目录结构

```
python/
├── venv/              # Python 虚拟环境（需自行创建）
├── fetch_data.py      # 主爬虫脚本
├── db_utils.py        # 数据库操作封装
├── config.py          # 配置文件
├── requirements.txt   # 依赖清单
├── run_fetch.sh       # 一键运行脚本
└── README.md          # 本文档
```

## 🚀 快速开始

### 1. 创建虚拟环境

```bash
cd python
python -m venv venv
source venv/bin/activate
pip install -r requirements.txt
```

### 2. 首次初始化股票卡片库

```bash
# 一键完成：导入所有A股 + 更新财务 + 计算稀有度
./run_fetch.sh --init-cards
```

> ⚠️ 首次完整初始化需要 30-60 分钟，因为要请求几千只股票的数据。

### 3. 日常使用

```bash
# 查看帮助
./run_fetch.sh --help

# 更新持仓股票价格
./run_fetch.sh --prices

# 扫描技术信号
./run_fetch.sh --signals

# 更新持仓财务指标
./run_fetch.sh --financial

# 执行每日任务（价格 + 信号）
./run_fetch.sh --daily
```

## ⏰ 设置定时任务（Crontab）

```bash
crontab -e
```

添加以下内容：

```bash
# 每周一到周五 9:30 更新股票价格
30 9 * * 1-5 cd /home/nanbert/stockDaily/python && ./run_fetch.sh --prices >> fetch.log 2>&1

# 每周一到周五 15:30 扫描技术信号
30 15 * * 1-5 cd /home/nanbert/stockDaily/python && ./run_fetch.sh --signals >> fetch.log 2>&1

# 每周六凌晨 2 点更新财务数据
0 2 * * 6 cd /home/nanbert/stockDaily/python && ./run_fetch.sh --financial >> fetch.log 2>&1
```

## 📊 功能说明

### 1. 更新价格 (`--prices`)

- 获取所有 A 股实时行情
- 更新 `positions` 表中持仓股票的 `current_price`
- 自动计算浮动盈亏（前端展示）

### 2. 扫描技术信号 (`--signals`)

自动扫描持仓股票的技术指标，生成信号记录：

| 信号类型 | 触发条件 | 风险分 |
|---------|---------|-------|
| MACD 金叉 | DIF 上穿 DEA | -8 |
| MACD 死叉 | DIF 下穿 DEA | +8 |
| RSI 超卖 | RSI < 30 | -5 |
| RSI 超买 | RSI > 70 | +5 |
| 均线多头 | MA5>MA10>MA20>MA60 | -12 |
| 均线空头 | MA5<MA10<MA20<MA60 | +12 |
| 成交量放大 | 放量 > 2 倍 10 日均量 | 0 |

扫描完成后自动重新计算风险评分。

### 3. 更新财务指标 (`--financial`)

- 市盈率 PE-TTM
- 市净率 PB
- 净资产收益率 ROE
- 毛利率 / 净利率
- 营收 / 净利润增长率
- 股息率
- 总市值

### 4. 每日任务 (`--daily`)

等价于：`--prices` + `--signals`

### 5. 批量导入所有 A 股 (`--import-all`)

- 获取沪深两市所有 A 股列表（约 5000+ 只）
- 自动获取行业分类
- 批量插入到 `stock_profile` 股票卡片表
- 已存在的股票会更新名称和行业

### 6. 批量更新财务指标 (`--update-all-financial`)

- 遍历所有股票卡片
- 依次获取 PE、PB、ROE、毛利率、净利率、营收增长、利润增长、股息率等
- 建议每周或每季度运行一次

### 7. 批量计算稀有度 (`--update-all-rarity`)

- 基于已有的财务数据计算每只股票的稀有度评分
- 自动更新 `card_rarity` 字段（普通/稀有/史诗/传说）
- 稀有度算法：PE(30%) + ROE(30%) + PB(15%) + 股息率(15%) + 利润增长(10%)

### 8. 一键初始化卡片库 (`--init-cards`)

等价于：`--import-all` + `--update-all-financial` + `--update-all-rarity`

**首次使用建议直接运行这个命令：**
```bash
./run_fetch.sh --init-cards
```

> 注意：首次完整初始化需要较长时间（约 30-60 分钟），因为要请求几千只股票的财务数据。

## 🔧 数据库说明

**数据库路径：** `~/.local/share/com.stockdaily.app/stock_daily.db`

爬虫直接写入到 Tauri 应用的同一个数据库，数据实时同步。

**操作的表：**
- `positions` - 持仓表（更新现价）
- `stock_profile` - 股票卡片（更新财务指标）
- `stock_signals` - 信号表（插入新信号）
- `risk_alerts` - 风险告警（重新计算）

## 📝 日志

脚本运行日志保存在 `fetch.log`，可用于排查问题：

```bash
tail -f fetch.log
```

## ⚠️ 注意事项

1. **AKShare 网络依赖**：需要联网，数据来源东方财富等网站
2. **频率限制**：不要过于频繁请求（建议间隔 > 5 秒），避免被封 IP
3. **节假日**：周末和节假日不开盘，数据可能异常
4. **代码格式**：A 股代码直接用 6 位数字即可（如 "600519"），脚本会自动处理前缀

## 🔍 故障排查

### AKShare 导入失败

```bash
# 重新安装
source venv/bin/activate
pip install --upgrade akshare pandas numpy
```

### 数据库连接失败

检查路径是否存在：

```bash
ls -la ~/.local/share/com.stockdaily.app/
```

如果目录不存在，先运行一次 Tauri 应用，它会自动创建数据库。

### 获取不到行情数据

AKShare 的接口可能会变化。访问 [AKShare 文档](https://akshare.akfamily.xyz/) 查看最新用法。
