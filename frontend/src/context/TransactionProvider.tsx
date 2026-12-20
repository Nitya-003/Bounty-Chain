import { CheckCircle2, Copy, ExternalLink, Loader2, ShieldAlert, Wallet } from 'lucide-react';
import { ReactNode, useCallback, useState } from 'react';
import { Badge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { Modal } from '../components/ui/Modal';
import { useWallet } from '../hooks/useWallet';
import { api } from '../services/api';
import type { OnChainTxCallbacks, OnChainTxReceiptSummary } from '../services/contracts';
import { getChainLabel, getTxExplorerUrl, shortenAddress } from '../services/web3';
import { useToast } from './toastContext';
import { TransactionContext, TxModalState } from './transactionContext';

export function TransactionProvider({ children }: { children: ReactNode }) {
  const { chainId, refreshBalance } = useWallet();
  const { addToast } = useToast();

  const [txState, setTxState] = useState<TxModalState>({
    phase: 'idle',
    actionTitle: '',
  });

  const closeTxModal = useCallback(() => {
    setTxState({ phase: 'idle', actionTitle: '' });
  }, []);

  const executeTransaction = useCallback(
    async <T extends OnChainTxReceiptSummary>(
      actionTitle: string,
      executor: (callbacks: OnChainTxCallbacks) => Promise<T>,
    ): Promise<T> => {
      setTxState({
        phase: 'awaiting_signature',
        actionTitle,
        chainId: chainId ?? undefined,
      });

      try {
        const result = await executor({
          onSubmitted: (txHash, submittedChainId) => {
            setTxState({
              phase: 'pending',
              actionTitle,
              txHash,
              chainId: submittedChainId,
            });
          },
        });

        setTxState({
          phase: 'success',
          actionTitle,
          txHash: result.txHash,
          blockNumber: result.blockNumber,
          chainId: result.chainId,
        });

        void refreshBalance();

        // Ask backend to verify tx receipt via RPC if user is authenticated (best-effort)
        void api.verifyTransaction(result.txHash).catch(() => {});

        return result;
      } catch (err) {
        const errorMessage = err instanceof Error ? err.message : 'Transaction failed';
        setTxState((prev) => ({
          ...prev,
          phase: 'error',
          actionTitle,
          errorMessage,
        }));
        throw err;
      }
    },
    [chainId, refreshBalance],
  );

  const activeChainId = txState.chainId ?? chainId ?? null;
  const explorerUrl = txState.txHash ? getTxExplorerUrl(activeChainId, txState.txHash) : null;

  const copyHash = async () => {
    if (!txState.txHash) return;
    await navigator.clipboard.writeText(txState.txHash);
    addToast({ tone: 'info', title: 'Transaction hash copied' });
  };

  return (
    <TransactionContext.Provider value={{ txState, executeTransaction, closeTxModal }}>
      {children}

      <Modal
        open={txState.phase !== 'idle'}
        onClose={txState.phase === 'success' || txState.phase === 'error' ? closeTxModal : () => {}}
        closable={txState.phase === 'success' || txState.phase === 'error'}
        title={txState.actionTitle || 'Blockchain Transaction'}
        subtitle={`Network: ${getChainLabel(activeChainId)}`}
        maxWidthClass="max-w-md"
      >
        <div className="space-y-4 text-xs">
          <div className="flex items-center gap-3 rounded-xl border border-white/10 bg-[#11111B] p-4">
            {txState.phase === 'awaiting_signature' ? (
              <>
                <Wallet className="h-6 w-6 shrink-0 animate-pulse text-[#A78BFA]" />
                <div>
                  <p className="font-semibold text-[#F8FAFC]">Awaiting MetaMask Confirmation</p>
                  <p className="mt-0.5 text-[#A1A1AA]">
                    Review gas and contract parameters in your wallet extension.
                  </p>
                </div>
              </>
            ) : txState.phase === 'pending' ? (
              <>
                <Loader2 className="h-6 w-6 shrink-0 animate-spin text-[#8B5CF6]" />
                <div>
                  <p className="font-semibold text-[#F8FAFC]">Transaction Submitted</p>
                  <p className="mt-0.5 text-[#A1A1AA]">
                    Waiting for on-chain block confirmation...
                  </p>
                </div>
              </>
            ) : txState.phase === 'success' ? (
              <>
                <CheckCircle2 className="h-6 w-6 shrink-0 text-[#22C55E]" />
                <div>
                  <p className="font-semibold text-[#22C55E]">Confirmed On-Chain</p>
                  <p className="mt-0.5 text-[#A1A1AA]">
                    Block #{txState.blockNumber ?? '—'} on {getChainLabel(activeChainId)}
                  </p>
                </div>
              </>
            ) : (
              <>
                <ShieldAlert className="h-6 w-6 shrink-0 text-[#EF4444]" />
                <div>
                  <p className="font-semibold text-[#EF4444]">Transaction Failed</p>
                  <p className="mt-0.5 text-[#A1A1AA]">{txState.errorMessage}</p>
                </div>
              </>
            )}
          </div>

          {txState.txHash ? (
            <div className="space-y-2 rounded-xl border border-white/10 bg-[#11111B] p-3.5">
              <div className="flex items-center justify-between">
                <span className="text-[#A1A1AA]">Transaction Hash</span>
                <Badge tone={txState.phase === 'success' ? 'success' : 'accent'}>
                  {getChainLabel(activeChainId)}
                </Badge>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="font-[var(--font-mono)] text-[#F8FAFC]">
                  {shortenAddress(txState.txHash, 10)}
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => void copyHash()}
                    className="rounded border border-white/10 p-1 text-[#A1A1AA] hover:text-[#F8FAFC]"
                    title="Copy transaction hash"
                  >
                    <Copy className="h-3.5 w-3.5" />
                  </button>
                  {explorerUrl ? (
                    <a
                      href={explorerUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 rounded border border-[#8B5CF6]/40 bg-[#8B5CF6]/15 px-2 py-1 text-[11px] font-medium text-[#A78BFA] hover:bg-[#8B5CF6]/25"
                    >
                      Explorer <ExternalLink className="h-3 w-3" />
                    </a>
                  ) : null}
                </div>
              </div>
            </div>
          ) : null}

          {txState.phase === 'success' || txState.phase === 'error' ? (
            <div className="flex justify-end">
              <Button variant="primary" size="sm" onClick={closeTxModal}>
                Close
              </Button>
            </div>
          ) : null}
        </div>
      </Modal>
    </TransactionContext.Provider>
  );
}
