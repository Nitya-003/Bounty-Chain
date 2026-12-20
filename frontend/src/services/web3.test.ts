import { describe, expect, it } from 'vitest';
import {
  getChainLabel,
  getTxExplorerUrl,
  isSupportedChain,
  parseWalletError,
  shortenAddress,
} from './web3';

describe('web3 utilities', () => {
  it('shortens standard Ethereum addresses cleanly', () => {
    expect(shortenAddress('0x1234567890abcdef1234567890abcdef12345678')).toBe('0x1234...5678');
  });

  it('validates supported chains and resolves labels and explorer URLs', () => {
    expect(isSupportedChain(31337)).toBe(true);
    expect(isSupportedChain(11155111)).toBe(true);
    expect(isSupportedChain(1)).toBe(false);
    expect(isSupportedChain(null)).toBe(false);

    expect(getChainLabel(31337)).toBe('Hardhat Localhost');
    expect(getChainLabel(11155111)).toBe('Ethereum Sepolia');
    expect(getChainLabel(null)).toBe('Disconnected');
    expect(getChainLabel(1)).toBe('Unsupported Chain #1');

    expect(getTxExplorerUrl(11155111, '0xabc')).toBe('https://sepolia.etherscan.io/tx/0xabc');
    expect(getTxExplorerUrl(31337, '0xabc')).toBeNull();
  });

  it('formats EIP-1193 rejected wallet errors cleanly', () => {
    expect(parseWalletError({ code: 4001 })).toBe('Wallet request was rejected by the user.');
    expect(parseWalletError({ code: 'ACTION_REJECTED' })).toBe(
      'Wallet request was rejected by the user.',
    );
  });
});
