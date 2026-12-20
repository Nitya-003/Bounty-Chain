import { Home, Search, ShieldOff } from 'lucide-react';
import { PageTransition } from '../components/layout/PageTransition';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { useRouter } from '../router/routerContext';

export function NotFoundPage() {
  const { pathname, navigate } = useRouter();

  return (
    <PageTransition>
      <div className="mx-auto max-w-lg py-12">
        <Card glow className="space-y-5 p-8 text-center">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl border border-[#EF4444]/30 bg-[#EF4444]/10 text-[#EF4444]">
            <ShieldOff className="h-7 w-7" />
          </div>
          <div className="space-y-2">
            <p className="font-[var(--font-mono)] text-xs font-semibold text-[#A78BFA]">
              HTTP 404 • ROUTE_NOT_FOUND
            </p>
            <h1 className="font-[var(--font-display)] text-2xl font-bold text-[#F8FAFC]">
              Sector Unreachable
            </h1>
            <p className="text-xs text-[#A1A1AA]">
              No BountyChain route matched <code>{pathname}</code>.
            </p>
          </div>
          <div className="flex flex-wrap justify-center gap-3">
            <Button
              variant="primary"
              onClick={() => navigate('/')}
              leftIcon={<Home className="h-4 w-4" />}
            >
              Return Home
            </Button>
            <Button
              variant="secondary"
              onClick={() => navigate('/bounties')}
              leftIcon={<Search className="h-4 w-4" />}
            >
              Explore Bounties
            </Button>
          </div>
        </Card>
      </div>
    </PageTransition>
  );
}
