import { BrowserProvider, Eip1193Provider, formatEther } from 'ethers';

export interface EthereumWindow extends Window {
  ethereum?: Eip1193Provider & {
    on?: (event: string, listener: (...args: unknown[]) => void) => void;
    removeListener?: (event: string, listener: (...args: unknown[]) => void) => void;
  };
}

export interface ChainConfig {
  chainId: number;
  name: string;
  hexId: string;
  rpcUrl?: string;
  explorerUrl?: string;
  nativeCurrency: { name: string; symbol: string; decimals: number };
}

export const SUPPORTED_CHAINS: Record<number, ChainConfig> = {
  31337: {
    chainId: 31337,
    name: 'Hardhat Localhost',
    hexId: '0x7a69',
    rpcUrl: 'http://127.0.0.1:8545',
    nativeCurrency: { name: 'Ether', symbol: 'ETH', decimals: 18 },
  },
  11155111: {
    chainId: 11155111,
    name: 'Ethereum Sepolia',
    hexId: '0xaa36a7',
    explorerUrl: 'https://sepolia.etherscan.io',
    nativeCurrency: { name: 'Sepolia Ether', symbol: 'ETH', decimals: 18 },
  },
};

export function isSupportedChain(chainId: number | null): boolean {
  return chainId !== null && Boolean(SUPPORTED_CHAINS[chainId]);
}

export function getTxExplorerUrl(chainId: number | null, txHash: string): string | null {
  if (!chainId || !txHash) return null;
  const base = SUPPORTED_CHAINS[chainId]?.explorerUrl;
  return base ? `${base}/tx/${txHash}` : null;
}

export function shortenAddress(address: string, chars = 4): string {
  if (!address || address.length < chars * 2 + 2) {
    return address;
  }
  return `${address.slice(0, chars + 2)}...${address.slice(-chars)}`;
}

export function getChainLabel(chainId: number | null): string {
  if (chainId === null) return 'Disconnected';
  return SUPPORTED_CHAINS[chainId]?.name ?? `Unsupported Chain #${chainId}`;
}

export function getEthereumProvider(): EthereumWindow['ethereum'] | null {
  if (typeof window === 'undefined') return null;
  const ethWindow = window as EthereumWindow;
  return ethWindow.ethereum ?? null;
}

export function parseWalletError(err: unknown): string {
  if (typeof err === 'object' && err !== null) {
    const e = err as {
      code?: number | string;
      shortMessage?: string;
      reason?: string;
      message?: string;
    };
    if (e.code === 4001 || e.code === 'ACTION_REJECTED') {
      return 'Wallet request was rejected by the user.';
    }
    if (e.reason) return e.reason;
    if (e.shortMessage) return e.shortMessage;
    if (e.message) return e.message;
  }
  return 'Unexpected Web3 wallet error.';
}

export async function connectMetaMaskWallet(): Promise<{
  address: string;
  chainId: number;
  balanceEth: string;
}> {
  const ethereum = getEthereumProvider();
  if (!ethereum) {
    throw new Error('MetaMask (or an EIP-1193 wallet) was not detected in this browser.');
  }

  try {
    const provider = new BrowserProvider(ethereum);
    await provider.send('eth_requestAccounts', []);
    const signer = await provider.getSigner();
    const address = await signer.getAddress();
    const network = await provider.getNetwork();
    const balance = await provider.getBalance(address);

    return {
      address,
      chainId: Number(network.chainId),
      balanceEth: Number(formatEther(balance)).toFixed(4),
    };
  } catch (err) {
    throw new Error(parseWalletError(err));
  }
}

export async function switchToChain(chainId: number): Promise<void> {
  const ethereum = getEthereumProvider();
  if (!ethereum) {
    throw new Error('No EIP-1193 wallet detected.');
  }
  const chainMeta = SUPPORTED_CHAINS[chainId];
  if (!chainMeta) {
    throw new Error(`Unsupported target chain ID: ${chainId}`);
  }

  try {
    await ethereum.request({
      method: 'wallet_switchEthereumChain',
      params: [{ chainId: chainMeta.hexId }],
    });
  } catch (err) {
    const code = (err as { code?: number })?.code;
    // 4902 = chain not yet added to MetaMask (helpful for Hardhat Localhost)
    if (code === 4902 && chainMeta.rpcUrl) {
      await ethereum.request({
        method: 'wallet_addEthereumChain',
        params: [
          {
            chainId: chainMeta.hexId,
            chainName: chainMeta.name,
            rpcUrls: [chainMeta.rpcUrl],
            nativeCurrency: chainMeta.nativeCurrency,
          },
        ],
      });
      return;
    }
    throw new Error(parseWalletError(err));
  }
}
