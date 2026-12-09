import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { ADMIN_COOKIE, currentAdmin } from '@/lib/adminAuth';
import { canAccess } from '@/lib/adminSession';
import { loadSales } from '@/lib/salesData';
import PageHeader from '../components/PageHeader';
import SalesDashboard from './components/SalesDashboard';
import SalesUpload from './components/SalesUpload';

export const dynamic = 'force-dynamic';

// The figures live in a private database table, never in the repository. They are read on
// the server after the admin check and handed to the page as props.
export default async function SalesPage() {
  const me = await currentAdmin(cookies().get(ADMIN_COOKIE)?.value);
  if (!me || !canAccess(me, 'sales')) redirect('/admin/login');
  const sales = await loadSales();
  return (
    <>
      <PageHeader
        title="Sales & production"
        description="From the Tally sales registers. Sales exclude GST. Kg is what was billed, not what was produced."
      />
      {sales.state === 'ok' ? (
        <>
          <SalesDashboard data={sales.data} />
          <div className="mt-8">
            <SalesUpload
              note={`Showing ${sales.period || 'uploaded data'}, updated ${new Date(
                sales.updatedAt
              ).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })}.`}
            />
          </div>
        </>
      ) : (
        <SalesUpload
          note={
            sales.state === 'empty'
              ? 'No sales data has been loaded yet. Upload the dashboard data file to see the dashboard.'
              : sales.reason
          }
        />
      )}
    </>
  );
}
