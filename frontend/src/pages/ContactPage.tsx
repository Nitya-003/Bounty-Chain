import { Mail, Send, ShieldAlert } from 'lucide-react';
import { FormEvent, useState } from 'react';
import { PageTransition } from '../components/layout/PageTransition';
import { Badge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { Input, Select, Textarea } from '../components/ui/FormControls';
import { useToast } from '../context/toastContext';

export function ContactPage() {
  const { addToast } = useToast();

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [topic, setTopic] = useState('organization-onboarding');
  const [message, setMessage] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [submitted, setSubmitted] = useState(false);

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const next: Record<string, string> = {};
    if (name.trim().length < 2) next.name = 'Enter your name.';
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()))
      next.email = 'Enter a valid email address.';
    if (message.trim().length < 15) next.message = 'Message must be at least 15 characters.';
    setErrors(next);
    if (Object.keys(next).length > 0) return;

    setSubmitted(true);
    addToast({
      tone: 'success',
      title: 'Inquiry recorded',
      description: 'Our security coordination team will respond shortly.',
    });
  };

  return (
    <PageTransition>
      <div className="mx-auto max-w-2xl space-y-6">
        <div>
          <Badge tone="accent">
            <Mail className="h-3.5 w-3.5" /> Security &amp; Support
          </Badge>
          <h1 className="mt-2 font-[var(--font-display)] text-3xl font-bold text-[#F8FAFC]">
            Contact BountyChain
          </h1>
          <p className="mt-1 text-sm text-[#A1A1AA]">
            Reach out for enterprise program onboarding, triage disputes, or platform security
            disclosures.
          </p>
        </div>

        <Card className="flex items-start gap-3 border-[#F59E0B]/30 bg-[#F59E0B]/5 text-xs text-[#A1A1AA]">
          <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-[#F59E0B]" />
          <span>
            Never send live zero-day exploit payloads through contact forms. Submit confidential
            findings strictly via an active program's encrypted submission flow.
          </span>
        </Card>

        <Card glow>
          {submitted ? (
            <div className="space-y-4 py-6 text-center">
              <h2 className="font-[var(--font-display)] text-xl font-bold text-[#22C55E]">
                Message Received
              </h2>
              <p className="text-xs text-[#A1A1AA]">
                Thank you, {name}. Your inquiry regarding <strong>{topic}</strong> has been logged.
              </p>
              <Button
                variant="secondary"
                size="sm"
                onClick={() => {
                  setSubmitted(false);
                  setMessage('');
                }}
              >
                Send Another Inquiry
              </Button>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <Input
                  id="contact-name"
                  label="Full Name"
                  placeholder="Alex Mercer"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  error={errors.name}
                />
                <Input
                  id="contact-email"
                  label="Email Address"
                  type="email"
                  placeholder="alex@protocol.sec"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  error={errors.email}
                />
              </div>

              <Select
                id="contact-topic"
                label="Inquiry Topic"
                value={topic}
                onChange={(e) => setTopic(e.target.value)}
              >
                <option value="organization-onboarding">Organization Escrow Onboarding</option>
                <option value="triage-arbitration">Triage &amp; Escrow Arbitration</option>
                <option value="platform-security">Platform Security Advisory</option>
                <option value="general">General Partnership</option>
              </Select>

              <Textarea
                id="contact-message"
                label="Message"
                rows={4}
                placeholder="How can our security engineering team assist you?"
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                error={errors.message}
              />

              <div className="flex justify-end">
                <Button type="submit" variant="primary" leftIcon={<Send className="h-4 w-4" />}>
                  Send Message
                </Button>
              </div>
            </form>
          )}
        </Card>
      </div>
    </PageTransition>
  );
}
