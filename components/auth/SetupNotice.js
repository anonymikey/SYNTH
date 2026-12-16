export default function SetupNotice() {
  return (
    <div className="auth-form">
      <div className="auth-form-head">
        <h2>Accounts are not configured</h2>
        <p>Add the Supabase URL and anon key to the site environment, then reload this page.</p>
      </div>
      <p className="auth-fine">
        Use <code>SUPABASE_URL</code> and <code>SUPABASE_ANON_KEY</code>, or the <code>NEXT_PUBLIC_</code> versions.
        Never use the service-role key in the browser.
      </p>
    </div>
  );
}
