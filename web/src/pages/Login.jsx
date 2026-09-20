// Login page — Phase 5. Centered auth card (docs/design — Account / M1 Login).
import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { useAuth } from '../context/AuthContext.jsx';
import { Input } from '../components/ui/Field.jsx';
import { Button } from '../components/ui/Button.jsx';
import { Logo } from '../components/Nav.jsx';
import { errorMessage } from '../lib/utils.js';

export default function Login() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);

  async function onSubmit(e) {
    e.preventDefault();
    if (submitting) return;
    setSubmitting(true);
    try {
      await login(email.trim(), password);
      navigate('/', { replace: true });
    } catch (err) {
      toast.error(err?.status === 401 ? 'Invalid email or password' : errorMessage(err));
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
          <div className="text-[24px] font-bold tracking-[-.4px]">Enter the camp</div>
          <div className="mt-1.5 text-[13px] text-ink/55">
            90 days · escalating stakes · one global board
          </div>
        </div>

        <form onSubmit={onSubmit} className="ec-card flex flex-col gap-3 rounded-[20px] p-6">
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
            placeholder="Password"
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
          />
          <Button type="submit" size="block" className="mt-1" disabled={submitting}>
            {submitting ? 'Entering…' : 'Log in'}
          </Button>
          <div className="mt-1 text-center text-[12.5px] text-ink/50">
            No account?{' '}
            <Link to="/register" className="font-bold text-lime">
              Register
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
