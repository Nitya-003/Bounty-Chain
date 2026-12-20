import { Clock, Shield, Users } from 'lucide-react';
import { Link } from '../../router/Link';
import { shortenAddress } from '../../services/web3';
import type { BountyProgram, ProgramStatus } from '../../types';
import { Badge } from '../ui/Badge';
import { Card } from '../ui/Card';

const statusTone: Record<ProgramStatus, 'success' | 'warning' | 'neutral'> = {
  active: 'success',
  paused: 'warning',
  closed: 'neutral',
};

export function BountyCard({ program }: { program: BountyProgram }) {
  const daysLeft = Math.max(
    0,
    Math.ceil((new Date(program.deadline).getTime() - Date.now()) / (1000 * 60 * 60 * 24)),
  );

  return (
    <Link to={`/bounties/${program._id}`} className="group block focus:outline-none">
      <Card
        glow={program.status === 'active'}
        className="h-full transition-all duration-200 group-hover:-translate-y-0.5 group-hover:border-[#8B5CF6]/50"
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <span className="text-xs font-medium text-[#A78BFA]">{program.organizationName}</span>
              <span className="text-[11px] text-[#A1A1AA]">
                • {shortenAddress(program.organizationAddress)}
              </span>
            </div>
            <h3 className="mt-1 font-[var(--font-display)] text-lg font-semibold text-[#F8FAFC] transition-colors group-hover:text-[#A78BFA]">
              {program.title}
            </h3>
          </div>
          <Badge tone={statusTone[program.status]} className="capitalize">
            {program.status}
          </Badge>
        </div>

        <p className="mt-2.5 line-clamp-2 text-xs leading-relaxed text-[#A1A1AA]">
          {program.summary}
        </p>

        <div className="mt-3 flex flex-wrap gap-1.5">
          {program.categories.slice(0, 3).map((cat) => (
            <Badge key={cat} tone="neutral">
              {cat}
            </Badge>
          ))}
          <Badge tone="accent">{program.difficulty}</Badge>
        </div>

        <div className="mt-4 grid grid-cols-3 gap-2 border-t border-white/10 pt-4 text-xs">
          <div>
            <p className="text-[11px] text-[#A1A1AA]">Reward Pool</p>
            <p className="mt-0.5 font-[var(--font-mono)] font-semibold text-[#22C55E]">
              {program.minRewardEth}–{program.maxRewardEth} ETH
            </p>
          </div>
          <div>
            <p className="flex items-center gap-1 text-[11px] text-[#A1A1AA]">
              <Clock className="h-3 w-3" />
              Deadline
            </p>
            <p className="mt-0.5 font-[var(--font-mono)] text-[#F8FAFC]">
              {daysLeft > 0 ? `${daysLeft}d left` : 'Ended'}
            </p>
          </div>
          <div className="text-right">
            <p className="flex items-center justify-end gap-1 text-[11px] text-[#A1A1AA]">
              <Users className="h-3 w-3" />
              Reports
            </p>
            <p className="mt-0.5 flex items-center justify-end gap-1 font-[var(--font-mono)] text-[#F8FAFC]">
              <Shield className="h-3 w-3 text-[#8B5CF6]" />
              {program.submissionsCount}
            </p>
          </div>
        </div>
      </Card>
    </Link>
  );
}
