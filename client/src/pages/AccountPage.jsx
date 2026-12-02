import { useAuth } from '../auth/useAuth.js';
import { usePageTitle } from '../hooks/usePageTitle.js';

function AccountPage() {
  const { user } = useAuth();
  usePageTitle('Your account');

  return (
    <section>
      <h2>Your account</h2>
      <dl className="account-details">
        <dt>Email</dt>
        <dd>{user.email}</dd>
        <dt>Member since</dt>
        <dd>{new Date(user.createdAt).toLocaleDateString()}</dd>
      </dl>
    </section>
  );
}

export default AccountPage;