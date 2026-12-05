import { useState } from 'react';
import toast from 'react-hot-toast';
import { LogOut } from 'lucide-react';
import { useAuth } from '../lib/auth';
import { Button, Card, Modal } from './ui';

// Which sessions this card ends, in plain words. Used in both the card and the dialog so the
// consequence is the same everywhere it is mentioned.
const WHO = 'every device and browser signed in to your account, including this one';

// Ends every session for the account, including this browser. Confirmation is required so a
// shared or lost device can be signed out without an accidental tap.
export default function SignOutAllCard() {
  const { logoutAll } = useAuth();
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);

  const confirm = async () => {
    setBusy(true);
    try {
      await logoutAll();
    } catch (err) {
      toast.error(err.message);
      setConfirming(false);
    } finally {
      setBusy(false);
    }
    // logoutAll() clears the user, which unmounts this page and sends the guard to the sign-in
    // page. The notice travels in that redirect's URL (RequireRole), not in a navigate() call
    // that would race the guard.
  };

  return (
    <>
      <Card className="p-5 sm:p-6">
        <h2 className="text-lg font-extrabold">Sign out everywhere</h2>
        <p className="mt-1 text-[14px] text-subtle">
          Lend your phone or laptop to someone, or think your password got out? Sign out on {WHO}.
        </p>
        <p className="mt-1.5 text-[13px] text-subtle">Just done browsing here? The <span className="font-semibold text-ink">Log out</span> button is all you need.</p>
        <Button variant="danger" className="mt-4" onClick={() => setConfirming(true)}>
          <LogOut className="size-4" aria-hidden />Sign out of all devices
        </Button>
      </Card>
      <Modal
        open={confirming}
        onClose={() => { if (!busy) setConfirming(false); }}
        title="Sign out of all devices?"
        footer={<>
          <Button variant="ghost" onClick={() => setConfirming(false)} disabled={busy}>Keep me signed in</Button>
          <Button variant="danger" loading={busy} onClick={confirm}>{busy ? 'Signing out…' : 'Sign out everywhere'}</Button>
        </>}
      >
        <p className="text-[15px] leading-relaxed text-subtle">
          This signs you out on {WHO}. Tabs and phones you are signed in on will need your password again.
        </p>
        <p className="mt-2 text-[13px] leading-relaxed text-subtle">Your bookings and account are unchanged.</p>
      </Modal>
    </>
  );
}
