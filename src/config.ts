import dotenv from "dotenv";
import fs from "fs";
import path from "path";
import { z } from "zod";
import { decrypt } from "./util/utils";

dotenv.config();

const envSchema = z.object({
  BYBIT_API_KEY: z.string().min(1),
  BYBIT_API_SECRET: z.string().min(1),
  OKX_API_KEY: z.string().min(1),
  OKX_SECRET_KEY: z.string().min(1),
  OKX_API_PASSPHRASE: z.string().min(1),
  OKX_PROJECT_ID: z.string().min(1),
  EVM_RPC_URL: z.string().url(),
  EVM_FALLBACK_RPC_URLS: z.string().optional(),
  EVM_PRIVATE_KEY_ENCRYPTED: z.string().min(1),
  EVM_PRIVATE_KEY_SALT: z.string().min(1),
  EVM_PRIVATE_KEY_PASSWORD: z.string().min(1),
});

const configSchema = z.object({
  maxSellAmount: z.number().positive().max(100000, "Max sell amount too large"),
  maxTradeFee: z.number().positive().max(10, "Max trade fee too large"),
  balanceSafetyFactor: z.number().positive().min(1).max(10, "Balance safety factor out of range"),
  chain: z.array(
    z.object({
      tokenSymbol: z.string().min(1).max(20).regex(/^[A-Z0-9]+$/, "Invalid token symbol format"),
      category: z.enum(["linear", "spot"]),
      side: z.enum(["Buy", "Sell"]),
      tokenAmount: z.number().positive().max(1000000, "Token amount too large"),
      tokenMinAmount: z.number().positive().max(100, "Token min amount too large"),
      inputAddress: z.string().regex(/^0x[a-fA-F0-9]{40}$/, "Invalid Ethereum address format"),
      outputAddress: z.string().regex(/^0x[a-fA-F0-9]{40}$/, "Invalid Ethereum address format"),
      path: z.string().min(1),
      id: z.number().int().positive().max(999999, "Chain ID too large"),
      slippage: z.string().regex(/^0\.[0-9]+$/, "Invalid slippage format").refine(val => {
        const num = parseFloat(val);
        return num > 0 && num <= 0.1;
      }, "Slippage must be between 0 and 0.1"),
    })
  ).min(1, "At least one chain configuration required"),
});

const parsedEnv = envSchema.parse(process.env);

const configPath = path.resolve(__dirname, "../config.json");
const configFile = fs.readFileSync(configPath, "utf-8");
const parsedConfig = configSchema.parse(JSON.parse(configFile));

const decryptedPrivateKey = decrypt(
  parsedEnv.EVM_PRIVATE_KEY_ENCRYPTED,
  parsedEnv.EVM_PRIVATE_KEY_SALT,
  parsedEnv.EVM_PRIVATE_KEY_PASSWORD
);

export const config = {
  bybit: {
    apiKey: parsedEnv.BYBIT_API_KEY,
    apiSecret: parsedEnv.BYBIT_API_SECRET,
  },
  okx: {
    apiKey: parsedEnv.OKX_API_KEY,
    secretKey: parsedEnv.OKX_SECRET_KEY,
    apiPassphrase: parsedEnv.OKX_API_PASSPHRASE,
    projectId: parsedEnv.OKX_PROJECT_ID,
  },
  evm: {
    rpcUrl: parsedEnv.EVM_RPC_URL,
    fallbackRpcUrls: parsedEnv.EVM_FALLBACK_RPC_URLS 
      ? parsedEnv.EVM_FALLBACK_RPC_URLS.split(',').map(url => url.trim())
      : ["https://bsc.blockrazor.xyz", "https://0.48.club", "https://bsc-dataseed3.bnbchain.org"],
    privateKey: decryptedPrivateKey,
  },
  ...parsedConfig,
  mysql: {
    host: process.env.MYSQL_HOST,
    user: process.env.MYSQL_USER,
    password: process.env.MYSQL_PASSWORD,
    database: process.env.MYSQL_DATABASE,
    port: parseInt(process.env.MYSQL_PORT || "3306"),
    ssl: process.env.MYSQL_SSL === 'true' ? {
      rejectUnauthorized: process.env.MYSQL_SSL_REJECT_UNAUTHORIZED !== 'false'
    } : undefined,
    connectTimeout: parseInt(process.env.MYSQL_CONNECT_TIMEOUT || "60000"),
    connectionLimit: parseInt(process.env.MYSQL_CONNECTION_LIMIT || "10"),
  },
};
