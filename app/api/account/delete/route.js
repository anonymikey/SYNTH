import { DELETE as deleteAccount, GET as getAccount } from '../route';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export { getAccount as GET };
export { deleteAccount as DELETE };
