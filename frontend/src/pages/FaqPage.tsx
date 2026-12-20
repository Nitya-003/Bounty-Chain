import { AnimatePresence, motion } from 'framer-motion';
import { ChevronDown, HelpCircle } from 'lucide-react';
import { useState } from 'react';
import { PageTransition } from '../components/layout/PageTransition';
import { Badge } from '../components/ui/Badge';
import { Card } from '../components/ui/Card';

const FAQ_ITEMS = [
  {
    q: 'Are vulnerability reports ever stored publicly on the blockchain?',
    a: 'No. Only a 32-byte cryptographic hash (reportHash) is committed on-chain to prove submission timestamp and authorship. The actual vulnerability details are encrypted with AES-256-GCM off-chain.',
  },
  {
    q: 'How do researchers know an organization can actually pay the reward?',
    a: 'Organizations must deposit ETH directly into BountyEscrow.sol when creating or topping up a program. Anyone can verify the locked escrow balance before starting security testing.',
  },
  {
    q: 'What networks does BountyChain currently support?',
    a: 'BountyChain supports local Hardhat development (chain ID 31337) and Ethereum Sepolia testnet (chain ID 11155111) via MetaMask.',
  },
  {
    q: 'How is researcher reputation calculated?',
    a: 'Accepted reports award transparent points in Reputation.sol weighted by confirmed severity (Low: +10, Medium: +25, High: +50, Critical: +100), alongside milestone completions and verified ETH rewards.',
  },
  {
    q: 'Can organizations reclaim unused escrow funds?',
    a: 'Yes. Once a bounty is cancelled, completed, or past its deadline and has no active disputes blocking funds, the organization can call BountyEscrow.refundRemainingBalance(bountyId) to withdraw unallocated available ETH.',
  },
];

export function FaqPage() {
  const [openIdx, setOpenIdx] = useState<number | null>(0);

  return (
    <PageTransition>
      <div className="mx-auto max-w-3xl space-y-6">
        <div className="text-center">
          <Badge tone="accent">
            <HelpCircle className="h-3.5 w-3.5" /> Knowledge Base
          </Badge>
          <h1 className="mt-2 font-[var(--font-display)] text-3xl font-bold text-[#F8FAFC]">
            Frequently Asked Questions
          </h1>
          <p className="mt-1 text-sm text-[#A1A1AA]">
            Answers about decentralized escrow, encryption guarantees, and researcher payouts.
          </p>
        </div>

        <div className="space-y-3">
          {FAQ_ITEMS.map((item, idx) => {
            const isOpen = openIdx === idx;
            return (
              <Card key={item.q} className="p-0 overflow-hidden">
                <button
                  type="button"
                  aria-expanded={isOpen}
                  onClick={() => setOpenIdx(isOpen ? null : idx)}
                  className="flex w-full items-center justify-between gap-4 p-5 text-left"
                >
                  <span className="font-[var(--font-display)] text-sm font-semibold text-[#F8FAFC]">
                    {item.q}
                  </span>
                  <ChevronDown
                    className={`h-4 w-4 shrink-0 text-[#A78BFA] transition-transform duration-200 ${
                      isOpen ? 'rotate-180' : ''
                    }`}
                  />
                </button>
                <AnimatePresence initial={false}>
                  {isOpen ? (
                    <motion.div
                      initial={{ height: 0, opacity: 0 }}
                      animate={{ height: 'auto', opacity: 1 }}
                      exit={{ height: 0, opacity: 0 }}
                      transition={{ duration: 0.2 }}
                      className="overflow-hidden border-t border-white/10"
                    >
                      <p className="p-5 text-xs leading-relaxed text-[#A1A1AA]">{item.a}</p>
                    </motion.div>
                  ) : null}
                </AnimatePresence>
              </Card>
            );
          })}
        </div>
      </div>
    </PageTransition>
  );
}
