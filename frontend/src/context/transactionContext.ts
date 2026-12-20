import { createContext, useContext } from 'react';
import type { OnChainTxCallbacks, OnChainTxReceiptSummary } from '../services/contracts';

export type TxLifecyclePhase = 'idle' | 'awaiting_signature' | 'pending' | 'success' | 'error';

export interface TxModalState {
  phase: TxLifecyclePhase;
  actionTitle: string;
  txHash?: string;
  blockNumber?: number;
  chainId?: number;
  errorMessage?: string;
}

export interface TransactionContextValue {
  txState: TxModalState;
  executeTransaction: <T extends OnChainTxReceiptSummary>(
    actionTitle: string,
    executor: (callbacks: OnChainTxCallbacks) => Promise<T>,
  ) => Promise<T>;
  closeTxModal: () => void;
}

export const TransactionContext = createContext<TransactionContextValue | undefined>(undefined);

export function useTransaction(): TransactionContextValue {
  const ctx = useContext(TransactionContext);
  if (!ctx) {
    throw new Error('useTransaction must be used inside TransactionProvider');
  }
  return ctx;
}
