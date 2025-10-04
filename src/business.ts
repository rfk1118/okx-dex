import { insertOrder } from "./util/mysql";
import { BybitSpotService } from "./client/BybitSpotService";
import { ChainService } from "./chain/ChainService";
import { logger } from "./util/logger";
import { validatePositiveNumber, isValidEthereumAddress, isValidSlippage } from "./util/utils";

// Custom Error for trade execution
class TradeError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "TradeError";
  }
}

// Define a clear interface for the chain configuration
export interface ChainConfig {
  tokenSymbol: string;
  category: "linear" | "spot";
  side: "Sell" | "Buy";
  tokenAmount: number;
  tokenMinAmount: number;
  inputAddress: string;
  outputAddress: string;
  path: string;
  id: number;
  slippage: string;
}

export class TradeManager {
  constructor(
    private bybitSpotService: BybitSpotService,
    private chainService: ChainService,
    private maxSellAmount: number,
    private maxTradeFee: number,
    private balanceSafetyFactor: number
  ) {}

  private isConfigValid(chain: ChainConfig): boolean {
    try {
      // 验证代币符号
      if (!chain.tokenSymbol || !/^[A-Z0-9]+$/.test(chain.tokenSymbol)) {
        logger.warn(`Invalid token symbol: ${chain.tokenSymbol}`);
        return false;
      }

      // 验证地址格式
      if (!isValidEthereumAddress(chain.inputAddress)) {
        logger.warn(`Invalid input address: ${chain.inputAddress}`);
        return false;
      }

      if (!isValidEthereumAddress(chain.outputAddress)) {
        logger.warn(`Invalid output address: ${chain.outputAddress}`);
        return false;
      }

      // 验证滑点
      if (!isValidSlippage(chain.slippage)) {
        logger.warn(`Invalid slippage: ${chain.slippage}`);
        return false;
      }

      // 验证数值参数
      validatePositiveNumber(chain.tokenAmount, "tokenAmount");
      validatePositiveNumber(chain.tokenMinAmount, "tokenMinAmount");

      // 验证路径包含代币符号
      if (!chain.path.toUpperCase().includes(chain.tokenSymbol.toUpperCase())) {
        logger.warn(`Token ${chain.tokenSymbol} not in path ${chain.path}`);
        return false;
      }

      return true;
    } catch (error) {
      logger.warn(`Config validation failed: ${error}`);
      return false;
    }
  }

  private async fetchData(chain: ChainConfig) {
    return Promise.all([
      this.bybitSpotService.getBybitPrice(chain.tokenSymbol, chain.category),
      this.chainService.updateBalanceCache(chain.inputAddress),
      this.bybitSpotService.getBybitBalance(chain.tokenSymbol,chain.category),
    ]);
  }

  private isPriceImpactAcceptable(
    priceData: any,
    tokenAmount: number
  ): boolean {
    const tokenSellAmount =
      Number(priceData.data[0].routerResult.fromToken.tokenUnitPrice) *
      tokenAmount;

    if (tokenSellAmount > this.maxSellAmount) {
      logger.warn(
        `Token sell amount ${tokenSellAmount} exceeds max ${this.maxSellAmount}`
      );
      return false;
    }

    const tradeFee = Number(priceData.data[0].routerResult.tradeFee);
    if (tradeFee > this.maxTradeFee) {
      logger.warn(`Trade fee ${tradeFee} exceeds max ${this.maxTradeFee}`);
      return false;
    }

    logger.info(
      `Token sell amount: ${tokenSellAmount}, Trade fee: ${tradeFee}`
    );
    return true;
  }

  private calculateSpread(
    chain: ChainConfig,
    priceData: any,
    bybitPrice: any
  ): number {
    const toTokenAmount =
      Number(priceData.data[0].routerResult.toTokenAmount) /
      Math.pow(10, Number(priceData.data[0].routerResult.toToken.decimal));

    if (chain.side === "Sell") {
      return toTokenAmount / chain.tokenAmount;
    } else {
      // Buy
      // u / 买 = 交易所获得数量
      return (
        toTokenAmount / Number(bybitPrice.result.a[0][0]) / chain.tokenAmount
      );
    }
  }

  private async executeTrade(
    chain: ChainConfig,
    priceData: any,
    bybitBalance: any
  ): Promise<void> {
    if (
      chain.category === "spot" &&
      chain.side === "Sell" &&
      Number(bybitBalance.walletBalance) <
        chain.tokenAmount * this.balanceSafetyFactor
    ) {
      throw new TradeError("Insufficient spot balance");
    }

    const okTx = priceData.data[0].tx;
    const tx = await this.chainService.sendTransaction(okTx);
    if (!tx) {
      throw new TradeError("Failed to send transaction");
    }

    const receipt = await this.chainService.waitForTransaction(tx);
    if (!receipt || receipt.status !== 1) {
      throw new TradeError("Transaction failed on-chain");
    }
    logger.info("Transaction successful:", { receipt });

    const order = await this.bybitSpotService.createBybitOrder(
      chain.tokenSymbol,
      chain.category,
      chain.side,
      chain.tokenAmount.toString()
    );
    logger.info("Order created successfully:", { order });

    try {
      await insertOrder(
        receipt.hash,
        "Ethereum",
        "Bybit",
        order.result.orderId,
        "arbitrage",
        chain.category === "spot"
      );
    } catch (error) {
      logger.error({ err: error }, "Failed to insert order into database");
    }
  }

  public async process(chain: ChainConfig): Promise<void> {
    try {
      if (!this.isConfigValid(chain)) return;

      const [bybitPrice, , bybitBalance] = await this.fetchData(chain);
      if (!bybitPrice) {
        throw new TradeError("Could not fetch Bybit price");
      }

      let tokenInputAmount = chain.tokenAmount;
      if (chain.side === "Sell") {
        tokenInputAmount = bybitPrice.result.b[0][0] * chain.tokenAmount;
      }

      const priceData = await this.chainService.getPriceData(
        chain,
        tokenInputAmount
      );
      if (!priceData) {
        throw new TradeError("Could not fetch on-chain price");
      }

      if (!this.isPriceImpactAcceptable(priceData, tokenInputAmount)) {
        return;
      }

      const spread = this.calculateSpread(chain, priceData, bybitPrice);
      const isProfitable = spread >= chain.tokenMinAmount;

      logger.info(
        `${chain.tokenSymbol} ${chain.category} ${chain.side} - Spread: ${spread}, Profitable: ${isProfitable}`
      );

      if (isProfitable) {
        await this.chainService.checkBalance(chain, tokenInputAmount);
        await this.executeTrade(chain, priceData, bybitBalance);
      }
    } catch (error) {
      logger.error(
        { err: error },
        `Error processing trade for ${chain.tokenSymbol}`
      );
    }
  }
}
