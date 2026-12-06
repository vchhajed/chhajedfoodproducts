import { requireAdmin } from '@/lib/adminAuth';
import { cleanSections } from '@/lib/adminSession';
import { UsersError, deleteUser, issueInvite, toPublic, updateUser } from '@/lib/adminUsers';
import { authProblem, inviteLink, json, readJson } from '@/lib/adminApi';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

type Ctx = { params: { id: string } };

export async function PATCH(req: Request, { params }: Ctx) {
  try {
    const me = await requireAdmin(req, 'users');
    const body = await readJson<{
      name?: string;
      isAdmin?: boolean;
      sections?: unknown;
      status?: string;
      resetPassword?: boolean;
    }>(req);
    const self = me.uid === params.id;
    if (self && (body.status === 'disabled' || body.isAdmin === false))
      throw new UsersError(400, 'You cannot remove your own access.');
    if (body.resetPassword) {
      const { user, token } = await issueInvite(params.id);
      return json({ user: toPublic(user), inviteLink: inviteLink(req, token) });
    }
    const user = await updateUser(params.id, {
      name: body.name === undefined ? undefined : String(body.name),
      isAdmin: body.isAdmin === undefined ? undefined : body.isAdmin === true,
      sections: body.sections === undefined ? undefined : cleanSections(body.sections),
      status: body.status === 'active' || body.status === 'disabled' ? body.status : undefined,
    });
    return json({ user: toPublic(user) });
  } catch (err) {
    return authProblem(err);
  }
}

export async function DELETE(req: Request, { params }: Ctx) {
  try {
    const me = await requireAdmin(req, 'users');
    if (me.uid === params.id) throw new UsersError(400, 'You cannot delete your own account.');
    await deleteUser(params.id);
    return json({ ok: true });
  } catch (err) {
    return authProblem(err);
  }
}
