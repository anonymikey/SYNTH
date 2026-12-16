const MESSAGES = {
  invalid_credentials: 'That email and password do not match. Check them and try again.',
  email_not_confirmed: 'Confirm your email first. Enter the code we sent, or request a new code.',
  user_already_exists: 'An account with this email already exists. Log in or use a sign-in code.',
  email_exists: 'An account with this email already exists. Log in or use a sign-in code.',
  over_email_send_rate_limit: 'Too many emails were requested. Wait a minute and try again.',
  over_request_rate_limit: 'Too many attempts. Wait a minute and try again.',
  otp_expired: 'That code is invalid or expired. Request a new code and try again.',
  otp_disabled: 'Email codes are not available for that address. Check it, or create an account first.',
  weak_password: 'Use at least 8 characters for your password.',
  signup_disabled: 'New signups are turned off right now.',
  email_address_invalid: 'Enter a valid email address.',
  validation_failed: 'Check the email address and try again.',
  same_password: 'Choose a password that is different from your current one.',
  reauthentication_needed: 'Sign in again before you change your password.',
};

export function authErrorMessage(error, fallback = 'Something went wrong. Try again.') {
  const code = String(error?.code || '').toLowerCase();
  if (code && MESSAGES[code]) return MESSAGES[code];
  const message = String(error?.message || '').toLowerCase();
  if (message.includes('invalid login credentials')) return MESSAGES.invalid_credentials;
  if (message.includes('email not confirmed')) return MESSAGES.email_not_confirmed;
  if (message.includes('already registered') || message.includes('already exists')) return MESSAGES.user_already_exists;
  if (message.includes('rate limit') || message.includes('too many')) return MESSAGES.over_email_send_rate_limit;
  if (message.includes('expired') || message.includes('invalid token') || message.includes('invalid otp')) return MESSAGES.otp_expired;
  if (message.includes('password should be') || message.includes('password is too short')) return MESSAGES.weak_password;
  if (message.includes('signups not allowed') || message.includes('signup is disabled')) return MESSAGES.signup_disabled;
  if (message.includes('unable to validate email') || message.includes('invalid email')) return MESSAGES.email_address_invalid;
  if (message.includes('failed to fetch') || message.includes('network')) return 'Could not reach the account service. Check your connection and try again.';
  return fallback;
}

export function cleanEmail(value) {
  return String(value || '').trim().toLowerCase();
}

export function validEmail(value) {
  const email = cleanEmail(value);
  return email.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

export function passwordIssue(password, confirm) {
  const value = String(password || '');
  if (value.length < 8) return 'Use at least 8 characters for your password.';
  if (value.length > 200) return 'Use a shorter password.';
  if (confirm !== undefined && value !== String(confirm || '')) return 'The two passwords do not match.';
  return '';
}
