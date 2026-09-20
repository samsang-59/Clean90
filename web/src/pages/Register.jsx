// Register page — Phase 5. Same auth card as Login, with a display-name field.
import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { useAuth } from '../context/AuthContext.jsx';
import { Input } from '../components/ui/Field.jsx';
import { Button } from '../components/ui/Button.jsx';
import { Logo } from '../components/Nav.jsx';
import { errorMessage } from '../lib/utils.js';

export default function Register() {
  const { register } = useAuth();
  const navigate = useNavigate();
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);

  async function onSubmit(e) {
    e.preventDefault();
    if (submitting) return;
    setSubmitting(true);
    try {
      await register(displayName.trim(), email.trim(), password);
      navigate('/', { replace: true });
    } catch (err) {
      if (err?.code === 'EMAIL_TAKEN') toast.error('That email is already taken');
      else if (err?.status === 400) toast.error('Check your details: name, a valid email, 8+ char password');
      else toast.error(errorMessage(err));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="grid min-h-screen place-items-center bg-app-shell px-6">
      <div className="w-full max-w-[420px]">
        <div className="mb-8 flex flex-col items-center text-center">
          <div className="mb-4 grid h-[66px] w-[66px] place-items-center rounded-[20px] bg-accent-gradient text-[32px] shadow-lime-lg">
            ⚡
          </div>
          <div className="text-[24px] font-bold tracking-[-.4px]">Join the camp</div>
          <div className="mt-1.5 text-[13px] text-ink/55">
            90 days · escalating stakes · one global board
          </div>
        </div>

        <form onSubmit={onSubmit} className="ec-card flex flex-col gap-3 rounded-[20px] p-6">
          <Input
            type="text"
            placeholder="Display name"
            autoComplete="nickname"
            value={displayName}
            onChange={(e) => setDisplayName(e.target.value)}
            maxLength={60}
            required
          />
          <Input
            type="email"
            placeholder="Email"
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
          />
          <Input
            type="password"
            placeholder="Password (8+ characters)"
            autoComplete="new-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            minLength={8}
            required
          />
          <Button type="submit" size="block" className="mt-1" disabled={submitting}>
            {submitting ? 'Creating…' : 'Create account'}
          </Button>
          <div className="mt-1 text-center text-[12.5px] text-ink/50">
            Already have an account?{' '}
            <Link to="/login" className="font-bold text-lime">
              Log in
            </Link>
          </div>
        </form>

        <div className="mt-6 flex justify-center opacity-40">
          <Logo size={28} stacked={false} />
        </div>
      </div>
    </div>
  );
}
