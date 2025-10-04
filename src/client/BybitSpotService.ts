import axios from "axios";
import { RestClientV5 } from "bybit-api";
import { config } from "../config";
import { createOrderLinkId } from "../util/utils";
import { logger } from "../util/logger";

const BYBIT_API_BASE_URL = "https://api.bybit.com";

// Custom Error for Bybit API specific issues
export class BybitApiError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "BybitApiError";
  }
}

// Custom Error for when a balance is not found
export class BalanceNotFoundError extends Error {
  constructor(tokenSymbol: string) {
    super(`No balance found for ${tokenSymbol}`);
    this.name = "BalanceNotFoundError";
  }
}

interface TokenBalance {
  coin: string;
  walletBalance: string;
  equity: string;
  usdValue: string;
  unrealisedPnl: string;
  cumRealisedPnl: string;
}

export class BybitSpotService {
  private client = new RestClientV5({
    key: config.bybit.apiKey,
    secret: config.bybit.apiSecret,
  });

  async getBybitPrice(
    tokenSymbol: string,
    category: "linear" | "spot"
  ): Promise<any> {
    const url = `${BYBIT_API_BASE_URL}/v5/market/orderbook?category=${category}&symbol=${tokenSymbol}USDT`;
    try {
      const response = await axios.get<any>(url);
      if (response.data.retCode !== 0) {
        throw new BybitApiError(
          `Error fetching price from Bybit: ${response.data.retMsg}`
        );
      }
      return response.data;
    } catch (error) {
      if (axios.isAxiosError(error)) {
        throw new BybitApiError(`Bybit API request failed: ${error.message}`);
      }
      throw error; // Re-throw other errors
    }
  }

  async getBybitBalance(tokenSymbol: string, category: "linear" | "spot"): Promise<TokenBalance|null> {
    try {
      if(category !== "spot"){
        return null
      }
      const response = await this.client.getWalletBalance({
        accountType: "UNIFIED",
        coin: tokenSymbol,
      });

      if (response.retCode !== 0) {
        throw new BybitApiError(
          `Error fetching balance from Bybit: ${response.retMsg}`
        );
      }

      if (Number(response.result.list[0].accountMMRate) > 0.03) {
        logger.warn("Account MM rate is too high", { 
          accountMMRate: response.result.list[0].accountMMRate 
        });
        throw new Error("Account MM rate is too high");
      }

      const tokenInfo = response.result.list[0]?.coin[0];
      if (!tokenInfo) {
        throw new BalanceNotFoundError(tokenSymbol);
      }

      return {
        coin: tokenInfo.coin,
        walletBalance: tokenInfo.walletBalance,
        equity: tokenInfo.equity,
        usdValue: tokenInfo.usdValue,
        unrealisedPnl: tokenInfo.unrealisedPnl,
        cumRealisedPnl: tokenInfo.cumRealisedPnl,
      };
    } catch (error) {
      if (
        error instanceof BybitApiError ||
        error instanceof BalanceNotFoundError
      ) {
        throw error;
      }
      logger.error({ err: error }, `Failed to get balance for ${tokenSymbol}`);
      throw new Error(`Failed to get balance for ${tokenSymbol}`);
    }
  }

  async createBybitOrder(
    tokenSymbol: string,
    category: "linear" | "spot",
    side: "Buy" | "Sell",
    qty: string
  ): Promise<any> {
    try {
      const orderResult = await this.client.submitOrder({
        category,
        symbol: `${tokenSymbol}USDT`,
        side,
        orderType: "Market",
        qty,
        marketUnit: "baseCoin",
        orderLinkId: createOrderLinkId(tokenSymbol),
      });

      if (orderResult.retCode !== 0) {
        logger.error({ data: orderResult }, "Bybit order creation failed");
        throw new BybitApiError(
          `Failed to create Bybit order: ${orderResult.retMsg}`
        );
      }

      return orderResult;
    } catch (error) {
      if (error instanceof BybitApiError) {
        throw error;
      }
      logger.error({ err: error }, `Failed to create order for ${tokenSymbol}`);
      throw new Error(`Failed to create order for ${tokenSymbol}`);
    }
  }
}
