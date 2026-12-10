import { requireAdmin } from '@/lib/adminAuth';
import { getSupabaseAdmin } from '@/lib/supabase';
import { authProblem, json, readJson } from '@/lib/adminApi';
import { isDate, tallyCsv } from '@/lib/orders';
import { OrdersDbError, getSetting, isEmail, loadBoxSizes, loadOrders } from '@/lib/ordersDb';

export const dynamic = 'force-dynamic';

// Emails the day's Tally CSV. Needs RESEND_API_KEY and ORDERS_EMAIL_FROM on the server.
export async function POST(req: Request) {
  try {
    const me = await requireAdmin(req, 'orders');
    const body = await readJson<{ date?: unknown; to?: unknown }>(req);
    if (!isDate(body.date)) return json({ error: 'Choose a valid date.' }, 400);
    const key = process.env.RESEND_API_KEY;
    const from = process.env.ORDERS_EMAIL_FROM;
    if (!key || !from)
      return json(
        {
          error:
            'Email sending is not set up on the server yet. Download the file and send it yourself.',
        },
        501
      );
    const db = getSupabaseAdmin();
    if (!db) return json({ error: 'Database is not configured.' }, 503);
    const to =
      (typeof body.to === 'string' && body.to.trim().toLowerCase()) ||
      (await getSetting(db, 'tally_email'));
    if (!to || !isEmail(to)) return json({ error: 'Enter the Tally person’s email address.' }, 400);
    const orders = await loadOrders(db, body.date);
    if (!orders.length) return json({ error: 'There are no orders on this date.' }, 404);
    const csv = '﻿' + tallyCsv(orders, await loadBoxSizes(db));
    const drafts = orders.filter((o) => o.status !== 'final').length;
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        from,
        to: [to],
        reply_to: me.email || undefined,
        subject: `Orders for Tally: ${body.date}`,
        text: `Orders for ${body.date} are attached (${orders.length} customer order${orders.length === 1 ? '' : 's'}).${
          drafts ? ` ${drafts} still marked as draft.` : ''
        }\n\nOpen the CSV, check the items and quantities, then create the invoices in Tally.`,
        attachments: [
          {
            filename: `orders-${body.date}-for-tally.csv`,
            content: Buffer.from(csv).toString('base64'),
          },
        ],
      }),
    });
    if (!res.ok)
      return json(
        { error: 'The email service refused the message. Check the sender address.' },
        502
      );
    return json({ sent: true, to });
  } catch (err) {
    if (err instanceof OrdersDbError) return json({ error: err.message }, err.status);
    return authProblem(err);
  }
}
