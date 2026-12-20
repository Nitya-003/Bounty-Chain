import { createContext } from 'react';

export interface WalletContextValue {
  address: string | null;
  chainId: number | null;
  balanceEth: string | null;
  isSupportedNetwork: boolean;
  isConnecting: boolean;
  error: string | null;
  hasProvider: boolean;
  connect: () => Promise<string | null>;
  connectDetailed: () => Promise<{ address: string; chainId: number; balanceEth: string } | null>;
  disconnect: () => void;
  switchNetwork: (chainId: number) => Promise<void>;
  signPersonalMessage: (message: string) => Promise<string>;
  refreshBalance: () => Promise<void>;
  clearError: () => void;
}

export const WalletContext = createContext<WalletContextValue | undefined>(undefined);
