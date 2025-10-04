# OKX DEX 套利交易机器人

一个自动化的加密货币套利交易机器人，通过监控链上DEX和Bybit交易所之间的价格差异来寻找套利机会。

## 功能特性

- 🔄 **自动套利**: 实时监控链上DEX与Bybit之间的价格差异
- 💱 **双向交易**: 支持买入和卖出两个方向的套利策略
- 🔐 **安全加密**: 私钥使用加密存储，提高安全性
- 📊 **多链支持**: 支持多个EVM兼容链（如BSC）
- 💰 **风险控制**: 内置价格影响检查、手续费限制和余额安全系数
- 📝 **完整日志**: 使用Pino记录所有交易活动
- 🗄️ **数据库记录**: MySQL数据库记录所有订单详情

## 技术栈

- **Runtime**: Node.js + TypeScript
- **区块链交互**: ethers.js v6
- **交易所API**: Bybit API, OKX DEX SDK
- **数据库**: MySQL2
- **日志**: Pino
- **验证**: Zod

## 系统要求

- Node.js >= 16
- MySQL 数据库
- Bybit 交易所账户
- OKX DEX API 访问权限
- EVM兼容链的RPC节点访问

## 安装

```bash
npm install
```

## 配置

### 1. 环境变量配置

复制 `.env.example` 为 `.env` 并填写以下配置：

```env
# Bybit API配置
BYBIT_API_KEY=your_bybit_api_key
BYBIT_API_SECRET=your_bybit_api_secret

# OKX API配置
OKX_API_KEY=your_okx_api_key
OKX_SECRET_KEY=your_okx_secret_key
OKX_API_PASSPHRASE=your_okx_passphrase
OKX_PROJECT_ID=your_okx_project_id

# EVM配置
EVM_RPC_URL=https://bsc-dataseed.binance.org
EVM_FALLBACK_RPC_URLS=https://bsc.blockrazor.xyz,https://0.48.club
EVM_PRIVATE_KEY_ENCRYPTED=your_encrypted_private_key
EVM_PRIVATE_KEY_SALT=your_salt
EVM_PRIVATE_KEY_PASSWORD=your_password

# MySQL配置
MYSQL_HOST=localhost
MYSQL_USER=root
MYSQL_PASSWORD=your_password
MYSQL_DATABASE=trading
MYSQL_PORT=3306
MYSQL_SSL=false
MYSQL_CONNECT_TIMEOUT=60000
MYSQL_CONNECTION_LIMIT=10
```

### 2. 交易策略配置

编辑 `config.json` 文件：

```json
{
  "maxSellAmount": 2000,
  "maxTradeFee": 0.5,
  "balanceSafetyFactor": 2,
  "chain": [
    {
      "id": 56,
      "inputAddress": "0x55d398326f99059fF775485246999027B3197955",
      "outputAddress": "0x47474747477b199288bF72a1D702f7Fe0Fb1DEeA",
      "path": "USDT:WLFI",
      "tokenAmount": 1000,
      "tokenMinAmount": 1.005,
      "slippage": "0.001",
      "tokenSymbol": "WLFI",
      "category": "linear",
      "side": "Sell"
    }
  ]
}
```

#### 配置参数说明：

- `maxSellAmount`: 最大卖出金额限制（美元）
- `maxTradeFee`: 最大交易手续费限制（百分比）
- `balanceSafetyFactor`: 余额安全系数（实际需要的倍数）
- `chain`: 交易对配置数组
  - `id`: 链ID（56 = BSC）
  - `inputAddress`: 输入代币合约地址
  - `outputAddress`: 输出代币合约地址
  - `path`: 交易路径描述
  - `tokenAmount`: 每次交易的代币数量
  - `tokenMinAmount`: 最小盈利阈值
  - `slippage`: 滑点容忍度
  - `tokenSymbol`: 代币符号
  - `category`: 交易类别（"linear" 或 "spot"）
  - `side`: 交易方向（"Buy" 或 "Sell"）

## 使用方法

### 开发模式

```bash
npm run dev
```

### 编译项目

```bash
npm run build
```

### 生产环境运行

```bash
npm start
```

## 工作原理

1. **价格监控**: 机器人持续监控Bybit交易所和链上DEX的价格
2. **套利检测**: 计算价差，检查是否满足最小盈利阈值
3. **风险验证**:
   - 检查价格影响是否在可接受范围内
   - 验证交易手续费是否超过限制
   - 确认账户余额充足
4. **执行交易**:
   - 在链上DEX执行交易
   - 等待交易确认
   - 在Bybit执行对冲订单
5. **记录保存**: 将交易记录保存到MySQL数据库

## 项目结构

```
okx-dex/
├── src/
│   ├── business.ts          # 核心交易逻辑
│   ├── config.ts            # 配置加载和验证
│   ├── index.ts             # 应用入口
│   ├── chain/
│   │   └── ChainService.ts  # 链上交互服务
│   ├── client/
│   │   ├── Okxclient.ts     # OKX客户端
│   │   └── BybitSpotService.ts  # Bybit客户端
│   └── util/
│       ├── check.ts         # 验证工具
│       ├── logger.ts        # 日志工具
│       ├── mysql.ts         # 数据库工具
│       └── utils.ts         # 通用工具
├── config.json              # 交易策略配置
├── package.json
└── tsconfig.json
```

## 安全注意事项

⚠️ **重要提示**:

1. 私钥必须加密存储，切勿明文保存
2. 建议使用小额资金测试
3. 定期检查日志，监控异常交易
4. 设置合理的风险参数（maxSellAmount, maxTradeFee等）
5. 确保数据库连接安全
6. 在生产环境启用SSL连接

## 风险声明

加密货币交易存在高风险：

- 市场波动可能导致快速亏损
- 智能合约风险
- 网络延迟可能错失套利机会
- Gas费波动影响盈利
- 交易所API限制和故障

**请在充分了解风险的前提下使用，作者不对任何损失负责。**

## 许可证

ISC

## 贡献

欢迎提交Issue和Pull Request。
