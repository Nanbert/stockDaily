# 栽培守则 — 交易纪律模块设计

## 概述

在智慧农场页面新增"🪴 栽培守则"模块，用于管理用户的交易纪律规则。每次启动应用时，通过路由级拦截强制用户逐条打字输入纪律规则，强化心理约束。

## 配置

- 配置文件位置：`src/data/disciplines.json`
- 格式：JSON 数组
- 每条规则字段：
  - `id`：唯一标识，如 `"rule_1"`
  - `content`：规则全文，如 `"持仓必须满70天才能卖出"`
  - `enabled`：是否启用，`true/false`

```json
[
  { "id": "rule_1", "content": "持仓必须满70天才能卖出", "enabled": true },
  { "id": "rule_2", "content": "单日亏损超过3%必须清仓", "enabled": true }
]
```

## 启动拦截

- 在 React Router 层封装 `DisciplineGuard` 组件
- 每次应用启动（或页面刷新）时检查用户是否已完成当日纪律输入
- 未完成则拦截到 `/discipline` 路由，该路由渲染全屏纪律输入页
- 完成后放行到正常首页

## 输入交互

- 逐条显示规则，高亮当前待输入的规则
- 用户需完整打字匹配规则原文，匹配失败不可进入下一条
- 全部规则输入完成后，记录当日已完成状态
- 状态存储：`localStorage`，键名如 `discipline_completed_date`，值为当日日期字符串 `YYYY-MM-DD`

## 跳过机制

- 提供"跳过"按钮，点击后记录跳过时间戳到 `localStorage`
- 冷却时间：当天跳过一次后，当天不可再跳过（但下次启动仍会弹出）
- 跳过键名：`discipline_skip_date`
- 跳过不视为完成，下次启动仍需输入

## UI 设计

- FarmPage 内新增卡片，放在 T仔的智慧罐子 下方
- 标题："🪴 栽培守则"
- 展示规则列表（仅显示 enabled 为 true 的规则）
- 风格与农场游戏化风格统一
- 不提供编辑入口，规则编辑通过直接修改 `disciplines.json` 文件

## 路由结构

```
/ (首页)
/discipline — 纪律输入页（由 DisciplineGuard 拦截到此）
/farm — 智慧农场
```

## 状态流转

```
启动 → 检查 discipline_completed_date
  → 已是今天 → 放行
  → 不是今天 → 检查 discipline_skip_date
    → 已是今天 → 放行（已跳过一次，冷却中）
    → 不是今天 → 跳到 /discipline
      → 用户逐条输入完成 → 设置 discipline_completed_date = 今天 → 放行
      → 用户跳过 → 设置 discipline_skip_date = 今天 → 放行
```

## 错误处理

- 配置文件不存在或格式错误时，显示友好提示，不阻断启动
- 用户无网络不影响本地逻辑（所有数据均为本地）
