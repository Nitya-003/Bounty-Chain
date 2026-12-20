import { useContext } from 'react';
import { WalletContext, WalletContextValue } from '../context/walletContext';

export function useWallet(): WalletContextValue {
  const ctx = useContext(WalletContext);
  if (!ctx) {
    throw new Error('useWallet must be used inside a WalletProvider');
  }
  return ctx;
}
