import { requireAdmin } from '@/lib/adminAuth';
import { cleanSections } from '@/lib/adminSession';
import { createUser, listUsers, toPublic } from '@/lib/adminUsers';
import { authProblem, inviteLink, json, readJson } from '@/lib/adminApi';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export async function GET(req: Request) {
  try {
    const me = await requireAdmin(req, 'users');
    return json({ users: (await listUsers()).map(toPublic), currentUid: me.uid });
  } catch (err) {
    return authProblem(err);
  }
}

export async function POST(req: Request) {
  try {
    const me = await requireAdmin(req, 'users');
    const body = await readJson<{
      email?: string;
      name?: string;
      isAdmin?: boolean;
      sections?: unknown;
    }>(req);
    const { user, token } = await createUser({
      email: String(body.email ?? ''),
      name: String(body.name ?? ''),
      isAdmin: body.isAdmin === true,
      sections: cleanSections(body.sections),
      createdBy: me.email,
    });
    return json({ user: toPublic(user), inviteLink: inviteLink(req, token) }, 201);
  } catch (err) {
    return authProblem(err);
  }
}
