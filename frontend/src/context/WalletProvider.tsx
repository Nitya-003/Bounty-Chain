import { BrowserProvider, formatEther } from 'ethers';
import { ReactNode, useCallback, useEffect, useState } from 'react';
import { WalletContext } from '../context/walletContext';
import {
  connectMetaMaskWallet,
  getEthereumProvider,
  isSupportedChain,
  parseWalletError,
  switchToChain,
} from '../services/web3';

export function WalletProvider({ children }: { children: ReactNode }) {
  const [address, setAddress] = useState<string | null>(null);
  const [chainId, setChainId] = useState<number | null>(null);
  const [balanceEth, setBalanceEth] = useState<string | null>(null);
  const [isConnecting, setIsConnecting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const hasProvider = Boolean(getEthereumProvider());
  const isSupportedNetwork = isSupportedChain(chainId);

  const refreshAccountState = useCallback(async (selectedAddress: string) => {
    const ethereum = getEthereumProvider();
    if (!ethereum) return;
    const provider = new BrowserProvider(ethereum);
    const [network, balance] = await Promise.all([
      provider.getNetwork(),
      provider.getBalance(selectedAddress),
    ]);
    setAddress(selectedAddress);
    setChainId(Number(network.chainId));
    setBalanceEth(Number(formatEther(balance)).toFixed(4));
  }, []);

  const refreshBalance = useCallback(async () => {
    if (address) {
      await refreshAccountState(address);
    }
  }, [address, refreshAccountState]);

  const connectDetailed = useCallback(async (): Promise<{
    address: string;
    chainId: number;
    balanceEth: string;
  } | null> => {
    setIsConnecting(true);
    setError(null);
    try {
      const result = await connectMetaMaskWallet();
      setAddress(result.address);
      setChainId(result.chainId);
      setBalanceEth(result.balanceEth);
      return result;
    } catch (err) {
      setError(parseWalletError(err));
      return null;
    } finally {
      setIsConnecting(false);
    }
  }, []);

  const connect = useCallback(async (): Promise<string | null> => {
    const res = await connectDetailed();
    return res?.address ?? null;
  }, [connectDetailed]);

  const disconnect = useCallback(() => {
    setAddress(null);
    setChainId(null);
    setBalanceEth(null);
    setError(null);
  }, []);

  const switchNetwork = useCallback(
    async (targetChainId: number) => {
      setError(null);
      try {
        await switchToChain(targetChainId);
        if (address) {
          await refreshAccountState(address);
        }
      } catch (err) {
        setError(parseWalletError(err));
      }
    },
    [address, refreshAccountState],
  );

  const signPersonalMessage = useCallback(async (message: string): Promise<string> => {
    const ethereum = getEthereumProvider();
    if (!ethereum) {
      throw new Error('MetaMask is not installed.');
    }
    try {
      const provider = new BrowserProvider(ethereum);
      const signer = await provider.getSigner();
      return await signer.signMessage(message);
    } catch (err) {
      throw new Error(parseWalletError(err));
    }
  }, []);

  const clearError = useCallback(() => setError(null), []);

  useEffect(() => {
    const ethereum = getEthereumProvider();
    if (!ethereum?.on || !ethereum.removeListener) return;

    const handleAccountsChanged = (accounts: unknown) => {
      const list = Array.isArray(accounts) ? (accounts as string[]) : [];
      if (list.length === 0) {
        disconnect();
      } else {
        void refreshAccountState(list[0]);
      }
    };

    const handleChainChanged = (newChainHex: unknown) => {
      if (typeof newChainHex === 'string') {
        setChainId(Number.parseInt(newChainHex, 16));
      }
      if (address) {
        void refreshAccountState(address);
      }
    };

    ethereum.on('accountsChanged', handleAccountsChanged);
    ethereum.on('chainChanged', handleChainChanged);

    return () => {
      ethereum.removeListener?.('accountsChanged', handleAccountsChanged);
      ethereum.removeListener?.('chainChanged', handleChainChanged);
    };
  }, [address, disconnect, refreshAccountState]);

  return (
    <WalletContext.Provider
      value={{
        address,
        chainId,
        balanceEth,
        isSupportedNetwork,
        isConnecting,
        error,
        hasProvider,
        connect,
        connectDetailed,
        disconnect,
        switchNetwork,
        signPersonalMessage,
        refreshBalance,
        clearError,
      }}
    >
      {children}
    </WalletContext.Provider>
  );
}
